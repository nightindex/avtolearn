import { loadGuest, emptyProfile, storageKey, type Profile } from './model.ts'
import { mergeProfiles, hasStudy, importGuest } from './merge.ts'
import { ProfileError } from './profile.ts'
import { learningChanges } from './learningChanges.ts'
import { decodeSnapshot, PendingQueue, type Snapshot, type Pending } from './pending.ts'
import type { SupabaseClient, User } from '@supabase/supabase-js'

type Status = 'saved' | 'saving' | 'offline' | 'storage' | 'rejected'

function checkResponse(error: { code: string } | null, status: number) {
  if (!error) return
  if (/^(22|23|42)/.test(error.code) || (status >= 400 && status < 500 && ![408, 425, 429].includes(status)))
    throw new ProfileError('Server rejected profile')
  throw error
}
const guestMarker = storageKey + '.migration'
function guestId() {
  let id = localStorage.getItem(guestMarker)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(guestMarker, id)
  }
  return id
}
async function fetchRow(db: SupabaseClient, id: string, after = 0) {
  const { data, error, status } = await db
    .from('learner_profiles')
    .select('revision,profile')
    .eq('user_id', id)
    .gt('revision', after)
    .maybeSingle()
  checkResponse(error, status)
  return data ? decodeSnapshot(data) : null
}
async function saveChanges(db: SupabaseClient, id: string, sent: Pending) {
  const result = await db.rpc('save_learner_changes', {
    p_user_id: id,
    p_revision: sent.base.revision,
    p_changes: learningChanges(sent.base.profile, sent.profile, sent.base.needsUpgrade),
  })
  // During rollout, only a missing RPC permits a legacy write. Never fall back
  // after a permission error, stale revision or an ambiguous network failure.
  if (result.error?.code === 'PGRST202')
    return db
      .from('learner_profiles')
      .update({ profile: sent.profile })
      .eq('user_id', id)
      .eq('revision', sent.base.revision)
      .select('revision')
      .maybeSingle()
  return { ...result, data: result.data == null ? null : { revision: result.data } }
}
export async function openLearner(user: User | undefined, db: SupabaseClient | null) {
  const { profile: guest, blocked } = loadGuest()
  if (!user) return new Learner({ revision: 0, profile: guest }, undefined, null, blocked)
  if (!db) throw Error('Profile database unavailable')
  let row = await fetchRow(db, user.id)
  if (!row) {
    const profile = {
      ...emptyProfile(),
      lang: guest.lang,
      dark: guest.dark,
      name:
        typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.slice(0, 28) : '',
    }
    const { error, status } = await db.from('learner_profiles').insert({ user_id: user.id, profile })
    if (error?.code !== '23505') checkResponse(error, status)
    row = await fetchRow(db, user.id)
  }
  if (!row) throw Error('Profile unavailable')
  const learner = new Learner(row, user, db)
  learner.recover()
  if (hasStudy(guest)) {
    const id = guestId()
    if (
      !learner.state.p.imports?.includes(id) &&
      localStorage.getItem(guestMarker + '.skip.' + user.id) !== id
    )
      learner.offer = { guest, id }
  }
  return learner
}

export class Learner {
  state: { p: Profile; status: Status }
  offer?: { guest: Profile; id: string }
  private listeners = new Set<() => void>()
  private pending?: Pending
  private current?: Promise<void>
  private timer?: number
  private stopped = false
  private base: Snapshot
  readonly user?: User
  private db: SupabaseClient | null
  private queue?: PendingQueue
  private guestBlocked: boolean
  constructor(base: Snapshot, user: User | undefined, db: SupabaseClient | null, guestBlocked = false) {
    this.base = base
    this.user = user
    this.db = db
    this.guestBlocked = guestBlocked
    if (user) this.queue = new PendingQueue(user.id)
    this.state = { p: base.profile, status: guestBlocked ? 'storage' : 'saved' }
  }
  get recoveryWarning() {
    return this.queue?.damaged
  }
  get rejectedSaveOnDevice() {
    return !!(this.pending?.rejected && this.queue?.contains(this.pending))
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  snapshot = () => this.state
  private publish(p: Profile, status: Status) {
    this.state = { p, status }
    this.listeners.forEach((fn) => fn())
  }
  recover() {
    try {
      this.pending = this.queue?.recover(this.base)
      if (!this.pending) return
      this.publish(this.pending.profile, this.pending.rejected ? 'rejected' : 'saving')
      if (!this.pending.rejected) this.timer = window.setTimeout(this.sync, 400)
    } catch {
      this.publish(this.state.p, 'storage')
    }
  }
  decide(importData: boolean) {
    const offer = this.offer
    if (!offer || !this.user) return
    if (importData) this.set((p) => importGuest(emptyProfile(), offer.guest, p, offer.id))
    else localStorage.setItem(guestMarker + '.skip.' + this.user.id, offer.id)
    this.offer = undefined
  }
  set = (fn: (old: Profile) => Profile) => {
    if (this.stopped) return
    const p = fn(this.state.p)
    if (p === this.state.p) return
    if (!this.user) {
      if (this.guestBlocked) return this.publish(p, 'storage')
      try {
        localStorage.setItem(storageKey, JSON.stringify(p))
        this.publish(p, 'saved')
      } catch {
        this.publish(p, 'storage')
      }
      return
    }
    this.pending = { base: this.base, profile: p, token: crypto.randomUUID(), savedAt: Date.now() }
    this.cache()
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(this.sync, 400)
  }
  private cache() {
    if (!this.pending) return
    try {
      this.queue!.save(this.pending)
      this.publish(this.pending.profile, this.pending.rejected ? 'rejected' : 'saving')
    } catch {
      this.publish(this.pending.profile, 'storage')
    }
  }
  private async exchange() {
    if (!this.user || !this.db) return
    const id = this.user.id
    for (let tries = 0; tries < 5 && !this.stopped; tries++) {
      const sent = this.pending
      if (sent) {
        const { data, error, status } = await saveChanges(this.db, id, sent)
        if (this.stopped) return
        if (error && this.pending !== sent) continue
        checkResponse(error, status)
        if (data) {
          this.base = { profile: sent.profile, revision: data.revision }
          if (this.pending === sent) {
            this.pending = undefined
            try {
              this.queue!.acknowledge()
            } catch {
              this.publish(sent.profile, 'storage')
              return
            }
            this.publish(sent.profile, 'saved')
            return
          }
          if (this.pending) {
            this.pending.base = this.base
            this.cache()
          }
          continue
        }
      }
      const remote = await fetchRow(this.db, id, sent ? 0 : this.base.revision)
      if (this.stopped) return
      if (sent && !remote) throw new ProfileError('Profile unavailable')
      if (remote && remote.revision !== this.base.revision) {
        this.base = remote
        if (this.pending) {
          const p = mergeProfiles(this.pending.base.profile, this.pending.profile, remote.profile)
          this.pending = { ...this.pending, token: crypto.randomUUID(), base: remote, profile: p }
          this.cache()
        } else this.publish(remote.profile, 'saved')
      }
      if (!this.pending) {
        if (this.state.status === 'offline' || this.state.status === 'saving')
          this.publish(this.state.p, 'saved')
        return
      }
    }
    if (this.pending) throw Error('Concurrent edits')
  }
  sync = () => {
    if (this.state.status === 'rejected' || this.pending?.rejected) return Promise.resolve()
    if (!this.current)
      this.current = this.exchange()
        .catch((error) => {
          if (this.stopped) return
          if (error instanceof ProfileError) {
            if (this.pending) {
              this.pending.rejected = true
              this.cache()
            } else this.publish(this.state.p, 'rejected')
          } else if (this.state.status !== 'storage') this.publish(this.state.p, 'offline')
        })
        .finally(() => {
          this.current = undefined
        })
    return this.current
  }
  retry = () => {
    if (this.pending) this.pending.rejected = false
    this.publish(this.state.p, 'saving')
    return this.sync()
  }
  async flush() {
    await this.sync()
    if (this.pending) await this.sync()
    return !this.pending
  }
  watch() {
    if (!this.user) return
    const refresh = () => {
      if (!document.hidden) this.sync()
    }
    const tick = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('pagehide', this.sync)
    return () => {
      this.stopped = true
      window.clearTimeout(this.timer)
      window.clearInterval(tick)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('pagehide', this.sync)
    }
  }
}

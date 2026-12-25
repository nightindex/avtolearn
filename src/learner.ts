import { supabase } from './auth'
import { initial, emptyProfile, storageKey, type Profile } from './model'
import { mergeProfiles, hasStudy, importGuest } from './merge'
import type { User } from '@supabase/supabase-js'

type Snapshot = { revision: number; profile: Profile }
type Pending = { base: Snapshot; profile: Profile; token: string }
type Status = 'saved' | 'saving' | 'offline' | 'storage'
const guestMarker = storageKey + '.migration'
function guestId() {
  let id = localStorage.getItem(guestMarker)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(guestMarker, id)
  }
  return id
}
const table = () => supabase!.from('learner_profiles')
async function fetchRow(id: string, after = 0) {
  const { data, error } = await table()
    .select('revision,profile')
    .eq('user_id', id)
    .gt('revision', after)
    .maybeSingle()
  if (error) throw error
  return data as Snapshot | null
}
export async function openLearner(user?: User) {
  const guest = initial()
  if (!user) return new Learner({ revision: 0, profile: guest })
  let row = await fetchRow(user.id)
  if (!row) {
    const profile = {
      ...emptyProfile(),
      lang: guest.lang,
      dark: guest.dark,
      name:
        typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.slice(0, 28) : '',
    }
    const { error } = await table().insert({ user_id: user.id, profile })
    if (error && error.code !== '23505') throw error
    row = await fetchRow(user.id)
  }
  if (!row) throw Error('Profile unavailable')
  const learner = new Learner(row, user)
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
  private key: string
  constructor(
    private base: Snapshot,
    readonly user?: User,
  ) {
    this.state = { p: base.profile, status: 'saved' }
    this.key = storageKey + '.pending.' + user?.id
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
    const raw = localStorage.getItem(this.key)
    if (!raw) return
    const item: Pending = JSON.parse(raw)
    const remote = this.base
    const p =
      item.base.revision === remote.revision
        ? item.profile
        : mergeProfiles(item.base.profile, item.profile, remote.profile)
    this.set(() => p)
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
      try {
        localStorage.setItem(storageKey, JSON.stringify(p))
        this.publish(p, 'saved')
      } catch {
        this.publish(p, 'storage')
      }
      return
    }
    this.pending = { base: this.base, profile: p, token: crypto.randomUUID() }
    this.cache()
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(this.sync, 400)
  }
  private cache() {
    if (!this.pending) return
    try {
      localStorage.setItem(this.key, JSON.stringify(this.pending))
      this.publish(this.pending.profile, 'saving')
    } catch {
      this.publish(this.pending.profile, 'storage')
    }
  }
  private async exchange() {
    if (!this.user) return
    const id = this.user.id
    for (let tries = 0; tries < 5 && !this.stopped; tries++) {
      const sent = this.pending
      if (sent) {
        const { data, error } = await table()
          .update({ profile: sent.profile })
          .eq('user_id', id)
          .eq('revision', sent.base.revision)
          .select('revision')
          .maybeSingle()
        if (error) throw error
        if (this.stopped) return
        if (data) {
          this.base = { profile: sent.profile, revision: data.revision }
          if (this.pending === sent) {
            this.pending = undefined
            if (JSON.parse(localStorage.getItem(this.key) ?? 'null')?.token === sent.token)
              localStorage.removeItem(this.key)
            this.publish(sent.profile, 'saved')
            return
          }
          if (this.pending) this.pending.base = this.base
          continue
        }
      }
      const remote = await fetchRow(id, sent ? 0 : this.base.revision)
      if (this.stopped) return
      if (sent && !remote) throw Error('Profile unavailable')
      if (remote && remote.revision !== this.base.revision) {
        this.base = remote
        if (this.pending) {
          const p = mergeProfiles(this.pending.base.profile, this.pending.profile, remote.profile)
          this.pending = { ...this.pending, base: remote, profile: p }
          this.cache()
        } else this.publish(remote.profile, 'saved')
      }
      if (!this.pending) {
        if (this.state.status === 'offline') this.publish(this.state.p, 'saved')
        return
      }
    }
    if (this.pending) throw Error('Concurrent edits')
  }
  sync = () => {
    if (!this.current)
      this.current = this.exchange()
        .catch(() => {
          if (!this.stopped) this.publish(this.state.p, 'offline')
        })
        .finally(() => {
          this.current = undefined
        })
    return this.current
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

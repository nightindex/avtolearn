import { emptyProfile, storageKey, type Profile } from './model.ts'
import { decodeProfile, ProfileError } from './profile.ts'
import { mergeProfiles } from './merge.ts'

export type Snapshot = { revision: number; profile: Profile; needsUpgrade?: boolean }
export type Pending = { base: Snapshot; profile: Profile; token: string; savedAt: number; rejected?: boolean }

export function decodeSnapshot(value: unknown): Snapshot {
  if (
    !value ||
    typeof value !== 'object' ||
    !('revision' in value) ||
    typeof value.revision !== 'number' ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 1 ||
    !('profile' in value)
  )
    throw new ProfileError('Invalid snapshot')
  const profile = decodeProfile(value.profile, emptyProfile())
  const raw = value.profile as Partial<Profile>
  // Send derived legacy defaults and ticket links once, even if the learner
  // only edits an unrelated setting on the first save.
  const needsUpgrade = !raw.schemaVersion || Object.values(raw.ticketResults ?? {}).some((a) => !a.id)
  return { revision: value.revision, profile, needsUpgrade }
}

// Each live writer owns its slot. A reloaded tab can also recover the original single-slot format.
export class PendingQueue {
  private prefix: string
  private key: string
  private recovered = new Map<string, string>()
  private recoveredToken?: string
  damaged = false

  constructor(id: string) {
    this.prefix = storageKey + '.pending.' + id
    this.key = this.prefix + '.' + crypto.randomUUID()
  }

  recover(base: Snapshot): Pending | undefined {
    const items: Pending[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || (key !== this.prefix && !key.startsWith(this.prefix + '.'))) continue
      try {
        const raw = localStorage.getItem(key)
        if (!raw) continue
        const item = JSON.parse(raw)
        if (typeof item?.token !== 'string') throw new ProfileError('Invalid pending token')
        items.push({
          token: item.token,
          base: decodeSnapshot(item.base),
          profile: decodeProfile(item.profile, emptyProfile()),
          savedAt: Number.isSafeInteger(item.savedAt) ? item.savedAt : 0,
          rejected: item.rejected === true,
        })
        this.recovered.set(key, item.token)
      } catch {
        // Keep the unreadable record for recovery without blocking other pending changes.
        this.damaged = true
      }
    }
    if (!items.length) return
    items.sort((a, b) => a.savedAt - b.savedAt)
    let profile = base.profile
    for (const item of items) {
      profile =
        item.base.revision === base.revision && profile === base.profile
          ? item.profile
          : mergeProfiles(item.base.profile, item.profile, profile)
    }
    this.recoveredToken = crypto.randomUUID()
    return {
      base,
      profile,
      token: this.recoveredToken,
      savedAt: Date.now(),
      rejected: items.length === 1 && items[0].rejected && items[0].base.revision === base.revision,
    }
  }

  private remove(key: string, token: string) {
    // Another tab may have saved a newer edit since we read its slot.
    if (JSON.parse(localStorage.getItem(key) ?? 'null')?.token === token) localStorage.removeItem(key)
  }

  private clearRecovered() {
    for (const [key, token] of this.recovered) this.remove(key, token)
    this.recovered.clear()
  }

  save(item: Pending) {
    localStorage.setItem(this.key, JSON.stringify(item))
    // Only retire the prior copies once the merged snapshot is durable.
    this.clearRecovered()
  }

  acknowledge() {
    // Only this writer owns this slot. A quota failure may have left its previous token here.
    localStorage.removeItem(this.key)
    this.clearRecovered()
  }

  contains(item: Pending) {
    try {
      if (JSON.parse(localStorage.getItem(this.key) ?? 'null')?.token === item.token) return true
      return (
        item.token === this.recoveredToken &&
        this.recovered.size > 0 &&
        [...this.recovered].every(
          ([key, token]) => JSON.parse(localStorage.getItem(key) ?? 'null')?.token === token,
        )
      )
    } catch {
      return false
    }
  }
}

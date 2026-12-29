import { limitHistory, type Profile, type Draft, type Reading } from './model.ts'
import { activityOf, mergeActivity } from './activity.ts'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
function union<T>(a: T[] = [], b: T[] = []) {
  return Array.from(new Set([...a, ...b]))
}
function members<T>(base: T[] = [], local: T[] = [], remote: T[] = []) {
  return union(local, remote).filter((v) => !base.includes(v) || (local.includes(v) && remote.includes(v)))
}
function changes<T>(
  base: Record<string, T> = {},
  local: Record<string, T> = {},
  remote: Record<string, T> = {},
) {
  const result = { ...remote }
  for (const k of union(Object.keys(base), Object.keys(local))) {
    if (same(base[k], local[k])) continue
    if (local[k] === undefined) delete result[k]
    else result[k] = local[k]
  }
  return result
}
function sessions(drafts: Draft[] = []) {
  return Object.fromEntries(drafts.map((d) => [[d.lang, d.run.topic, d.run.topicMode].join('/'), d]))
}
export const blankReading: Reading = { done: [], positions: {} }

// Preserve independent changes. If two devices edit one answer, the last writer wins.
export function mergeProfiles(base: Profile, local: Profile, remote: Profile): Profile {
  const result = { ...remote }
  for (const field of ['name', 'lang', 'goal', 'dark', 'collapsed'] as const) {
    if (local[field] !== base[field]) Object.assign(result, { [field]: local[field] })
  }
  const a = base.reading ?? blankReading,
    b = local.reading ?? blankReading,
    c = remote.reading ?? blankReading
  const today = new Date().toDateString()
  const known = new Set(base.attempts.map((a) => a.id))
  const history = new Map(remote.attempts.map((a) => [a.id, a]))
  let added = 0
  for (const attempt of local.attempts) {
    if (known.has(attempt.id) || history.has(attempt.id)) continue
    history.set(attempt.id, attempt)
    added++
  }
  const activity = mergeActivity(base, local, remote)
  const previousActivity = activityOf(remote)
  const reported = Object.entries(activity).reduce(
    (sum, [date, totals]) => sum + totals.attempts - (previousActivity[date]?.attempts ?? 0),
    0,
  )
  return {
    ...result,
    imports: union(remote.imports, local.imports),
    saved: members(base.saved, local.saved, remote.saved),
    savedTickets: members(base.savedTickets, local.savedTickets, remote.savedTickets),
    mistakeIds: members(base.mistakeIds, local.mistakeIds, remote.mistakeIds),
    latest: changes(base.latest, local.latest, remote.latest),
    ticketResults: changes(base.ticketResults, local.ticketResults, remote.ticketResults),
    bankDrafts: changes(base.bankDrafts, local.bankDrafts, remote.bankDrafts),
    mixedDrafts: changes(base.mixedDrafts, local.mixedDrafts, remote.mixedDrafts),
    topicDrafts: Object.values(
      changes(sessions(base.topicDrafts), sessions(local.topicDrafts), sessions(remote.topicDrafts)),
    ),
    attempts: limitHistory([...history.values()].sort((a, b) => b.at - a.at)),
    completed: Math.max(remote.completed + Math.max(added, reported), local.completed),
    activity,
    daily: {
      date: today,
      ids: union(
        local.daily.date === today ? local.daily.ids : [],
        remote.daily.date === today ? remote.daily.ids : [],
      ),
    },
    reading: {
      last: b.last === a.last ? c.last : b.last,
      done: members(a.done, b.done, c.done),
      positions: changes(a.positions, b.positions, c.positions),
    },
  }
}

export function hasStudy(p: Profile) {
  return !!(
    p.completed ||
    p.saved.length ||
    p.savedTickets?.length ||
    Object.keys(p.latest).length ||
    p.topicDrafts?.length ||
    Object.values(p.bankDrafts ?? {}).some(Boolean) ||
    Object.keys(p.mixedDrafts ?? {}).length ||
    p.reading?.last ||
    p.reading?.done.length
  )
}

export function importGuest(empty: Profile, guest: Profile, account: Profile, id: string) {
  if (account.imports?.includes(id)) return account
  // Prefer existing account answers and active sessions over guest conflicts.
  const merged = mergeProfiles(empty, account, guest)
  const existing = new Set(account.attempts.map((attempt) => attempt.id))
  const duplicates = guest.attempts.filter((attempt) => existing.has(attempt.id)).length
  return {
    ...merged,
    name: account.name || guest.name,
    lang: account.lang,
    dark: account.dark,
    goal: hasStudy(account) ? account.goal : guest.goal,
    completed: account.completed + guest.completed - duplicates,
    imports: union(account.imports, [id]),
  }
}

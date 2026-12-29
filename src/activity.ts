import type { Attempt, Profile } from './model.ts'

export type DailyTotals = { attempts: number; score: number; total: number }
export type Activity = Record<string, DailyTotals>

// Reporting uses the same Uzbekistan calendar day on every device and in Postgres.
const tashkent = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tashkent',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
export const activityDay = (at: number) => tashkent.format(at)
const zero: DailyTotals = { attempts: 0, score: 0, total: 0 }

function add(days: Activity, a: Attempt) {
  const date = activityDay(a.at)
  const previous = days[date] ?? zero
  days[date] = {
    attempts: previous.attempts + 1,
    score: previous.score + a.score,
    total: previous.total + a.total,
  }
}

export function activityOf(p: Profile): Activity {
  if (p.activity) return p.activity
  const days: Activity = {}
  for (const a of p.attempts) add(days, a)
  return days
}

export function recordActivity(p: Profile, attempt: Attempt) {
  const days = { ...activityOf(p) }
  add(days, attempt)
  return days
}

// Apply only local increases since the common revision. Ignore attempts already
// accepted by the server, including a retry after a lost acknowledgement.
export function mergeActivity(base: Profile, local: Profile, remote: Profile): Activity {
  const original = activityOf(base)
  const result = { ...activityOf(remote) }
  const known = new Set(base.attempts.map((a) => a.id))
  const received = new Set(remote.attempts.map((a) => a.id))
  const duplicate: Activity = {}
  const added = local.attempts.filter((a) => !known.has(a.id))
  // An acknowledged batch may have contained more than 100 attempts. When the
  // entire retained part is already present, its rolled-off totals are there too.
  if (added.length && added.every((a) => received.has(a.id))) return result
  for (const a of added) if (received.has(a.id)) add(duplicate, a)
  for (const [date, current] of Object.entries(activityOf(local))) {
    const start = original[date] ?? zero
    const prior = result[date] ?? zero
    const overlap = duplicate[date] ?? zero
    const attempts = current.attempts - start.attempts - overlap.attempts
    if (attempts <= 0) continue
    const total = Math.max(0, current.total - start.total - overlap.total)
    const score = Math.max(0, current.score - start.score - overlap.score)
    result[date] = {
      attempts: prior.attempts + attempts,
      total: prior.total + total,
      score: prior.score + Math.min(total, score),
    }
  }
  return result
}

export function validActivity(v: unknown): v is Activity {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  return Object.entries(v).every(([date, entry]) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !entry || typeof entry !== 'object') return false
    const time = Date.parse(date)
    return (
      Number.isFinite(time) &&
      new Date(time).toISOString().slice(0, 10) === date &&
      [entry.attempts, entry.score, entry.total].every((n) => Number.isSafeInteger(n) && n >= 0) &&
      entry.attempts > 0 &&
      entry.score <= entry.total
    )
  })
}

export function weekEnding(ending: string) {
  const end = Date.parse(ending)
  return Array.from({ length: 7 }, (_, i) => new Date(end - (6 - i) * 86400000).toISOString().slice(0, 10))
}

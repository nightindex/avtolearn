import type { Profile } from './model.ts'

type QuestionState = { correct: boolean | null; mistake: number | null }

function questionChanges(base: Profile, next: Profile) {
  const updates: Record<string, QuestionState | null> = {}
  if (base.latest === next.latest && base.mistakeIds === next.mistakeIds) return updates
  // A corrected question can still be in the mistake log. Clearing that log must
  // not remove the last answer. Preserve the original display order as well.
  const before = new Map(base.mistakeIds.map((id, index) => [id, index]))
  const after = new Map(next.mistakeIds.map((id, index) => [id, index]))
  const ids = new Set([...Object.keys(base.latest), ...Object.keys(next.latest)].map(Number))
  for (const id of before.keys()) ids.add(id)
  for (const id of after.keys()) ids.add(id)
  for (const id of ids) {
    if (base.latest[id] === next.latest[id] && before.get(id) === after.get(id)) continue
    const correct = next.latest[id] ?? null
    const mistake = after.get(id) ?? null
    updates[id] = correct === null && mistake === null ? null : { correct, mistake }
  }
  return updates
}

export function learningChanges(base: Profile, next: Profile, upgrade = false) {
  const profile: Record<string, unknown> = {}
  const keys = new Set([...Object.keys(base), ...Object.keys(next)] as (keyof Profile)[])
  for (const key of keys) {
    if (key === 'latest' || key === 'mistakeIds' || key === 'attempts' || key === 'activity') continue
    if (!upgrade && (base[key] === next[key] || JSON.stringify(base[key]) === JSON.stringify(next[key])))
      continue
    // Top-level null removes an optional setting. Drafts and reading state stay
    // independent of a change to another field such as the daily goal.
    profile[key] = next[key] ?? null
  }
  const previous = new Map(base.attempts.map((a) => [a.id, a]))
  const changed = next.attempts.filter((a) => {
    const old = previous.get(a.id)
    previous.delete(a.id)
    // limitHistory can turn an existing review into a summary.
    return old !== a && (!old || JSON.stringify(old) !== JSON.stringify(a))
  })
  // The database increments normal submissions itself. Include changed days so
  // guest imports and batches beyond the history limit can carry their totals.
  const activity =
    next.activity && next.activity !== base.activity
      ? Object.fromEntries(
          Object.entries(next.activity).filter(([date, value]) => {
            const old = base.activity?.[date]
            return (
              !old ||
              old.attempts !== value.attempts ||
              old.score !== value.score ||
              old.total !== value.total
            )
          }),
        )
      : undefined
  return {
    profile,
    attempts: changed,
    removed: [...previous.keys()],
    questions: questionChanges(base, next),
    activity,
  }
}

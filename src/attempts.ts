import type { Attempt } from './model.ts'

export const isAttemptId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

// Legacy snapshots can survive in a guest profile, an offline save and the database.
// Use the same UUIDv8 layout as the SQL backfill so those copies converge on one ID.
// The final word distinguishes repeated identical summaries in a single old snapshot.
const legacyModes = ['topics', 'tickets', 'random', 'exam', 'mistakes', 'saved', 'bank']
const hex = (n: number, width: number) => n.toString(16).padStart(width, '0').slice(0, width)

function legacyPrefix(a: Attempt) {
  const time = hex(a.at, 12)
  return [
    time.slice(0, 8),
    time.slice(8),
    '8' + hex(legacyModes.indexOf(a.mode) + 1, 3),
    '8' + hex(a.ticket ?? 0, 3),
    hex(a.score, 4) + hex(a.total, 4),
  ].join('-')
}

export function identifyAttempts(rows: Attempt[]) {
  const counts = new Map<string, number>()
  return rows.map((row) => {
    if (row.id) return { ...row, id: row.id.toLowerCase() }
    const key = legacyPrefix(row)
    const occurrence = counts.get(key) ?? 0
    counts.set(key, occurrence + 1)
    return { ...row, id: key + hex(occurrence, 4) }
  })
}

export function identifyTicket(result: Attempt, attempts: Attempt[]) {
  if (result.id) return { ...result, id: result.id.toLowerCase() }
  const matching = attempts.find(
    (a) =>
      a.ticket === result.ticket &&
      a.at === result.at &&
      a.score === result.score &&
      a.total === result.total &&
      !a.partial,
  )
  return { ...result, id: matching?.id ?? legacyPrefix(result) + '0000' }
}

import type { Ticket } from './catalog.ts'
import type { Draft, Profile } from './model.ts'

// A compact change detector for ordered question IDs. A ticket is shuffled for each attempt.
export function catalogVersion(ids: number[]) {
  return ids.reduce((version, id) => Math.imul(version ^ id, 16777619) >>> 0, 2166136261)
}
export const ticketVersion = (ids: number[]) => catalogVersion([...ids].sort((a, b) => a - b))

// Frozen membership signatures for unversioned summaries through b6fe98c, indexed by ticket ID.
// Ticket 65 had multiple sets of 20 questions. Only a matching detailed review can identify it.
const legacyVersions = [
  undefined,
  1036261946,
  3874013397,
  4163871881,
  3983666843,
  1094273855,
  4161420467,
  4100749751,
  2630537145,
  3752679884,
  1370774600,
  3850872221,
  835635768,
  2834683225,
  297933823,
  897677147,
  3358994154,
  2470290689,
  3600424683,
  805680238,
  2194632581,
  4181618341,
  1944028287,
  3603259897,
  1171507191,
  1284698960,
  596780686,
  3731008028,
  3678554139,
  1155282944,
  2952530071,
  512574456,
  2384821628,
  2791112782,
  2854895036,
  3509057263,
  4266199051,
  270486930,
  3574950053,
  3777983634,
  4155981772,
  2688837170,
  888663660,
  2285463480,
  1818482313,
  110108684,
  3625750714,
  3955371922,
  2401522767,
  1612123967,
  1067433724,
  1328476104,
  2258967934,
  2812488691,
  196233607,
  1419988336,
  784986962,
  572968618,
  2401242837,
  3544323629,
  1090348087,
  2080600155,
  2454555253,
  365915893,
  873798763,
  undefined,
  1418545641,
]

export function currentTicketResult(p: Profile, ticket: Ticket) {
  const result = p.ticketResults?.[ticket.id]
  if (!result || result.total !== ticket.ids.length) return
  const version = result.ticketVersion ?? legacyVersions[ticket.id]
  if (version === ticketVersion(ticket.ids)) return result
}

export function resumeBank(saved: Draft | undefined, ids: number[]): Draft | undefined {
  if (!saved?.run.fullBank || !ids.length) return
  const previous = saved.run.ids
  const version = catalogVersion(ids)
  if (previous.length === ids.length && previous.every((id, i) => ids[i] === id))
    return saved.catalogVersion === version ? saved : { ...saved, catalogVersion: version }

  const known = new Set(ids)
  const answers = Object.fromEntries(Object.entries(saved.answers).filter(([id]) => known.has(Number(id))))
  const translated =
    saved.translated &&
    Object.fromEntries(Object.entries(saved.translated).filter(([id]) => Object.hasOwn(answers, id)))
  const current = ids.indexOf(previous[saved.index])
  const index = current >= 0 ? current : ids.findIndex((id) => !Object.hasOwn(answers, id))
  if (index < 0 || !previous.some((id) => known.has(id))) return
  return { ...saved, run: { ...saved.run, ids }, catalogVersion: version, index, answers, translated }
}

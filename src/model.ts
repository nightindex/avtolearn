import type { Language } from './catalog'
export type Mode = 'tickets' | 'random' | 'exam' | 'mistakes' | 'saved' | 'bank'
export type Page = 'home' | 'lessons' | 'signs' | 'penalties' | 'progress' | Exclude<Mode, 'exam' | 'random'>
export type TicketFilter = 'all' | 'fresh' | 'passed' | 'failed' | 'saved'
export type TicketOrigin = { filter: TicketFilter; source: number | 'next' | 'random'; top: number }
export type ListFilter = 'all' | 'fresh' | 'right' | 'wrong'
export type ListOrigin = {
  filter: ListFilter
  query: string
  limit: number
  anchor?: number
  position: number
  scroll: number
}
export type Run = {
  listOrigin?: ListOrigin
  mode: Mode
  ids: number[]
  ticket?: number
  origin?: TicketOrigin
}
export type Draft = {
  run: Run
  lang: Language
  examLang?: Language
  translated?: Record<number, { lang: Language; correct: boolean }>
  index: number
  answers: Record<number, number>
  until: number
}
// A draft belongs to the current browser history entry. Never reuse an answer
// across languages, because the source uses different IDs for each translation.
export function draft(lang: Language): Draft | undefined {
  const value = history.state?.avtoDraft as Draft | undefined
  if (value?.lang === lang && value.run.ids[value.index] !== undefined) return value
}
export function clearDraft() {
  if (history.state?.avtoDraft) history.replaceState(null, '')
}
export type Attempt = { mode: Mode; ticket?: number; score: number; total: number; at: number }
export const passPercent = 90
export const ticketStatus = (score: number, total: number) =>
  score * 100 >= total * passPercent ? 'passed' : 'failed'
export type Profile = {
  savedTickets?: number[]
  ticketResults?: Record<number, Attempt>
  lang: Language
  collapsed?: boolean
  dark: boolean
  name: string
  saved: number[]
  mistakeIds: number[]
  latest: Record<number, boolean>
  attempts: Attempt[]
  completed: number
  daily: { date: string; ids: number[] }
  goal: number
}
export const storageKey = 'avtolearn.v2.learner.1'
export const day = () => new Date().toDateString()
export function initial(): Profile {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) {
      const profile: Profile = JSON.parse(saved)
      // Migrate the most recent remaining attempt for each ticket before history rolls over.
      if (!profile.ticketResults) {
        profile.ticketResults = {}
        for (const a of profile.attempts) {
          if (a.ticket) profile.ticketResults[a.ticket] ??= a
        }
      }
      // Only migrate once. An empty list may be an intentional reset.
      profile.mistakeIds ??= Object.keys(profile.latest)
        .map(Number)
        .filter((id) => profile.latest[id] === false)
      return profile
    }
  } catch {
    /* Private browsing may disable storage. */
  }
  return {
    lang: 'ru',
    dark: false,
    name: '',
    saved: [],
    mistakeIds: [],
    latest: {},
    attempts: [],
    completed: 0,
    daily: { date: day(), ids: [] },
    goal: 20,
  }
}
export function record(p: Profile, run: Run, answers: Record<number, boolean>): Profile {
  const entries = Object.keys(answers).map(Number)
  const attempt = {
    mode: run.mode,
    ticket: run.ticket,
    score: Object.values(answers).filter(Boolean).length,
    total: run.ids.length,
    at: Date.now(),
  }
  const today = day()
  const ids = Array.from(new Set([...(today === p.daily.date ? p.daily.ids : []), ...entries]))
  return {
    ...p,
    mistakeIds: [...new Set([...p.mistakeIds, ...entries.filter((id) => answers[id] === false)])],
    latest: { ...p.latest, ...answers },
    completed: p.completed + 1,
    ticketResults: run.ticket ? { ...p.ticketResults, [run.ticket]: attempt } : p.ticketResults,
    attempts: [attempt, ...p.attempts].slice(0, 100),
    daily: { date: today, ids },
  }
}
export const mistakes = (p: Profile) => p.mistakeIds
export function evaluatePractice(p: Profile, id: number, correct: boolean): Profile {
  return {
    ...p,
    latest: { ...p.latest, [id]: correct },
    mistakeIds: correct || p.mistakeIds.includes(id) ? p.mistakeIds : [...p.mistakeIds, id],
  }
}

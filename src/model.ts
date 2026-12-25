import type { Language } from './catalog'
export type Mode = 'topics' | 'tickets' | 'random' | 'exam' | 'mistakes' | 'saved' | 'bank'
export type Page = 'home' | 'lessons' | 'signs' | 'penalties' | 'progress' | 'autodrome' | Exclude<Mode, 'exam' | 'random'>
export type TicketFilter = 'all' | 'fresh' | 'passed' | 'failed' | 'saved'
export type TicketOrigin = {
  filter: TicketFilter
  query?: string
  source: number | 'next' | 'random'
  top: number
  scroll?: number
}
export type ListFilter = 'all' | 'fresh' | 'right' | 'wrong'
export type ListOrigin = {
  filter: ListFilter
  query: string
  limit: number
  anchor?: number
  position: number
  scroll: number
}
export type TopicFilter = 'all' | 'new' | 'active' | 'finished' | 'errors'
export type TopicOrigin = {
  filter?: TopicFilter
  selected: string
  section: 'topic_rules' | 'topic_aid' | 'topic_safe'
  query: string
  shuffle: boolean
  expanded?: string
  scroll: number
}
export type TopicMode = 'next' | 'all' | 'random' | 'wrong' | 'unanswered'
export type Run = {
  fullBank?: boolean
  topicMode?: TopicMode
  topicOrigin?: TopicOrigin
  topic?: Extract<import('./i18n').Key, `topic_${string}`>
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
export function draft(lang: Language, owner?: string): Draft | undefined {
  if (history.state?.learner !== owner) return
  const value = history.state?.avtoDraft as Draft | undefined
  if (value?.lang === lang && value.run.ids[value.index] !== undefined) return value
}
export function clearDraft() {
  if (history.state?.avtoDraft) history.replaceState(null, '')
}
export type Attempt = {
  topic?: Run['topic']
  mode: Mode
  ticket?: number
  score: number
  total: number
  at: number
}
export const passPercent = 90
export const ticketStatus = (score: number, total: number) =>
  score * 100 >= total * passPercent ? 'passed' : 'failed'
export type Reading = { last?: number; done: number[]; positions: Record<number, number> }
export type Profile = {
  reading?: Reading
  imports?: string[]
  bankDrafts?: Partial<Record<Language, Draft>>
  topicDrafts?: Draft[]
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
      if (!profile.reading) {
        try {
          const old = JSON.parse(localStorage.getItem('avtolearn.reading.v1') ?? 'null')
          if (Array.isArray(old?.done) && old.positions) profile.reading = old
        } catch {}
      }
      return profile
    }
  } catch {
    /* Private browsing may disable storage. */
  }
  return emptyProfile()
}
export function emptyProfile(): Profile {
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
// Separate sessions by language because answer IDs differ across translations.
function otherSessions(p: Profile, run: Run) {
  return (
    p.topicDrafts?.filter(
      (d) => d.lang !== p.lang || d.run.topic !== run.topic || d.run.topicMode !== run.topicMode,
    ) ?? []
  )
}
export function savePractice(p: Profile, value: Draft): Profile {
  if (value.lang !== p.lang) return p
  if (value.run.fullBank) {
    return { ...p, bankDrafts: { ...p.bankDrafts, [value.lang]: value } }
  }
  if (!value.run.topicMode || (!value.index && !Object.keys(value.answers).length)) return p
  return { ...p, topicDrafts: [value, ...otherSessions(p, value.run)] }
}
export function record(p: Profile, run: Run, answers: Record<number, boolean>): Profile {
  const entries = Object.keys(answers).map(Number)
  const attempt = {
    mode: run.mode,
    topic: run.topic,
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
    // Practice answers are saved on selection. A resumed quiz can contain older
    // answers that the learner has since corrected in another practice mode.
    bankDrafts: run.fullBank ? { ...p.bankDrafts, [p.lang]: undefined } : p.bankDrafts,
    latest: run.topicMode || run.fullBank ? p.latest : { ...p.latest, ...answers },
    topicDrafts: run.topicMode ? otherSessions(p, run) : p.topicDrafts,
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

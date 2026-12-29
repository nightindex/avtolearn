import { sample, type Language, type Question } from './catalog.ts'
import { catalogVersion, resumeBank, ticketVersion } from './catalogProgress.ts'
import { decodeProfile, validDraft, validReading } from './profile.ts'
import { recordActivity, type Activity } from './activity.ts'
export type Mode = 'topics' | 'tickets' | 'random' | 'exam' | 'mistakes' | 'saved' | 'bank'
export type Page =
  | 'home'
  | 'lessons'
  | 'signs'
  | 'penalties'
  | 'progress'
  | 'autodrome'
  | 'mixed-tests'
  | Exclude<Mode, 'exam' | 'random'>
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
export const mixedSizes = [10, 20, 50, 100, 200, 500]
export type TestOptions = {
  language: Language
  timed: boolean
  immediateFeedback?: boolean
  stopOnThirdMistake?: boolean
  shuffleAnswers: boolean
  shuffleQuestions?: boolean
}
export type Run = {
  replay?: AttemptReview
  options?: TestOptions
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
  catalogVersion?: number
  seed?: number
  elapsedMs?: number
  savedAt?: number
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
  const value = history.state?.avtoDraft
  if (validDraft(value) && value.lang === lang) return value
}
export function clearDraft() {
  if (history.state?.avtoDraft) history.replaceState(null, '')
}
export type AttemptReview = Pick<Draft, 'answers' | 'lang' | 'examLang' | 'seed' | 'translated'> & {
  ids: number[]
  elapsed: number
  wrong: number[]
  stoppedOnMistakes?: boolean
}
export type Attempt = {
  id: string
  ticketVersion?: number
  review?: AttemptReview
  examIds?: number[]
  answered?: number
  timed?: boolean
  immediateFeedback?: boolean
  size?: number
  partial?: boolean
  topic?: Run['topic']
  mode: Mode
  ticket?: number
  score: number
  total: number
  at: number
}
export const passPercent = 90
export const isTimed = (run: Run) =>
  run.mode === 'exam' || (run.options?.timed === true && !(run.mode === 'random' && run.ids.length === 500))
export const resumable = (run: Run) =>
  !isTimed(run) && !!(run.topicMode || run.fullBank || run.mode === 'random')
export const durationMinutes = (count: number) => Math.ceil((count * 25) / 20)
// Templates keep the full exam clock even while the newest ticket is incomplete.
export const runMinutes = (run: Run) => run.mode === 'tickets' ? 25 : durationMinutes(run.ids.length)
export const passingCount = (count: number) => Math.ceil((count * passPercent) / 100)
export function reachedMistakeLimit(run: Run, results: Record<number, boolean>) {
  return (
    run.mode === 'exam' &&
    run.options?.stopOnThirdMistake === true &&
    Object.values(results).filter((correct) => correct === false).length >= 3
  )
}

export function sampleExam(ids: number[], attempts: Attempt[], count = 20) {
  // Keep all questions from a submitted mock exam out of immediate retries, even after an early stop.
  const recent = attempts.filter((a) => a.mode === 'exam' && (a.review || a.examIds)).slice(0, 10)
  const age = new Map<number, number>()
  recent.forEach((attempt, index) => {
    for (const id of attempt.review?.ids ?? attempt.examIds ?? []) {
      if (!age.has(id)) age.set(id, index)
    }
  })
  const fresh = ids.filter((id) => !age.has(id))
  if (fresh.length >= count) return sample(fresh, count)

  // On smaller catalogs, fill only the shortage from the oldest exams, breaking ties randomly.
  const seen = ids.filter((id) => age.has(id))
  const oldest = sample(seen, seen.length).sort((a, b) => age.get(b)! - age.get(a)!)
  return sample([...fresh, ...oldest.slice(0, count - fresh.length)], count)
}
export function clockText(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return (
    (hours ? hours + ':' : '') +
    String(minutes).padStart(2, '0') +
    ':' +
    String(seconds % 60).padStart(2, '0')
  )
}

// Bound the saved answers separately from the smaller summaries, including after device sync.
export function limitHistory(attempts: Attempt[]) {
  return attempts.slice(0, 100).map((attempt, i) => {
    if (i < 10 || !attempt.review) return attempt
    const { review, ...summary } = attempt
    return attempt.mode === 'exam' ? { ...summary, examIds: review.ids } : summary
  })
}
export function attemptStats(a: Attempt) {
  // Legacy timed attempts only kept the score denominator, never the number attempted.
  const answered = a.answered ?? (a.partial || a.timed === false ? a.total : undefined)
  const size = a.size ?? (a.partial ? undefined : a.total)
  const timed = a.timed ?? (a.mode === 'exam' ? true : a.partial ? false : undefined)
  const accuracy = answered ? Math.round((100 * a.score) / answered) : undefined
  const score = a.total ? Math.round((100 * a.score) / a.total) : undefined
  return { answered, size, timed, accuracy, score }
}

// Some choices refer to the other answers by position. Keep the whole set intact.
const referencesOptions =
  /ответ|вариант|вышеперечис|вышеуказ|перечислен|перв.{0,12}втор|javob|жавоб|variant|yuqorida|юқорида|sanab|санаб|barchasi|барчаси|hammasi|ҳаммаси|[fф][1-6]/i
const numberedAnswer = /(ответ|жавоб|javob|вариант|variant)\s*[:№-]?\s*[1-6]\b/i
export function explanationText(q: Question) {
  // Imported explanations can number a choice differently from the catalog.
  // Omit the number only when the full correct answer follows it.
  return q.explanation.replace(/((?:ответ|жавоб|javob):\s*)[1-6]\.\s+(.+)$/i, (match, label, text) =>
    q.answers.some((a) => a.correct && a.text === text.replace(/\.$/, '')) ? label + text : match,
  )
}
// A saved attempt can predate the consolidation of duplicate answer sets.
export function selectedAnswer(q: Question, id: number | undefined) {
  return id === undefined ? undefined : q.answers.find((a) => a.id === id || a.legacyIds?.includes(id))
}
export function orderedAnswers(q: Question, seed?: number) {
  if (
    seed === undefined ||
    numberedAnswer.test(q.explanation) ||
    q.answers.some((a) => referencesOptions.test(a.text))
  )
    return q.answers
  // A per-question stream keeps keyboard and pointer order stable across review and reload.
  let state = (seed ^ Math.imul(q.id, 0x9e3779b1)) >>> 0
  const choices = [...q.answers]
  for (let i = choices.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const j = Math.floor((state / 4294967296) * (i + 1))
    ;[choices[i], choices[j]] = [choices[j], choices[i]]
  }
  return choices
}
export const ticketStatus = (score: number, total: number) =>
  score * 100 >= total * passPercent ? 'passed' : 'failed'
export type Reading = { last?: number; done: number[]; positions: Record<number, number> }
export type Profile = {
  schemaVersion: 1
  activity?: Activity
  reading?: Reading
  imports?: string[]
  bankDrafts?: Partial<Record<Language, Draft>>
  mixedDrafts?: Record<string, Draft>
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
export function loadGuest() {
  let saved
  try {
    saved = localStorage.getItem(storageKey)
  } catch {
    return { profile: emptyProfile(), blocked: false }
  }
  if (saved === null) return { profile: emptyProfile(), blocked: false }
  try {
    const profile = decodeProfile(JSON.parse(saved), emptyProfile())
    if (!profile.reading) {
      try {
        const old = JSON.parse(localStorage.getItem('avtolearn.reading.v1') ?? 'null')
        if (validReading(old)) profile.reading = old
      } catch {
        /* Ignore unreadable legacy lesson data. */
      }
    }
    return { profile, blocked: false }
  } catch {
    return { profile: emptyProfile(), blocked: true }
  }
}
export function initial() {
  return loadGuest().profile
}
export function emptyProfile(): Profile {
  return {
    schemaVersion: 1,
    lang: 'uz',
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
const mixedKey = (lang: Language, run: Run) => lang + '/' + run.ids.length
export function mixedSessions(p: Profile, catalog: number[]) {
  const known = new Set(catalog)
  return Object.values(p.mixedDrafts ?? {})
    .filter(
      (d) =>
        d.lang === p.lang &&
        d.run.mode === 'random' &&
        resumable(d.run) &&
        d.run.ids[d.index] !== undefined &&
        d.run.ids.every((id) => known.has(id)),
    )
    .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
}
export function savePractice(p: Profile, value: Draft): Profile {
  if (value.lang !== p.lang) return p
  if (value.run.fullBank) {
    const saved = { ...value, catalogVersion: catalogVersion(value.run.ids) }
    return { ...p, bankDrafts: { ...p.bankDrafts, [value.lang]: saved } }
  }
  if (!value.index && !Object.keys(value.answers).length) return p
  if (value.run.mode === 'random' && resumable(value.run))
    return { ...p, mixedDrafts: { ...p.mixedDrafts, [mixedKey(p.lang, value.run)]: value } }
  if (!value.run.topicMode) return p
  return { ...p, topicDrafts: [value, ...otherSessions(p, value.run)] }
}
export function latestPractice(p: Profile, catalog: number[]) {
  const known = new Set(catalog)
  return [...(p.topicDrafts ?? []), resumeBank(p.bankDrafts?.[p.lang], catalog), ...mixedSessions(p, catalog)]
    .filter((d): d is Draft => {
      if (!d || d.lang !== p.lang || d.run.ids[d.index] === undefined) return false
      const { ids, mode, fullBank, topic, topicMode } = d.run
      const answered = Object.keys(d.answers).length
      if ((!answered && !d.index) || answered === ids.length) return false
      if (mode === 'random') return true
      if (mode === 'bank' && fullBank) return true
      return mode === 'topics' && !!topic && !!topicMode && ids.every((id) => known.has(id))
    })
    .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))[0]
}
function addDaily(p: Profile, entries: number[]) {
  const date = day()
  return { date, ids: [...new Set([...(p.daily.date === date ? p.daily.ids : []), ...entries])] }
}
export function record(p: Profile, run: Run, answers: Record<number, boolean>, snapshot?: Draft): Profile {
  const entries = Object.keys(answers).map(Number)
  const exam = isTimed(run)
  const savedPractice = resumable(run)
  let mixedDrafts = p.mixedDrafts
  if (run.mode === 'random' && savedPractice) {
    mixedDrafts = { ...mixedDrafts }
    delete mixedDrafts[mixedKey(p.lang, run)]
  }
  const partial = !exam && entries.length < run.ids.length
  const attempt = {
    id: crypto.randomUUID(),
    timed: exam,
    examIds: run.mode === 'exam' && !snapshot ? run.ids : undefined,
    immediateFeedback: run.options?.immediateFeedback,
    size: run.ids.length,
    answered: entries.length,
    mode: run.mode,
    topic: run.topic,
    ticket: run.ticket,
    ticketVersion: run.ticket ? ticketVersion(run.ids) : undefined,
    score: Object.values(answers).filter(Boolean).length,
    total: exam ? run.ids.length : entries.length,
    partial,
    at: Date.now(),
  }
  const wrong = entries.filter((id) => answers[id] === false)
  const review: AttemptReview | undefined = snapshot && {
    ids: run.ids,
    answers: snapshot.answers,
    lang: snapshot.lang,
    examLang: snapshot.examLang,
    translated: snapshot.translated,
    elapsed: Math.floor((snapshot.elapsedMs ?? 0) / 1000),
    seed: snapshot.seed,
    wrong,
    stoppedOnMistakes: reachedMistakeLimit(run, answers) || undefined,
  }
  return {
    ...p,
    mistakeIds: [...new Set([...p.mistakeIds, ...wrong])],
    // Practice answers are saved on selection. A resumed quiz can contain older
    // answers that the learner has since corrected in another practice mode.
    bankDrafts: run.fullBank ? { ...p.bankDrafts, [p.lang]: undefined } : p.bankDrafts,
    mixedDrafts,
    latest: savedPractice ? p.latest : { ...p.latest, ...answers },
    topicDrafts: run.topicMode && !exam ? otherSessions(p, run) : p.topicDrafts,
    completed: p.completed + 1,
    activity: recordActivity(p, attempt),
    ticketResults: run.ticket && !partial ? { ...p.ticketResults, [run.ticket]: attempt } : p.ticketResults,
    attempts: limitHistory([{ ...attempt, review }, ...p.attempts]),
    daily: savedPractice ? p.daily : addDaily(p, entries),
  }
}
export const mistakes = (p: Profile) => p.mistakeIds.filter((id) => p.latest[id] === false)
export function evaluatePractice(p: Profile, id: number, correct: boolean): Profile {
  return {
    ...p,
    latest: { ...p.latest, [id]: correct },
    daily: addDaily(p, [id]),
    mistakeIds: correct || p.mistakeIds.includes(id) ? p.mistakeIds : [...p.mistakeIds, id],
  }
}

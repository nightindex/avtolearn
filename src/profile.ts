import type { Attempt, Draft, Profile, Reading } from './model.ts'
import { ticketVersion } from './catalogProgress.ts'
import { identifyAttempts, identifyTicket, isAttemptId } from './attempts.ts'
import { isTopicKey } from './i18n.ts'
import { validActivity } from './activity.ts'

export class ProfileError extends Error {}

const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const count = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const lastReportTime = Date.parse('9999-12-31T23:59:59.999+05:00')
const ids = (v: unknown): v is number[] => Array.isArray(v) && v.every(count)
const language = (v: unknown) => v === 'ru' || v === 'uz' || v === 'uz-cyrl'
const bool = (v: unknown) => typeof v === 'boolean'
const mode = (v: unknown) =>
  typeof v === 'string' && ['topics', 'tickets', 'random', 'exam', 'mistakes', 'saved', 'bank'].includes(v)
const optional = (v: unknown, valid: (value: unknown) => boolean) => v === undefined || valid(v)
const byId = (v: unknown, valid: (value: unknown) => boolean) =>
  object(v) && Object.entries(v).every(([key, value]) => /^\d+$/.test(key) && valid(value))

function validAnswers(v: Record<string, unknown>) {
  return (
    language(v.lang) &&
    optional(v.examLang, language) &&
    optional(v.seed, count) &&
    byId(v.answers, count) &&
    optional(v.translated, (values) =>
      byId(values, (item) => object(item) && language(item.lang) && bool(item.correct)),
    )
  )
}

export function validDraft(v: unknown): v is Draft {
  if (!object(v) || !validAnswers(v) || !object(v.run)) return false
  const run = v.run
  return (
    ids(run.ids) &&
    count(v.index) &&
    v.index < run.ids.length &&
    mode(run.mode) &&
    run.replay === undefined &&
    optional(run.fullBank, bool) &&
    optional(
      run.topicMode,
      (m) => typeof m === 'string' && ['next', 'all', 'random', 'wrong', 'unanswered'].includes(m),
    ) &&
    optional(run.topic, isTopicKey) &&
    optional(run.ticket, count) &&
    optional(
      run.options,
      (o) => object(o) && language(o.language) && bool(o.timed) && bool(o.shuffleAnswers),
    ) &&
    optional(v.catalogVersion, count) &&
    optional(v.savedAt, count) &&
    optional(v.elapsedMs, count) &&
    count(v.until)
  )
}

function validAttempt(v: unknown): v is Attempt {
  if (!object(v) || !mode(v.mode)) return false
  return (
    optional(v.id, isAttemptId) &&
    count(v.at) &&
    v.at <= lastReportTime &&
    count(v.score) &&
    count(v.total) &&
    v.score <= v.total &&
    optional(v.ticket, count) &&
    optional(v.ticketVersion, count) &&
    optional(v.topic, isTopicKey) &&
    optional(v.size, count) &&
    optional(v.answered, count) &&
    optional(v.timed, bool) &&
    optional(v.partial, bool) &&
    optional(v.examIds, ids) &&
    optional(v.review, (r) => object(r) && validAnswers(r) && ids(r.ids) && ids(r.wrong) && count(r.elapsed))
  )
}

export function validReading(v: unknown): v is Reading {
  return object(v) && ids(v.done) && optional(v.last, count) && byId(v.positions, Number.isFinite)
}

function validProfile(p: Record<string, unknown>): boolean {
  return (
    language(p.lang) &&
    bool(p.dark) &&
    typeof p.name === 'string' &&
    optional(p.collapsed, bool) &&
    count(p.goal) &&
    p.goal > 0 &&
    count(p.completed) &&
    optional(p.activity, validActivity) &&
    ids(p.saved) &&
    ids(p.mistakeIds) &&
    object(p.daily) &&
    typeof p.daily.date === 'string' &&
    ids(p.daily.ids) &&
    byId(p.latest, bool) &&
    Array.isArray(p.attempts) &&
    p.attempts.every(validAttempt) &&
    optional(p.reading, validReading) &&
    optional(p.savedTickets, ids) &&
    optional(p.imports, (v) => Array.isArray(v) && v.every((id) => typeof id === 'string')) &&
    optional(p.ticketResults, (v) => byId(v, validAttempt)) &&
    optional(
      p.topicDrafts,
      (v) => Array.isArray(v) && v.every((d) => validDraft(d) && d.run.mode === 'topics'),
    ) &&
    optional(
      p.bankDrafts,
      (v) =>
        object(v) &&
        Object.entries(v).every(
          ([lang, d]) => validDraft(d) && d.lang === lang && d.run.mode === 'bank' && d.run.fullBank === true,
        ),
    ) &&
    optional(
      p.mixedDrafts,
      (v) =>
        object(v) &&
        Object.entries(v).every(
          ([key, d]) => validDraft(d) && d.run.mode === 'random' && key === d.lang + '/' + d.run.ids.length,
        ),
    )
  )
}

// Never silently replace an unreadable or newer document with an empty profile.
export function decodeProfile(value: unknown, defaults: Profile): Profile {
  if (
    !object(value) ||
    (value.schemaVersion !== undefined && value.schemaVersion !== 1) ||
    !object(value.latest) ||
    !Array.isArray(value.attempts)
  )
    throw new ProfileError('Unsupported profile')
  const legacy = value.schemaVersion === undefined
  const data = legacy ? { ...defaults, completed: value.attempts.length, ...value } : value
  if (!validProfile(data)) throw new ProfileError('Invalid profile')
  const p = { ...data, schemaVersion: 1 } as Profile
  p.attempts = identifyAttempts(p.attempts)
  if (new Set(p.attempts.map((a) => a.id)).size !== p.attempts.length)
    throw new ProfileError('Duplicate attempt ID')
  if (legacy && value.mistakeIds === undefined)
    p.mistakeIds = Object.keys(p.latest)
      .map(Number)
      .filter((id) => !p.latest[id])

  // Empty collections can represent explicit resets. Only reconstruct missing legacy fields.
  if (legacy && !p.ticketResults) {
    p.ticketResults = {}
    for (const a of p.attempts) if (a.ticket && !a.partial) p.ticketResults[a.ticket] ??= a
  }
  if (p.ticketResults) p.ticketResults = { ...p.ticketResults }
  for (const [id, summary] of Object.entries(p.ticketResults ?? {})) {
    const result = identifyTicket(summary, p.attempts)
    p.ticketResults![Number(id)] = result
    if (result.ticketVersion !== undefined) continue
    const review = result.review ?? p.attempts.find((a) => a.id === result.id)?.review
    if (review) p.ticketResults![Number(id)] = { ...result, ticketVersion: ticketVersion(review.ids) }
  }
  return p
}

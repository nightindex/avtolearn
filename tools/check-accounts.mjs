import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { mergeProfiles, importGuest } from '../src/merge.ts'
import { sample } from '../src/catalog.ts'
import { durationText, translate } from '../src/i18n.ts'
import {
  attemptStats,
  clockText,
  limitHistory,
  emptyProfile,
  evaluatePractice,
  explanationText,
  durationMinutes,
  runMinutes,
  orderedAnswers,
  selectedAnswer,
  passingCount,
  reachedMistakeLimit,
  ticketStatus,
  latestPractice,
  isTimed,
  mixedSizes,
  mixedSessions,
  mistakes,
  record,
  sampleExam,
  savePractice,
} from '../src/model.ts'

const base = emptyProfile()
assert.equal(base.lang, 'uz')
const ticket = { mode: 'tickets', ticket: 1, ids: [1, 2, 3] }
const partial = record(base, ticket, { 1: true, 2: false })
assert.equal(partial.attempts[0].total, 2)
assert.equal(partial.attempts[0].partial, true)
assert.equal(partial.ticketResults?.[1], undefined)
assert.deepEqual(partial.mistakeIds, [2])
assert.deepEqual(partial.daily.ids, [1, 2])
const completed = record(partial, ticket, { 1: true, 2: true, 3: true })
const retry = record(completed, ticket, { 1: false })
assert.equal(retry.ticketResults[1].score, 3)
assert.equal(retry.latest[3], true)
const exam = record(base, { mode: 'exam', ids: ticket.ids }, { 1: true, 2: false })
assert.equal(exam.attempts[0].total, 3)
assert.deepEqual(exam.mistakeIds, [2])
assert.deepEqual(exam.daily.ids, [1, 2])
assert.deepEqual(exam.latest, { 1: true, 2: false })
const examRun = { mode: 'exam', ids: Array.from({ length: 20 }, (_, i) => i + 1) }
const timed = { ...ticket, ids: examRun.ids, options: { timed: true, shuffleAnswers: true, language: 'ru' } }
const strictExam = { ...examRun, options: { ...timed.options, stopOnThirdMistake: true } }
const twoMistakes = { 1: false, 3: true, 4: false }
const threeMistakes = { ...twoMistakes, 9: false }
assert.equal(reachedMistakeLimit(strictExam, twoMistakes), false)
assert.equal(reachedMistakeLimit(strictExam, threeMistakes), true)
assert.equal(reachedMistakeLimit(examRun, threeMistakes), false)
assert.equal(reachedMistakeLimit({ ...examRun, options: { stopOnThirdMistake: false } }, threeMistakes), false)
for (const mode of ['tickets', 'random', 'topics', 'bank', 'mistakes', 'saved']) {
  assert.equal(reachedMistakeLimit({ ...strictExam, mode }, threeMistakes), false)
}
const stopped = record(base, strictExam, threeMistakes, {
  lang: 'uz',
  answers: { 1: 11, 3: 33, 4: 44, 9: 99 },
})
assert.equal(stopped.attempts[0].review.stoppedOnMistakes, true)
assert.equal(stopped.attempts[0].review.answers[9], 99)
assert.equal(stopped.attempts[0].answered, 4)
assert.equal(stopped.attempts[0].score, 1)
assert.equal(stopped.attempts[0].total, 20)
assert.deepEqual(stopped.latest, threeMistakes)
assert.deepEqual(mistakes(stopped), [1, 4, 9])
const failed = record(base, timed, { 1: true })
assert.equal(failed.ticketResults[1].total, 20)
assert.equal(ticketStatus(failed.ticketResults[1].score, failed.ticketResults[1].total), 'failed')
assert.deepEqual(failed.latest, { 1: true })
assert.deepEqual(failed.mistakeIds, [])
assert.equal(passingCount(20), 18)
assert.equal(passingCount(9), 9)
assert.equal(durationMinutes(20), 25)
assert.equal(durationMinutes(50), 63)
assert.equal(ticketStatus(18, 20), 'passed')
assert.equal(ticketStatus(17, 20), 'failed')
const shortTicket = { ...timed, ticket: 66, ids: [12315, 12318, 12321, 12324, 12327] }
assert.equal(runMinutes(shortTicket), 25)
assert.equal(runMinutes({ ...shortTicket, mode: 'topics' }), 7)
assert.equal(passingCount(5), 5)
const shortResult = record(base, shortTicket, { 12315: true, 12318: true, 12321: true, 12324: true, 12327: false })
assert.equal(shortResult.latest[12327], false)
assert.deepEqual(mistakes(shortResult), [12327])
const corrected = evaluatePractice(shortResult, 12327, true)
assert.equal(corrected.latest[12327], true)
assert.deepEqual(mistakes(corrected), [])
assert.equal(corrected.ticketResults[66].score, 4)
assert.equal(corrected.ticketResults[66].total, 5)
for (const immediateFeedback of [true, false]) {
  const run = { ...timed, options: { ...timed.options, immediateFeedback } }
  const answers = Object.fromEntries(run.ids.map((id, index) => [id, index < 18]))
  const result = record(base, run, answers).ticketResults[1]
  assert.equal(result.immediateFeedback, immediateFeedback)
  assert.equal(ticketStatus(result.score, result.total), 'passed')
  const early = record(base, run, { [run.ids[0]]: true })
  assert.equal(early.ticketResults[1].total, 20)
  assert.deepEqual(early.mistakeIds, [])
  assert.equal(early.daily.ids.length, 1)
}
const question = { id: 1, answers: ['A', 'B', 'C', 'D'].map((text, id) => ({ id, text })), explanation: '' }
assert.equal(orderedAnswers(question), question.answers)
const shuffled = orderedAnswers(question, 12345)
assert.deepEqual(shuffled, orderedAnswers(question, 12345))
assert.notDeepEqual(shuffled, question.answers)
assert.deepEqual(shuffled.map((a) => a.id).sort(), [0, 1, 2, 3])
for (const text of ['Ответы 1 и 2 верны', 'Ikkinchi va uchinchi javoblar', 'Иккинчи ва учинчи жавоблар', 'F6']) {
  const linked = { ...question, answers: [...question.answers, { text }] }
  assert.equal(orderedAnswers(linked, 12345), linked.answers)
}
const six = {
  ...question,
  answers: [...question.answers, { text: 'E' }, { text: 'F', correct: true }],
  explanation: 'Javob: 6. F.',
}
assert.equal(orderedAnswers(six, 12345), six.answers)
assert.equal(explanationText(six), 'Javob: F.')
for (const lang of ['ru', 'uz', 'uz-cyrl']) {
  assert.ok(translate(lang)('ticketShuffleHint').includes('F1–F6'))
  assert.ok(translate(lang)('ticketFixedAnswers').includes('F1–F6'))
  const numbered = JSON.parse(readFileSync('public/catalog/' + lang + '.json', 'utf8')).items[7292]
  assert.equal(orderedAnswers(numbered, 12345), numbered.answers)
  assert.ok(explanationText(numbered).endsWith(numbered.answers.find((a) => a.correct).text + '.'))
  assert.ok(!explanationText(numbered).includes(': 2. '))
}
const intersection = JSON.parse(readFileSync('public/catalog/uz-cyrl.json', 'utf8')).items[8032]
for (const [previous, current] of [[190144, 186989], [190145, 186987], [190146, 186988]]) {
  assert.equal(selectedAnswer(intersection, previous)?.id, current)
  assert.equal(selectedAnswer(intersection, previous)?.correct, previous === 190145)
}
assert.equal(selectedAnswer(intersection, undefined), undefined)
const early = record(base, examRun, { 1: true })
assert.equal(early.attempts[0].total, 20)
assert.equal(early.attempts[0].score, 1)
assert.deepEqual(attemptStats(early.attempts[0]), {
  answered: 1,
  size: 20,
  timed: true,
  accuracy: 100,
  score: 5,
})
assert.equal(attemptStats(record(base, examRun, {}).attempts[0]).accuracy, undefined)
assert.equal(attemptStats({ mode: 'exam', total: 20, score: 1 }).answered, undefined)
assert.equal(attemptStats({ mode: 'random', partial: true, total: 1, score: 1 }).size, undefined)
assert.equal(clockText(15000), '4:10:00')
assert.equal(clockText(3599), '59:59')
assert.equal(durationText(125, translate('ru')), '2 ч 5 мин')
assert.equal(durationText(250, translate('uz')), '4 soat 10 daq')
assert.equal(durationText(60, translate('uz-cyrl')), '1 соат')
assert.deepEqual(early.latest, { 1: true })
assert.deepEqual(early.daily.ids, [1])
assert.deepEqual(early.mistakeIds, [])
assert.deepEqual(record(exam, examRun, {}).latest, exam.latest)
const fixed = evaluatePractice(exam, 2, true)
assert.deepEqual(mistakes(fixed), [])
assert.deepEqual(fixed.mistakeIds, [2])
assert.deepEqual(mistakes(evaluatePractice(fixed, 2, false)), [2])
const topic = {
  lang: base.lang,
  savedAt: 1,
  answers: { 1: 2 },
  index: 1,
  run: { mode: 'topics', topicMode: 'all', topic: 'topic_firstAid', ids: [1, 2] },
}
const bank = { ...topic, savedAt: 2, run: { mode: 'bank', fullBank: true, ids: ticket.ids } }
const paused = savePractice(savePractice(base, topic), bank)
const timedTopic = record(paused, { ...topic.run, options: timed.options }, { 1: false })
assert.equal(timedTopic.latest[1], false)
assert.deepEqual(timedTopic.topicDrafts, paused.topicDrafts)
assert.equal(timedTopic.attempts[0].total, topic.run.ids.length)
assert.deepEqual(latestPractice(paused, ticket.ids).run, bank.run)
assert.equal(latestPractice({ ...paused, lang: 'ru' }, ticket.ids), undefined)
assert.deepEqual(latestPractice(paused, [1, 3]).answers, { 1: 2 })
assert.equal(latestPractice(record(paused, bank.run, { 1: true }), ticket.ids), topic)
assert.equal(latestPractice(savePractice(base, { ...bank, index: 0, answers: {} }), ticket.ids), undefined)

const pool = Array.from({ length: 600 }, (_, i) => i + 1)
// Ten recorded mock exams stay excluded regardless of shuffled positions or early failure.
let learner = base
const rotation = pool.slice(0, 220)
const rounds = []
for (let i = 0; i < 12; i++) {
  const ids = sampleExam(rotation, learner.attempts)
  assert.equal(ids.length, 20)
  assert.equal(new Set(ids).size, 20)
  const recent = new Set(rounds.slice(-10).flat())
  assert.ok(ids.every((id) => !recent.has(id)))
  rounds.push(ids)
  const answers = Object.fromEntries(ids.slice(0, 3).map((id) => [id, false]))
  learner = record(learner, { ...strictExam, ids }, answers, { lang: 'uz', answers: {} })
}
assert.deepEqual(new Set(rounds[11]), new Set(rounds[0]))
assert.equal(learner.attempts[10].review, undefined)
assert.deepEqual(learner.attempts[10].examIds, rounds[1])
const oldExam = learner.attempts[10]
const practice = { ...learner.attempts[0], mode: 'tickets' }
const interleaved = limitHistory([...Array(10).fill(practice), learner.attempts[1]])
assert.deepEqual(interleaved[10].examIds, rounds[10])
const newExam = sampleExam([...rounds[10], ...rounds[11]], interleaved)
assert.deepEqual(new Set(newExam), new Set(rounds[11]))
// A small or changed catalog can reuse older questions, never removed IDs or duplicates.
const small = [...rounds[0], ...rounds[1], 999]
const newest = { ...oldExam, examIds: [...rounds[0], 1000] }
const fallback = sampleExam(small, [newest, oldExam])
assert.equal(new Set(fallback).size, 20)
assert.ok(fallback.includes(999))
assert.ok(fallback.every((id) => id === 999 || rounds[1].includes(id)))
assert.deepEqual(new Set(sampleExam([1, 2, 3], [newest])), new Set([1, 2, 3]))
assert.deepEqual(new Set(sampleExam(examRun.ids, [{ mode: 'exam' }])), new Set(examRun.ids))
assert.deepEqual(mixedSizes, [10, 20, 50, 100, 200, 500])
assert.deepEqual(mixedSizes.slice(0, -1).map(durationMinutes), [13, 25, 63, 125, 250])
for (const count of mixedSizes) {
  const ids = sample(pool, count, false)
  assert.equal(new Set(ids).size, count)
  assert.deepEqual(
    ids,
    [...ids].sort((a, b) => a - b),
  )
  assert.equal(isTimed({ mode: 'random', ids, options: timed.options }), count !== 500)
}
const marathon = { ...topic, run: { mode: 'random', ids: pool.slice(0, 500) } }
const quick = { ...marathon, savedAt: 2, run: { mode: 'random', ids: pool.slice(0, 10) } }
const mixed = mergeProfiles(base, savePractice(base, marathon), savePractice(base, quick))
assert.equal(latestPractice(mixed, pool), quick)
assert.equal(mixedSessions(mixed, pool).length, 2)
assert.equal(mixedSessions(mixed, ticket.ids).length, 0)
const gradedMix = record(mixed, { ...quick.run, options: timed.options }, { 1: true })
assert.equal(gradedMix.attempts[0].total, 10)
assert.deepEqual(gradedMix.daily.ids, [1])
assert.deepEqual(gradedMix.mixedDrafts, mixed.mixedDrafts)
const studiedMix = record(gradedMix, quick.run, { 1: false })
assert.equal(studiedMix.attempts[0].total, 1)
assert.equal(studiedMix.attempts[0].size, 10)
assert.equal(studiedMix.latest[1], true)
assert.deepEqual(mixedSessions(studiedMix, pool), [marathon])
const savedResult = record(mixed, marathon.run, { 1: true }, marathon).attempts[0]
assert.deepEqual(attemptStats(savedResult), {
  answered: 1,
  size: 500,
  timed: false,
  accuracy: 100,
  score: 100,
})
assert.deepEqual(savedResult.review.wrong, [])
assert.deepEqual(savedResult.review.answers, marathon.answers)
const withErrors = record(base, quick.run, { 1: false }, quick).attempts[0]
assert.deepEqual(withErrors.review.wrong, [1])
const attempts = Array.from({ length: 110 }, (_, at) => ({ ...savedResult, id: crypto.randomUUID(), at }))
const limited = limitHistory(attempts)
assert.equal(limited.length, 100)
assert.equal(limited.filter((a) => a.review).length, 10)
assert.equal(limited[10].answered, 1)
const combined = mergeProfiles(
  base,
  { ...base, attempts: attempts.slice(0, 8) },
  { ...base, attempts: attempts.slice(8, 16) },
)
assert.equal(combined.attempts.filter((a) => a.review).length, 10)
assert.equal(combined.attempts[0].at, 15)

const a = {
  ...base,
  latest: { 1: true },
  saved: [1],
  completed: 1,
  attempts: [{ id: crypto.randomUUID(), mode: 'bank', at: 1, score: 1, total: 1 }],
}
const b = {
  ...base,
  latest: { 2: false },
  saved: [2],
  completed: 1,
  attempts: [{ id: crypto.randomUUID(), mode: 'tickets', at: 2, score: 0, total: 1 }],
}
const merged = mergeProfiles(base, a, b)
assert.deepEqual(merged.latest, { 1: true, 2: false })
assert.deepEqual(merged.saved, [1, 2])
assert.equal(merged.completed, 2)
assert.equal(mergeProfiles(base, a, merged).completed, 2)
assert.deepEqual(mergeProfiles(a, { ...a, saved: [] }, merged).saved, [2])
const guest = importGuest(base, a, b, 'guest')
assert.equal(importGuest(base, a, guest, 'guest').completed, 2)
assert.deepEqual(guest.latest, merged.latest)
assert.equal(importGuest(base, { ...a, latest: { 2: true } }, b, 'guest').latest[2], false)

const pg = new PGlite()
const alice = '12345678-0000-4000-9000-000000000001'
const bob = '12345678-0000-4000-9000-000000000002'
try {
  await pg.exec(`
 create role authenticated; create role anon;
 create schema auth;
 create table auth.users (id uuid primary key);
 insert into auth.users values ('${alice}'), ('${bob}');
 create function auth.uid() returns uuid language sql stable as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
 grant usage on schema auth to authenticated;
 `)
  await pg.exec(readFileSync('supabase/migrations/202612250001_learner_profiles.sql', 'utf8'))
  // An incomplete legacy profile must not block deployment or be rewritten by the migration.
  await pg.query('insert into learner_profiles(user_id,profile) values ($1,$2)', [
    alice, JSON.stringify({ latest: {}, attempts: [] }),
  ])
  await pg.exec(readFileSync('supabase/migrations/202612290001_profile_validation.sql', 'utf8'))
  assert.deepEqual((await pg.query('select profile from learner_profiles')).rows[0].profile, {
    latest: {}, attempts: [],
  })
  await pg.query('delete from learner_profiles where user_id=$1', [alice])
  const insert = (id) =>
    pg.query('insert into public.learner_profiles (user_id,profile) values ($1,$2)', [
      id,
      JSON.stringify(base),
    ])
  const update = (id, rev) =>
    pg.query(
      'update public.learner_profiles set profile=$1 where user_id=$2 and revision=$3 returning revision',
      [JSON.stringify(a), id, rev],
    )
  await pg.exec('set role anon')
  await assert.rejects(pg.query('select * from public.learner_profiles'), { code: '42501' })
  await assert.rejects(insert(alice), { code: '42501' })
  await assert.rejects(update(alice, 1), { code: '42501' })
  await pg.exec(`set role authenticated; set request.jwt.claim.sub='${alice}'`)
  for (const invalid of [
    { latest: {}, attempts: [] }, { ...base, schemaVersion: 2 }, { ...base, lang: 'invalid' },
    { ...base, goal: 0 }, { ...base, daily: {} }, { ...base, saved: ['3'] },
    { ...base, latest: { 1: 'false' } }, { ...base, mistakeIds: null },
    { ...base, attempts: [1] }, { ...base, bankDrafts: [] }, { ...base, completed: -1 },
    { ...base, attempts: [{}] }, { ...base, imports: [2] },
    { ...base, attempts: [{ at: 123, mode: 'exam', score: 21, total: 20 }] },
    { ...base, name: 'a'.repeat(2097152) },
  ]) {
    await assert.rejects(pg.query('insert into learner_profiles(user_id,profile) values ($1,$2)',
      [alice, JSON.stringify(invalid)]), { code: '23514' })
  }
  await insert(alice)
  await assert.rejects(insert(bob), { code: '42501' })
  assert.equal((await update(alice, 1)).rows[0].revision, 2)
  assert.equal((await update(alice, 1)).rows.length, 0)
  await assert.rejects(pg.query('update public.learner_profiles set revision=1'), { code: '42501' })
  await assert.rejects(pg.query('update public.learner_profiles set updated_at=now()'), { code: '42501' })
  await assert.rejects(pg.query('delete from public.learner_profiles'), { code: '42501' })
  await assert.rejects(pg.query('update public.learner_profiles set user_id=$1', [bob]), { code: '42501' })
  await assert.rejects(pg.query("update public.learner_profiles set profile='{}'"), { code: '23514' })
  await pg.exec(`set request.jwt.claim.sub='${bob}'`)
  assert.equal((await pg.query('select * from public.learner_profiles')).rows.length, 0)
  assert.equal((await update(alice, 2)).rows.length, 0)
  const { schemaVersion, ...unversioned } = base
  await pg.query('insert into learner_profiles(user_id,profile) values ($1,$2)', [bob, JSON.stringify(unversioned)])
  assert.deepEqual((await pg.query('select user_id from public.learner_profiles')).rows, [{ user_id: bob }])
  await pg.exec(`reset role;delete from auth.users where id='${alice}'`)
  assert.equal((await pg.query('select * from public.learner_profiles')).rows.length, 1)
  console.log('Passed profile merge, guest import, migration, RLS, revision and cascade checks')
} finally {
  await pg.close()
}

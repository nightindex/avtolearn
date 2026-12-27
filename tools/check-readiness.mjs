import assert from 'node:assert/strict'
import { examReadiness, reviewQuestions, topicsToReview } from '../src/readiness.ts'
import { emptyProfile, evaluatePractice, record } from '../src/model.ts'
import groups from '../src/topics.json' with { type: 'json' }

const exam = (score) => ({ mode: 'exam', score, total: 20 })
const unrelated = [
  { ...exam(20), mode: 'tickets' },
  { ...exam(20), mode: 'random', timed: true },
  { ...exam(20), partial: true },
  { ...exam(10), total: 10 },
]
assert.equal(examReadiness(unrelated), undefined)
assert.deepEqual(examReadiness([exam(18), exam(17)]), { score: 87.5, passed: 1, count: 2 })
const recent = [18, 18, 18, 18, 18, 18, 18, 18, 10, 10].map(exam)
assert.deepEqual(examReadiness([...unrelated, ...recent, exam(0)]), { score: 82, passed: 8, count: 10 })

const { topic_cross, topic_prohibit, topic_speed, topic_terms } = groups.topic_rules
const run = { mode: 'exam', ids: topic_cross.slice(0, 20) }
const [a, b] = run.ids
const learner = record(emptyProfile(), run, { [a]: true, [b]: false })
assert.deepEqual(examReadiness(learner.attempts), { score: 5, count: 1, passed: 0 })
assert.deepEqual(topicsToReview(learner.latest), [{ topic: 'topic_cross', wrong: [b], correct: 1, total: 2 }])
assert.deepEqual(topicsToReview(learner.latest, [a]), [])
const corrected = evaluatePractice(learner, b, true)
assert.deepEqual(topicsToReview(corrected.latest), [])
assert.deepEqual(examReadiness(corrected.attempts), examReadiness(learner.attempts))

const missed = [...topic_cross, ...topic_prohibit.slice(0, 4), ...topic_speed.slice(0, 2), topic_terms[0]]
const focus = topicsToReview(Object.fromEntries(missed.map((id) => [id, false])))
assert.deepEqual(
  focus.map((item) => item.topic),
  ['topic_cross', 'topic_prohibit', 'topic_speed'],
)
const ids = reviewQuestions(focus)
assert.equal(ids.length, 20)
assert.equal(new Set(ids).size, 20)
assert.ok(ids.every((id) => missed.includes(id) && id !== topic_terms[0]))
assert.ok(focus.every((item) => item.wrong.some((id) => ids.includes(id))))
assert.deepEqual(reviewQuestions([]), [])
console.log('Passed mock exam scoring, corrections and targeted practice checks')

import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'

const assets = new Set()
function read(name) {
  return JSON.parse(readFileSync('public/catalog/' + name + '.json', 'utf8'), (_, value) => {
    if (typeof value === 'string' && value.startsWith('assets/')) assets.add(value)
    return value
  })
}

const { ids, tickets, penalties } = read('index')
const groups = JSON.parse(readFileSync('src/topics.json', 'utf8'))
const sections = Object.values(groups)
assert.deepEqual(sections.map(section => Object.keys(section).length), [2, 25, 9])
const topics = sections.flatMap(section => Object.values(section))
assert.ok(topics.every(group => group.length > 0))
assert.deepEqual(topics.flat().sort(), [...ids].sort(), 'Each question must belong to exactly one topic')
assert.equal(new Set(ids).size, ids.length)
const lessons = read('lessons')
assert.ok(lessons.length && penalties.length)
assert.equal(new Set(lessons.map(l => l.blocks.join('').trim())).size, lessons.length)
for (const collection of [lessons, penalties]) {
  assert.equal(new Set(collection.map(row => row.id)).size, collection.length)
  for (const row of collection) {
    for (const lang of ['ru', 'uz', 'uz-cyrl']) {
      assert.ok(row.title[lang]?.trim() && !/^(test|v)$/i.test(row.title[lang]), 'Invalid title '+row.id)
      if (row.detail) assert.ok(row.detail[lang]?.trim())
    }
  }
}
for (const fine of penalties) {
  assert.match(fine.rate, /^(⅓|\d+(\.\d+)?(-\d+)?)$/)
  assert.match(fine.anchor, /^\d+$/)
}
assert.deepEqual(tickets.map(t => t.id), tickets.map((_, i) => i + 1))
assert.deepEqual(new Set(tickets.flatMap(t => t.ids)), new Set(ids), 'Every question must appear in a ticket')
// The completed source ticket replaced the temporary copy of 12095 from ticket 62.
const ticket65 = tickets.find(ticket => ticket.id === 65)
assert.ok(ticket65.ids.includes(12312) && !ticket65.ids.includes(12095))
assert.ok(groups.topic_rules.topic_cross.includes(12312))
// PrepDrive topic 519 covers the supplementary plates that mark the stopping restriction.
assert.ok(groups.topic_rules.topic_plates.includes(12327))
for (const ticket of tickets) {
  // Ticket 66 has five questions as of 30 December 2026.
  assert.equal(ticket.ids.length, ticket.id === 66 ? 5 : 20, 'Unexpected question count in template ' + ticket.id)
  assert.equal(new Set(ticket.ids).size, ticket.ids.length)
  assert.ok(ticket.ids.every(id => ids.includes(id)))
}
for (const lang of ['ru', 'uz', 'uz-cyrl']) {
  const { items, exceptions = {} } = read(lang)
  assert.deepEqual(exceptions, {}, 'Use a shared question for all tickets and topics')
  assert.ok(items[12327]?.image && items[12327].video && items[12327].explanation.trim())
  for (const id of ids) {
    const question = items[id]
    assert.equal(question?.id, id)
    assert.ok(question?.title && question.answers.length >= 2)
    assert.equal(question.answers.filter(answer => answer.correct).length, 1)
    const answerIds = question.answers.flatMap(a => [a.id, ...(a.legacyIds ?? [])])
    assert.equal(new Set(answerIds).size, answerIds.length, 'Ambiguous answer ID for ' + id)
  }
}
for (const path of assets) assert.ok(statSync('public/' + path).size, path)
console.log(ids.length, 'questions,', tickets.length, 'tickets,', assets.size, 'media files')

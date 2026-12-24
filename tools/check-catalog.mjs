import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'

const assets = new Set()
function read(name) {
  return JSON.parse(readFileSync('public/catalog/' + name + '.json', 'utf8'), (_, value) => {
    if (typeof value === 'string' && value.startsWith('assets/')) assets.add(value)
    return value
  })
}

const { ids, tickets } = read('index')
assert.equal(new Set(ids).size, ids.length)
assert.ok(read('lessons').length)
for (const ticket of tickets) {
  assert.equal(new Set(ticket.ids).size, ticket.ids.length)
  assert.ok(ticket.ids.every(id => ids.includes(id)))
}
for (const lang of ['ru', 'uz', 'uz-cyrl']) {
  const { items, exceptions } = read(lang)
  for (const question of [...ids.map(id => items[id]), ...Object.values(exceptions)]) {
    assert.ok(question?.title && question.answers.length >= 2)
    assert.equal(question.answers.filter(answer => answer.correct).length, 1)
  }
}
for (const path of assets) assert.ok(statSync('public/' + path).size, path)
console.log(ids.length, 'questions,', tickets.length, 'tickets,', assets.size, 'media files')

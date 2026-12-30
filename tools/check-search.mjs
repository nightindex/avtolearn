import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { translate } from '../src/i18n.ts'
import { buildIndex, findMatches, matchRange, normalizeSearch } from '../src/search.ts'

const read = (name) => JSON.parse(readFileSync('public/catalog/' + name + '.json', 'utf8'))
const data = read('index')
const lessons = read('lessons')
for (const lang of ['ru', 'uz', 'uz-cyrl']) {
  const index = buildIndex(data, read(lang), lang, translate(lang), lessons)
  const search = (q) => findMatches(index, normalizeSearch(q))
  assert.equal(search('   ').size, 0)
  assert.equal(search('qzxxxyyy').size, 0)
  assert.equal(search('65').keys().next().value, 'tickets')
  assert.equal(search('№65').get('tickets')[0].ticket.id, 65)
  assert.deepEqual(search('№66').get('tickets')[0].ticket.ids, [12315, 12318, 12321, 12324, 12327])
  assert.equal(search('#65').get('bank')[0].id, data.ids[64])
  assert.equal(search('3.27').get('signs')[0].code, '3.27')
  assert.equal(search('125').get('penalties')[0].code, '125')
  assert.equal(search(lessons[1].title[lang]).get('lessons')[0].id, lessons[1].id)
  const example = { ru: 'ОБГОН', uz: "  quvib  o'tish ", 'uz-cyrl': 'Қувиб ўтиш' }[lang]
  const results = search(example)
  assert.ok(results.get('bank').length > 0)
  const topic = results.get('topics').find((item) => item.key === 'topic_speed')
  const range = matchRange(topic, normalizeSearch(example))
  assert.equal(normalizeSearch(topic.title.slice(...range)), normalizeSearch(example))
}
console.log('Global search passed for Russian, Uzbek Latin and Uzbek Cyrillic')

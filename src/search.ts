import { signLabel, type Bank, type Catalog, type Language, type Lesson, type Ticket } from './catalog.ts'
import { ticketName, type Key, type Text } from './i18n.ts'
import type { TopicOrigin } from './model'
import topics from './topics.json' with { type: 'json' }

export type Destination =
  | { page: 'tickets'; ticket: Ticket }
  | { page: 'topics'; section: TopicOrigin['section']; key: Key }
  | { page: 'signs' | 'lessons' | 'penalties' | 'bank'; id: number }
export type SearchItem = Destination & { title: string; code: string; text: string; image?: string }

export function normalizeSearch(value: string) {
  return value
    .toLowerCase()
    .replace(/[‘’ʻʼ'`]/g, '')
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ')
    .trim()
}

export function buildIndex(
  data: Catalog,
  bank: Bank,
  lang: Language,
  t: Text,
  lessons: Pick<Lesson, 'id' | 'title'>[],
) {
  const items: SearchItem[] = []
  function add(target: Destination, title: string, code = '', image?: string) {
    items.push({ ...target, title, code, image, text: normalizeSearch(title) })
  }
  for (const ticket of data.tickets)
    add({ page: 'tickets', ticket }, ticketName(ticket.id, t), String(ticket.id))
  for (const section of Object.keys(topics) as TopicOrigin['section'][])
    for (const key of Object.keys(topics[section]) as Key[]) add({ page: 'topics', section, key }, t(key))
  for (const sign of data.roadSigns) {
    const { code, title } = signLabel(sign)
    add({ page: 'signs', id: sign.id }, [code, title].filter(Boolean).join(' '), code, sign.image)
  }
  lessons.forEach(({ id, title }, i) => add({ page: 'lessons', id }, title[lang], String(i + 1)))
  for (const fine of data.penalties) add({ page: 'penalties', id: fine.id }, fine.title[lang], fine.article)
  data.ids.forEach((id, i) => add({ page: 'bank', id }, bank.items[id].title, String(i + 1)))
  return items
}

export function findMatches(items: SearchItem[], term: string) {
  const number = term.match(/^[#№]?\s*(\d+(?:\.\d+)*)$/)?.[1]
  const groups = new Map<SearchItem['page'], SearchItem[]>()
  if (!term) return groups
  // Exact identifiers win over title prefixes and other substring matches.
  const exact: SearchItem[] = [],
    prefixes: SearchItem[] = [],
    rest: SearchItem[] = []
  for (const item of items) {
    if (number && item.code === number) exact.push(item)
    else if (number) {
      if (item.page === 'signs' && item.code.startsWith(number + '.')) prefixes.push(item)
    } else if (item.text.startsWith(term)) prefixes.push(item)
    else if (item.text.includes(term)) rest.push(item)
  }
  for (const item of [...exact, ...prefixes, ...rest]) {
    const group = groups.get(item.page)
    if (group) group.push(item)
    else groups.set(item.page, [item])
  }
  // Show short subject and reference lists before the larger question bank.
  const questions = groups.get('bank')
  if (!number && questions) {
    groups.delete('bank')
    groups.set('bank', questions)
  }
  return groups
}

export function matchRange(item: SearchItem, term: string) {
  const start = item.text.indexOf(term)
  if (start < 0 || !term) return
  // Map normalized matches back to the original punctuation, including Uzbek apostrophes.
  const positions = [...item.title.matchAll(/[^‘’ʻʼ'`\s]|\s+(?=\S)/gu)]
  const offset = /^\s/.test(item.title) ? 1 : 0
  return [
    positions[start + offset]?.index ?? 0,
    positions[start + offset + term.length]?.index ?? item.title.length,
  ]
}

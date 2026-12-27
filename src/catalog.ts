export type Language = 'ru' | 'uz' | 'uz-cyrl'
export type Question = {
  id: number
  title: string
  image: string
  video: string
  explanation: string
  answers: { id: number; text: string; correct: boolean }[]
}
export type Ticket = { id: number; ids: number[] }
export type Sign = {
  code: string
  previewImages?: string[]
  id: number
  typeId: number
  title: string
  image: string
  description: string
  audio?: string
  video?: string
}
export type Lesson = {
  id: number
  title: Record<Language, string>
  language: Language
  secondLanguage?: Language
  group: 'rules' | 'signs' | 'driver' | 'aid' | 'moto' | 'law'
  blocks: string[]
}
export type Fine = {
  detail?: Record<Language, string>
  id: number
  title: Record<Language, string>
  article: string
  part: string
  anchor: string
  rate: string
  group: 'car' | 'road' | 'docs' | 'speed' | 'other'
}
export type Catalog = {
  ids: number[]
  tickets: Ticket[]
  signs: { id: number; title: string; image: string }[]
  roadSigns: Sign[]
  penalties: Fine[]
}
export type Bank = { items: Record<number, Question>; exceptions: Record<string, Question> }
// Some source titles contain the remainder of the number after the group prefix.
export function signLabel(sign: Sign) {
  const parts = sign.code === String(sign.typeId) ? sign.title.match(/^(\d+(?:\.\d+)*)\.?\s+(.+)$/) : null
  const code = sign.typeId === 10 ? '' : parts ? sign.code + '.' + parts[1] : sign.code
  const title = (sign.typeId !== 10 && parts ? parts[2] : sign.title).trim()
  return { code, title }
}
export const media = (file: string) => file.replace(/^\/?assets\//, '/assets/')
export async function read<T>(name: string): Promise<T> {
  const res = await fetch('/catalog/' + name + '.json')
  if (!res.ok) throw Error('Catalog unavailable')
  return res.json()
}
export function sample(ids: number[], count: number, shuffle = true) {
  const pool = [...ids]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  const selected = pool.slice(0, count)
  if (shuffle) return selected
  // Keep the random subset, but present it in catalog order.
  const included = new Set(selected)
  return ids.filter((id) => included.has(id))
}

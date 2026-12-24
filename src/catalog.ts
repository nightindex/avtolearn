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
export type Lesson = { id: number; title: string; blocks: string[] }
export type Catalog = {
  ids: number[]
  tickets: Ticket[]
  signs: { id: number; title: string; image: string }[]
  roadSigns: Sign[]
  penalties: { id: number; title: string; description: string; article: string; amount: string }[]
}
export type Bank = { items: Record<number, Question>; exceptions: Record<string, Question> }
export const media = (file: string) => file.replace(/^\/?assets\//, '/assets/')
export async function read<T>(name: string): Promise<T> {
  const res = await fetch('/catalog/' + name + '.json')
  if (!res.ok) throw Error('Catalog unavailable')
  return res.json()
}
export function sample(ids: number[], count: number) {
  const pool = [...ids]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, count)
}

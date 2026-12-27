import { sample } from './catalog.ts'
import { ticketStatus, type Attempt } from './model.ts'
import groups from './topics.json' with { type: 'json' }

const topics = { ...groups.topic_rules, ...groups.topic_safe, ...groups.topic_aid }
const topicKeys = Object.keys(topics) as (keyof typeof topics)[]

// History is stored newest first. A submitted mock keeps its full denominator,
// including unanswered questions, just like the exam results screen.
export function examReadiness(attempts: Attempt[]) {
  const exams = attempts.filter((a) => a.mode === 'exam' && !a.partial && a.total === 20).slice(0, 10)
  if (!exams.length) return
  const correct = exams.reduce((sum, a) => sum + a.score, 0)
  const total = exams.reduce((sum, a) => sum + a.total, 0)
  const passed = exams.filter((a) => ticketStatus(a.score, a.total) === 'passed').length
  return { score: (100 * correct) / total, passed, count: exams.length }
}

export function topicsToReview(answers: Record<number, boolean>, catalog?: number[]) {
  const known = catalog && new Set(catalog)
  return (
    topicKeys
      .map((topic) => {
        const answered = topics[topic].filter(
          (id) => (!known || known.has(id)) && typeof answers[id] === 'boolean',
        )
        const wrong = answered.filter((id) => !answers[id])
        const correct = answered.length - wrong.length
        return { topic, wrong, correct, total: answered.length }
      })
      .filter((item) => item.wrong.length)
      // Prioritize repeated mistakes over a single miss on a new topic.
      .sort((a, b) => b.wrong.length - a.wrong.length || a.total - b.total)
      .slice(0, 3)
  )
}

// Take turns across topics so a large category cannot crowd out smaller ones.
export function reviewQuestions(focus: ReturnType<typeof topicsToReview>) {
  const pools = focus.map(({ wrong }) => sample(wrong, Math.min(20, wrong.length)))
  const ids = new Set<number>()
  while (pools.some((pool) => pool.length)) {
    for (const pool of pools) {
      const id = pool.pop()
      if (id !== undefined) ids.add(id)
      if (ids.size === 20) return [...ids]
    }
  }
  return [...ids]
}

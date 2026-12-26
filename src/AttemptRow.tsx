import { ChevronRight } from 'lucide-react'
import type { Language } from './catalog'
import { quantity, ticketName, type Text } from './i18n'
import { attemptStats, type Attempt, type Run } from './model'

type Props = {
  attempt: Attempt
  t: Text
  lang: Language
  catalog: number[]
  open: (run: Run) => void
  compact?: boolean
}

export function AttemptRow({ attempt: a, t, lang, catalog, open, compact }: Props) {
  const { answered, size, accuracy, score, timed } = attemptStats(a)
  const title =
    compact && size ? quantity(size, t) : a.ticket ? ticketName(a.ticket, t) : t(a.topic ?? a.mode)
  const locale = lang === 'ru' ? 'ru-RU' : lang === 'uz' ? 'uz-Latn-UZ' : 'uz-Cyrl-UZ'
  const date = new Date(a.at).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })
  const replay = a.review
  const content = (
    <>
      <span className="attemptTitle">
        <strong>{title}</strong>
        <small>
          {timed !== undefined && a.mode !== 'exam' && (
            <>{t(timed && !a.immediateFeedback ? 'timedMode' : 'studyMode')} · </>
          )}
          {date}
          {a.partial && ' · ' + t('partialPractice')}
        </small>
      </span>
      <span className="attemptMetrics">
        {answered !== undefined && (
          <span>
            {t('answered')}
            <b>
              {answered}
              {size ? ' / ' + size : ''}
            </b>
          </span>
        )}
        {answered !== undefined && (
          <span>
            {t('accuracy')}
            <b>{accuracy === undefined ? '—' : accuracy + '%'}</b>
          </span>
        )}
        {(timed || answered === undefined) && (
          <span>
            {t('examScore')}
            <b>{score === undefined ? '—' : score + '%'}</b>
          </span>
        )}
        {(!timed || answered === undefined) && (
          <span>
            {t('right')}
            <b>
              {a.score}
              {answered === undefined && ' / ' + a.total}
            </b>
          </span>
        )}
      </span>
    </>
  )
  if (!replay?.ids.length || !replay.ids.every((id) => catalog.includes(id)))
    return <div className="resultLine">{content}</div>
  return (
    <button
      className="resultLine"
      title={t('review')}
      onClick={() =>
        open({
          replay,
          ids: replay.ids,
          mode: a.mode,
          ticket: a.ticket,
          topic: a.topic,
          options: { language: replay.lang, timed: !!timed, shuffleAnswers: replay.seed !== undefined },
        })
      }
    >
      {content}
      <ChevronRight aria-hidden="true" />
    </button>
  )
}

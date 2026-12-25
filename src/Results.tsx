import { useState } from 'react'
import { ArrowRight, ChevronRight, ChartNoAxesCombined, Crosshair, ListChecks, History } from 'lucide-react'
import groups from './topics.json'
import type { Draft, Page, Profile, Run } from './model'
import type { Text } from './i18n'
import './studyPages.css'

export function Results({
  p,
  t,
  ids,
  start,
  go,
  run,
}: {
  go: (page: Page) => void
  run: (run: Run, resume?: Draft) => void
  p: Profile
  t: Text
  ids: number[]
  start: () => void
}) {
  const [mode, setMode] = useState('')
  const [limit, setLimit] = useState(10)
  const latest = ids.filter((id) => typeof p.latest[id] === 'boolean')
  const right = latest.filter((id) => p.latest[id]).length
  const modes = [...new Set(p.attempts.map((a) => a.mode))]
  const history = p.attempts.filter((a) => !mode || mode === a.mode)
  const saved = p.bankDrafts?.[p.lang]
  const resume =
    saved?.run.ids.length === ids.length && saved.run.ids.every((id, i) => ids[i] === id) ? saved : undefined
  const topics = { ...groups.topic_rules, ...groups.topic_aid, ...groups.topic_safe }
  const focus = (Object.keys(topics) as (keyof typeof topics)[])
    .map((topic) => ({ topic, wrong: topics[topic].filter((id) => p.latest[id] === false) }))
    .filter((item) => item.wrong.length)
    .sort((a, b) => b.wrong.length - a.wrong.length)
    .slice(0, 3)
  const date = new Intl.DateTimeFormat(
    p.lang === 'ru' ? 'ru-RU' : p.lang === 'uz' ? 'uz-Latn-UZ' : 'uz-Cyrl-UZ',
    {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    },
  )
  return (
    <section className="resultsBook">
      <div className="progressHero">
        <div>
          <h1>{t('refTrack')}</h1>
          <p>{t('refLatest')}</p>
        </div>
        <button
          className="primary"
          onClick={() => (resume ? run({ ...resume.run, listOrigin: undefined }, resume) : go('topics'))}
        >
          {t(resume ? 'bankResume' : 'refPractice')}
          <ArrowRight />
        </button>
      </div>
      <div className="panel report">
        <div className="reportValues">
          <div>
            <span>
              <ListChecks />
              {t('answered')}
            </span>
            <strong>
              {latest.length} <small>/ {ids.length}</small>
            </strong>
          </div>
          <div>
            <span>
              <Crosshair />
              {t('accuracy')}
            </span>
            <strong>{latest.length ? Math.round((100 * right) / latest.length) + '%' : '—'}</strong>
          </div>
          <div>
            <span>
              <History />
              {t('attempts')}
            </span>
            <strong>{p.completed}</strong>
          </div>
        </div>
        <div className="reportRail" aria-hidden="true">
          <i style={{ flex: right }} />
          <i style={{ flex: latest.length - right }} />
          <i style={{ flex: ids.length - latest.length }} />
        </div>
        <div className="reportKey">
          <span>
            {t('right')} <b>{right}</b>
          </span>
          <span>
            {t('wrong')} <b>{latest.length - right}</b>
          </span>
          <span>
            {t('untouched')} <b>{ids.length - latest.length}</b>
          </span>
        </div>
      </div>
      {focus.length > 0 && (
        <section className="focusReview">
          <h2>{t('refFocus')}</h2>
          <div className="panel bookRows">
            {focus.map(({ topic, wrong }) => (
              <button key={topic} onClick={() => run({ mode: 'mistakes', topic, ids: wrong })}>
                <strong>{t(topic)}</strong>
                <span>
                  {t('wrong')} · {wrong.length}
                </span>
                <ChevronRight />
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="bookHead">
        <h2>
          {t('history')} {p.attempts.length > 0 && <small>{history.length}</small>}
        </h2>
        {modes.length > 1 && (
          <select
            aria-label={t('allModes')}
            value={mode}
            onChange={(e) => {
              setMode(e.target.value)
              setLimit(10)
            }}
          >
            <option value="">{t('allModes')}</option>
            {modes.map((m) => (
              <option key={m} value={m}>
                {t(m)}
              </option>
            ))}
          </select>
        )}
      </div>
      {p.completed > p.attempts.length && <p className="muted">{t('historyLimit')}</p>}
      <div className="panel bookRows">
        {!history.length && (
          <div className="bookEmpty">
            <ChartNoAxesCombined />
            <p>{t('noHistory')}</p>
            <button className="primary" onClick={start}>
              {t('refQuiz')}
              <ArrowRight />
            </button>
          </div>
        )}
        {history.slice(0, limit).map((a) => {
          const percent = Math.round((100 * a.score) / a.total)
          return (
            <div className="resultLine" key={a.at}>
              <div>
                <strong>{a.ticket ? t('ticket') + ' №' + a.ticket : t(a.topic ?? a.mode)}</strong>
                <time>{date.format(a.at)}</time>
              </div>
              <span>
                {a.score} / {a.total}
              </span>
              <progress value={a.score} max={a.total} aria-label={t('right')} />
              <b>{percent}%</b>
            </div>
          )
        })}
      </div>
      {history.length > limit && (
        <button className="studyMore" onClick={() => setLimit(limit + 10)}>
          {t('more')}
        </button>
      )}
    </section>
  )
}

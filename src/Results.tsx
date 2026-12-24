import { useState } from 'react'
import { ArrowRight, ChartNoAxesCombined, Crosshair, ListChecks, History } from 'lucide-react'
import type { Profile } from './model'
import type { Text } from './i18n'
import './studyPages.css'

export function Results({ p, t, ids, start }: { p: Profile; t: Text; ids: number[]; start: () => void }) {
  const [mode, setMode] = useState('')
  const [limit, setLimit] = useState(10)
  const latest = ids.filter((id) => typeof p.latest[id] === 'boolean')
  const right = latest.filter((id) => p.latest[id]).length
  const modes = [...new Set(p.attempts.map((a) => a.mode))]
  const history = p.attempts.filter((a) => !mode || mode === a.mode)
  const date = new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
  return (
    <section className="resultsBook">
      <div className="panel report">
        <div className="reportValues">
          <div>
            <span>
              <ListChecks />
              {t('done')}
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
            {t('skipped')} <b>{ids.length - latest.length}</b>
          </span>
        </div>
      </div>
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
              {t('start')}
              <ArrowRight />
            </button>
          </div>
        )}
        {history.slice(0, limit).map((a) => {
          const percent = Math.round((100 * a.score) / a.total)
          return (
            <div className="resultLine" key={a.at}>
              <div>
                <strong>{a.ticket ? t('ticket') + ' №' + a.ticket : t(a.mode)}</strong>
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

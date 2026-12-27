import { useState } from 'react'
import {
  Megaphone,
  X,
  ArrowRight,
  ChevronRight,
  Clock3,
  Layers,
  Files,
  Shuffle,
  Bookmark,
  CircleAlert,
  ListChecks,
  Target,
  ChartNoAxesColumn,
  Crosshair,
  Check,
  Pencil,
  Flag,
  Gauge,
} from 'lucide-react'
import { SignGroups } from './Library'
import { usePageScrollbar } from './scrollbar'
import {
  day,
  latestPractice,
  mistakes,
  passPercent,
  type Draft,
  type Profile,
  type Page,
  type Run,
} from './model'
import { examReadiness, reviewQuestions, topicsToReview } from './readiness'
import { quantity, type Text } from './i18n'
import type { Catalog, Ticket } from './catalog'

type Props = {
  owner?: string
  openTicket: (ticket: Ticket) => void
  practiceMistakes: (ids: number[], topic?: Run['topic']) => void
  t: Text
  data: Catalog
  p: Profile
  go: (page: Page, group?: number) => void
  editGoal: () => void
  exam: () => void
  resume: (draft: Draft) => void
}
export function Home({ t, data, p, go, exam, editGoal, resume, owner, openTicket, practiceMistakes }: Props) {
  usePageScrollbar()
  const updateKey = 'avtolearn.dismissed.ticket65.1240.' + (owner ?? 'guest')
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(updateKey) === '1'
    } catch {
      return false
    }
  })
  const updatedTicket = data.tickets.find((ticket) => ticket.id === 65 && ticket.ids.includes(12309))
  function dismiss() {
    setDismissed(true)
    try {
      localStorage.setItem(updateKey, '1')
    } catch {
      /* Only dismiss for this visit if storage is disabled. */
    }
  }
  const paused = latestPractice(p, data.ids)
  const answered = paused ? Object.keys(paused.answers).length : 0
  const percent = paused ? Math.min(99, Math.round((100 * answered) / paused.run.ids.length)) : 0
  const today = p.daily.date === day() ? p.daily.ids.length : 0
  const dates = Array.from({ length: 7 }, (_, i) => {
    const date = new Date()
    date.setDate(date.getDate() - 6 + i)
    return date
  })
  const active = new Set(p.attempts.map((a) => new Date(a.at).toDateString()))
  const labels = {
    ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
    uz: ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'],
    'uz-cyrl': ['Як', 'Ду', 'Се', 'Чо', 'Па', 'Жу', 'Ша'],
  }
  const modes = [
    {
      id: 'tickets',
      icon: Files,
      color: 'blue',
      hint: quantity(data.tickets.length, t, true),
      click: () => go('tickets'),
    },
    {
      id: 'topics',
      icon: Layers,
      color: 'blue',
      hint: quantity(data.ids.length, t),
      click: () => go('topics'),
    },
    {
      id: 'mixed-tests',
      icon: Shuffle,
      color: 'violet',
      hint: '10–500 ' + t('countQ'),
      click: () => go('mixed-tests'),
    },
    {
      id: 'mistakes',
      icon: CircleAlert,
      color: 'orange',
      hint: quantity(mistakes(p).length, t),
      click: () => go('mistakes'),
    },
    {
      id: 'saved',
      icon: Bookmark,
      color: 'gold',
      hint: quantity(p.saved.length, t),
      click: () => go('saved'),
    },
  ] as const
  return (
    <div className="logbook">
      <section className="hero">
        <div className="heroCopy">
          <h1>{t('exam')}</h1>
          <div className="row details">
            <ListChecks />
            {quantity(20, t)}
            <i />
            <Clock3 />
            25 {t('minutes')}
          </div>
          <button className="primary" onClick={exam}>
            {t('start')}
            <ArrowRight size={19} />
          </button>
        </div>
      </section>
      <button className="goal" onClick={editGoal}>
        <span className="between">
          <strong>
            <Flag />
            {t('target')}
          </strong>
          <Pencil />
        </span>
        <span className="goalValue">
          <b>{today}</b> / {quantity(p.goal, t)}
        </span>
        <progress max={p.goal} value={Math.min(today, p.goal)} aria-label={t('target')} />
      </button>
      <section className="practice">
        {paused && (
          <div className="resumePractice">
            <div>
              <h2>{t('continueStudy')}</h2>
              <strong>{t(paused.run.topic ?? paused.run.mode)}</strong>
              <div className="between">
                <span>
                  {t('currentQuestion')} {paused.index + 1} / {paused.run.ids.length}
                </span>
                <b>{answered && !percent ? '<1' : percent}%</b>
              </div>
              <progress value={answered} max={paused.run.ids.length} aria-label={t('answered')} />
            </div>
            <button className="primary" onClick={() => resume(paused)}>
              {t('resume')} <ArrowRight />
            </button>
          </div>
        )}
        <Readiness t={t} p={p} data={data} practiceMistakes={practiceMistakes} />
        {updatedTicket && !dismissed && (
          <div className="ticketUpdate">
            <Megaphone />
            <button onClick={() => openTicket(updatedTicket)}>
              {t('newTicketQuestions')}
              <span>
                {t('viewTicket')} <ArrowRight />
              </span>
            </button>
            <button className="icon" aria-label={t('close')} onClick={dismiss}>
              <X />
            </button>
          </div>
        )}
        <h2>{t('practice')}</h2>
        <div className="modes">
          {modes.map((m) => (
            <button className="mode" onClick={m.click} key={m.id}>
              <span className={'tile ' + m.color}>
                <m.icon />
              </span>
              <span>
                <strong>{t(m.id)}</strong>
                <small>{m.hint}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
      </section>
      <section className="summary">
        <h2>{t('progress')}</h2>
        <div className="week">
          <strong>{t('week')}</strong>
          <ol>
            {dates.map((date) => {
              const done = active.has(date.toDateString())
              return (
                <li
                  key={date.toDateString()}
                  aria-current={date.toDateString() === day() ? 'date' : undefined}
                >
                  {labels[p.lang][date.getDay()]}
                  <span
                    className={done ? 'studied' : ''}
                    title={date.toLocaleDateString(p.lang === 'ru' ? 'ru' : 'uz')}
                  >
                    {done ? (
                      <Check role="img" aria-label={date.getDate() + ' ' + t('practiced')} />
                    ) : (
                      date.getDate()
                    )}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>
        <Stats t={t} data={data} p={p} open={() => go('progress')} />
      </section>
      <section className="signShelf">
        <div className="between heading">
          <h2>{t('signs')}</h2>
          <button className="text" onClick={() => go('signs')}>
            {t('all')}
            <ChevronRight />
          </button>
        </div>
        <SignGroups data={data} t={t} select={(id) => go('signs', id)} compact />
      </section>
    </div>
  )
}
function Readiness({ t, p, data, practiceMistakes }: Pick<Props, 't' | 'p' | 'data' | 'practiceMistakes'>) {
  const exam = examReadiness(p.attempts)
  const focus = topicsToReview(p.latest, data.ids)
  const count = Math.min(
    20,
    focus.reduce((sum, item) => sum + item.wrong.length, 0),
  )
  return (
    <section className="readiness" aria-labelledby="readinessTitle">
      <div className="readinessSummary">
        {exam ? (
          <div className="readinessScore" data-passed={exam.score >= passPercent}>
            <svg viewBox="0 0 80 80" aria-hidden="true">
              <circle cx="40" cy="40" r="36" stroke="var(--track)" />
              <circle
                cx="40"
                cy="40"
                r="36"
                pathLength="100"
                stroke="currentColor"
                strokeDasharray={exam.score + ' 100'}
              />
            </svg>
            <b>{exam.score.toLocaleString(p.lang, { maximumFractionDigits: 1 })}%</b>
          </div>
        ) : (
          <Gauge aria-hidden="true" />
        )}
        <div>
          <h2 id="readinessTitle">{t('readiness')}</h2>
          <p>{t(exam ? 'mockAverage' : 'readinessStart')}</p>
          {exam && (
            <strong>
              {t('recentPassed')
                .replace('{passed}', String(exam.passed))
                .replace('{count}', String(exam.count))}
            </strong>
          )}
        </div>
      </div>
      {focus.length > 0 && (
        <div className="recommendedTopics">
          <div className="between">
            <h3>{t('refFocus')}</h3>
            <small>{t('right')}</small>
          </div>
          {focus.map((item) => (
            <button key={item.topic} onClick={() => practiceMistakes(reviewQuestions([item]), item.topic)}>
              <span>{t(item.topic)}</span>
              <small>
                {item.correct}/{item.total}
              </small>
              <b>{Math.round((100 * item.correct) / item.total)}%</b>
              <ChevronRight />
            </button>
          ))}
          <button className="soft" onClick={() => practiceMistakes(reviewQuestions(focus))}>
            {t('topicWrong')} · {quantity(count, t)}
            <ArrowRight />
          </button>
        </div>
      )}
    </section>
  )
}
type StatsProps = Pick<Props, 't' | 'data' | 'p'> & { open: () => void }
function Stats({ p, t, data, open }: StatsProps) {
  const last = Object.values(p.latest)
  const percent = last.length ? Math.round((last.filter(Boolean).length * 100) / last.length) : 0
  const content = (
    <>
      <div className="counts">
        <div>
          <small>
            <Crosshair />
            {t('accuracy')}
          </small>
          <b>{last.length ? percent + '%' : '—'}</b>
        </div>
        <div>
          <small>
            <Target />
            {t('done')}
          </small>
          <b>
            {last.length}
            <span> / {data.ids.length}</span>
          </b>
        </div>
        <div>
          <small>
            <ChartNoAxesColumn />
            {t('attempts')}
          </small>
          <b>{p.completed}</b>
        </div>
      </div>
    </>
  )
  return (
    <button className="stats" onClick={open}>
      {content}
      <span className="text">
        {t('history')}
        <ChevronRight />
      </span>
    </button>
  )
}

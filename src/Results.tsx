import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  ChartNoAxesCombined,
  Crosshair,
  ListChecks,
  History,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock3,
  Check,
  X,
} from 'lucide-react'
import groups from './topics.json'
import { resumeBank } from './catalogProgress'
import {
  clockText,
  isTimed,
  passingCount,
  reachedMistakeLimit,
  ticketStatus,
  type Draft,
  type Page,
  type Profile,
  type Run,
} from './model'
import type { Text } from './i18n'
import { AttemptRow } from './AttemptRow'
import { ActivityReport } from './ActivityReport'
import { autoHideScrollbar, usePageScrollbar } from './scrollbar'
import './studyPages.css'

const topics = { ...groups.topic_rules, ...groups.topic_safe, ...groups.topic_aid }
function topicsToReview(missed: Set<number>) {
  return (Object.keys(topics) as (keyof typeof topics)[])
    .map((topic) => ({ topic, wrong: topics[topic].filter((id) => missed.has(id)) }))
    .filter((item) => item.wrong.length)
    .sort((a, b) => b.wrong.length - a.wrong.length)
    .slice(0, 3)
}

export function QuizResult({
  returnLabel,
  lang,
  t,
  title,
  run,
  results,
  elapsed,
  review,
  retry,
  exit,
}: {
  returnLabel: string
  lang: Profile['lang']
  t: Text
  title: string
  run: Run
  results: Record<number, boolean>
  elapsed: number
  review: (ids?: number[], at?: number) => void
  retry: () => void
  exit: () => void
}) {
  usePageScrollbar()
  const exam = isTimed(run)
  const answered = Object.keys(results).length
  const unanswered = run.ids.filter((id) => results[id] === undefined)
  const skipped = unanswered.length
  const correct = Object.values(results).filter(Boolean).length
  const total = exam ? run.ids.length : answered
  const graded = exam || (!!run.ticket && !skipped)
  const verdict = ticketStatus(correct, total)
  const stoppedOnMistakes = run.replay ? run.replay.stoppedOnMistakes : reachedMistakeLimit(run, results)
  const missed = run.ids.filter((id) => results[id] === false)
  const partial = !exam && skipped > 0
  const primaryReview = missed.length ? missed : skipped ? unanswered : undefined
  const focus = topicsToReview(new Set(missed))
  const heading =
    run.mode === 'exam'
      ? t(verdict === 'passed' ? 'examPassed' : 'examFailed')
      : graded
        ? t(verdict)
        : t(run.ticket ? 'incompleteTicket' : partial ? 'partialResult' : 'result')
  return (
    <section lang={lang} className="panel result" aria-labelledby="resultTitle">
      {run.mode !== 'exam' && <p>{title}</p>}
      <h1 id="resultTitle" tabIndex={-1} autoFocus>
        {graded && verdict === 'failed' ? (
          <CircleX className="negative" />
        ) : (
          graded && <CircleCheck className="positive" />
        )}
        {heading}
      </h1>
      {partial ? (
        <div className="partialScore">
          <div className="resultScore">
            <small>{t('answered')}</small> {answered} / {run.ids.length}
          </div>
          <p>
            {t('answerAccuracy')} <b>{answered ? Math.round((correct * 100) / answered) + '%' : '—'}</b>
          </p>
        </div>
      ) : (
        <div className="resultScore">
          {correct} / {total} <span>· {Math.round((correct * 100) / total)}%</span>
        </div>
      )}
      {graded && (
        <p>
          {stoppedOnMistakes && <>{t('stoppedOnMistakes')} </>}
          {t('passRequirement')
            .replace('{min}', String(passingCount(total)))
            .replace('{total}', String(total))}
        </p>
      )}
      <div className="resultCounts">
        <span>
          <CircleCheck className="positive" />
          {t('right')} <b>{correct}</b>
        </span>
        <span>
          <CircleX className="negative" />
          {t('wrong')} <b>{answered - correct}</b>
        </span>
        <span>
          <CircleDashed />
          {t('skipped')} <b>{skipped}</b>
        </span>
        <span>
          <Clock3 />
          {t('elapsed')} <b>{clockText(elapsed)}</b>
        </span>
      </div>
      {skipped > 0 && <p>{t(exam ? 'examScoring' : 'practiceScoring')}</p>}
      <section className="resultMap" aria-labelledby="mapTitle">
        <div className="between">
          <h2 id="mapTitle">{t('questionMap')}</h2>
          <span>{t('openAnswer')}</span>
        </div>
        <div className="mapNumbers" ref={autoHideScrollbar}>
          {run.ids.map((id, i) => {
            const status = results[id] === undefined ? 'skipped' : results[id] ? 'right' : 'wrong'
            const label = [t('currentQuestion'), i + 1, t(status)].join(' ')
            return (
              <button
                key={id}
                data-status={status}
                aria-label={label}
                title={label}
                onClick={() => review(undefined, i)}
              >
                {i + 1}
                {status === 'right' ? <Check /> : status === 'wrong' ? <X /> : null}
              </button>
            )
          })}
        </div>
      </section>
      {focus.length > 0 && (
        <div className="resultTopics">
          <h2>{t('refFocus')}</h2>
          {focus.map(({ topic, wrong }) => (
            <button key={topic} onClick={() => review(wrong)}>
              {t(topic)} <b>{wrong.length}</b>
              <ChevronRight />
            </button>
          ))}
        </div>
      )}
      <div className="actions">
        <button className="primary" onClick={() => review(primaryReview)}>
          {t(missed.length ? 'reviewErrors' : skipped ? 'reviewSkipped' : 'review')} <ArrowRight />
        </button>
        {missed.length > 0 && skipped > 0 && (
          <button className="soft" onClick={() => review(unanswered)}>
            {t('reviewSkipped')}
          </button>
        )}
        {!run.replay && (
          <button className="soft" onClick={retry}>
            {t(run.mode === 'exam' ? 'retryExam' : 'retry')}
          </button>
        )}
      </div>
      <div className="resultLinks">
        {primaryReview && primaryReview.length < run.ids.length && (
          <button className="text" onClick={() => review()}>
            {t('review')}
          </button>
        )}
        <button className="text" onClick={exit}>
          <ArrowLeft size={18} aria-hidden="true" />
          {returnLabel}
        </button>
      </div>
    </section>
  )
}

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
  const resume = resumeBank(p.bankDrafts?.[p.lang], ids)
  const focus = topicsToReview(new Set(latest.filter((id) => !p.latest[id])))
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
        <ActivityReport p={p} t={t} />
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
      {history.some((a) => a.review) && <p className="muted">{t('historyDetails')}</p>}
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
        {history.slice(0, limit).map((a) => (
          <AttemptRow key={a.id} attempt={a} t={t} lang={p.lang} catalog={ids} open={run} />
        ))}
      </div>
      {history.length > limit && (
        <button className="studyMore" onClick={() => setLimit(limit + 10)}>
          {t('more')}
        </button>
      )}
    </section>
  )
}

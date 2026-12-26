import { useRef, useState } from 'react'
import { ArrowRight, Bookmark, Clock3, ListChecks, PauseCircle, Play, TimerOff } from 'lucide-react'
import { AttemptRow } from './AttemptRow'
import { sample } from './catalog'
import { durationText, languages, quantity, type Text } from './i18n'
import {
  durationMinutes,
  mixedSessions,
  mixedSizes,
  passingCount,
  type Draft,
  type Page,
  type Profile,
  type Run,
} from './model'
import { readOptions, rememberOptions, TestFields } from './TestSetup'
import './mixedTests.css'

type Props = {
  preferenceKey: string
  p: Profile
  t: Text
  catalog: number[]
  go: (page: Page) => void
  start: (run: Run, resume?: Draft) => void
}

export function MixedTests({ preferenceKey, p, t, catalog, go, start }: Props) {
  const [saved] = useState(() => readOptions(preferenceKey, p.lang))
  const [count, setCount] = useState(saved.count)
  const [options, setOptions] = useState(saved.options)
  const confirm = useRef<HTMLDialogElement>(null)
  const studyOnly = count === 500
  const timed = !studyOnly && options.timed
  const sessions = mixedSessions(p, catalog)
  const replacing = !timed && sessions.some((d) => d.run.ids.length === count)
  const recent = p.attempts.filter((a) => a.mode === 'random').slice(0, 3)

  function launch() {
    rememberOptions(preferenceKey, options, count)
    start({
      mode: 'random',
      ids: sample(catalog, count, options.shuffleQuestions),
      options: { ...options, timed },
    })
  }

  return (
    <div className="mixedTests">
      <section className="mixPreview" aria-live="polite" aria-atomic="true">
        <h1>
          <b className="ts-title" key={count}>
            {count}
          </b>{' '}
          {t('countQ')}
        </h1>
        <p>{t('mixedIntro')}</p>
        <strong>
          {timed ? (
            <>
              <Clock3 />
              {durationText(durationMinutes(count), t)}
            </>
          ) : (
            <>
              <TimerOff />
              {t('noTimer')}
            </>
          )}
        </strong>
      </section>

      {sessions.length > 0 && (
        <section className="mixSessions panel">
          <h2>{t('continueStudy')}</h2>
          {sessions.map((d, index) => (
            <button key={d.run.ids.length} onClick={() => start(d.run, d)}>
              <span>
                <strong>
                  {quantity(d.run.ids.length, t)} · {languages[d.examLang ?? d.lang]}
                </strong>
                {t('answered')} {Object.keys(d.answers).length} / {d.run.ids.length}
                <progress
                  aria-label={t('answered')}
                  value={Object.keys(d.answers).length}
                  max={d.run.ids.length}
                />
              </span>
              <b className={index === 0 ? 'primary' : undefined}>
                {t('resume')} <ArrowRight />
              </b>
            </button>
          ))}
        </section>
      )}

      <section className="testSetup panel mixConfig" aria-label={t('quizOptions')}>
        <fieldset>
          <legend>{t('choose')}</legend>
          <div className="mixSizes">
            {mixedSizes.map((n) => (
              <button
                key={n}
                aria-pressed={count === n}
                onClick={() => setCount(n)}
                disabled={n > catalog.length}
              >
                {n}
              </button>
            ))}
          </div>
        </fieldset>
        <TestFields t={t} value={options} change={setOptions} mixed studyOnly={studyOnly} />
        {timed && (
          <div className="testRules" aria-live="polite">
            <strong>{durationText(durationMinutes(count), t)} · </strong>
            {t('passRequirement')
              .replace('{min}', String(passingCount(count)))
              .replace('{total}', String(count))}{' '}
            {t('examScoring')}
          </div>
        )}
        <button
          className={(replacing ? 'soft' : 'primary') + ' ts-button mixedStart'}
          onClick={() => (replacing ? confirm.current?.showModal() : launch())}
        >
          <Play /> {t(replacing ? 'newMix' : 'beginTest')}
        </button>
      </section>

      <section className="mixNotes">
        {recent.length ? (
          <>
            <div className="between">
              <h2>{t('recent')}</h2>
              <button className="text" onClick={() => go('progress')}>
                {t('progress')} <ArrowRight />
              </button>
            </div>
            <div className="mixHistory">
              {recent.map((a) => (
                <AttemptRow
                  compact
                  key={a.at}
                  attempt={a}
                  t={t}
                  lang={p.lang}
                  catalog={catalog}
                  open={start}
                />
              ))}
            </div>
          </>
        ) : (
          <>
            <h2>{t('mixedGuide')}</h2>
            <p>
              <PauseCircle />
              {t('mixedPause')}
            </p>
            <p>
              <Bookmark />
              {t('mixedSave')}
            </p>
            <p>
              <ListChecks />
              {t('mixedReview')}
            </p>
            <button className="text" onClick={() => go('saved')}>
              {t('saved')} <ArrowRight />
            </button>
          </>
        )}
      </section>

      <dialog ref={confirm} aria-labelledby="replacePractice">
        <div className="dialog">
          <h2 id="replacePractice">{t('replacePractice').replace('{total}', String(count))}</h2>
          <div className="actions">
            <button className="soft" autoFocus onClick={() => confirm.current?.close()}>
              {t('cancel')}
            </button>
            <button className="primary" onClick={launch}>
              {t('newMix')}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  )
}

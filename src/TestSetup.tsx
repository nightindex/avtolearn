import { useEffect, useRef, useState } from 'react'
import { Check, Clock3, Eye, Flag, ListChecks, Play, Shuffle, X } from 'lucide-react'
import type { Language } from './catalog'
import { languages, quantity, type Text } from './i18n'
import { durationMinutes, passingCount, type Run, type TestOptions } from './model'
import './testSetup.css'

const sizes = [10, 20, 50]

export function readOptions(key: string, lang: Language) {
  let saved
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    // Storage is optional for guests.
  }
  const options: TestOptions = {
    language: Object.hasOwn(languages, saved?.language) ? saved.language : lang,
    timed: saved?.timed === true,
    shuffleAnswers: saved?.shuffleAnswers !== false,
  }
  return { options, count: sizes.includes(saved?.count) ? Number(saved.count) : 20 }
}

export function rememberOptions(key: string, options: TestOptions, count?: number) {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ ...options, count: count ?? readOptions(key, options.language).count }),
    )
  } catch {
    // A blocked storage write must never prevent starting a test.
  }
}

export function TestFields({
  t,
  value,
  change,
  mock = false,
}: {
  t: Text
  value: TestOptions
  change: (next: TestOptions) => void
  mock?: boolean
}) {
  return (
    <>
      <fieldset>
        <legend>{t('questionLanguage')}</legend>
        <div className="testSegments">
          {(Object.keys(languages) as Language[]).map((language) => (
            <button
              key={language}
              lang={language}
              aria-pressed={value.language === language}
              onClick={() => change({ ...value, language })}
            >
              {languages[language]}
            </button>
          ))}
        </div>
      </fieldset>
      {!mock && (
        <fieldset>
          <legend>{t('answerMode')}</legend>
          <div className="testModes">
            {[false, true].map((timed) => {
              const Icon = timed ? Flag : Eye
              return (
                <button
                  key={String(timed)}
                  aria-pressed={timed === value.timed}
                  onClick={() => change({ ...value, timed })}
                >
                  <strong>
                    <Icon />
                    {t(timed ? 'timedMode' : 'studyMode')}
                    {timed === value.timed && <Check />}
                  </strong>
                  <span>{t(timed ? 'timedHint' : 'studyHint')}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
      )}
      <button
        className="answerSwitch"
        role="switch"
        aria-checked={value.shuffleAnswers}
        onClick={() => change({ ...value, shuffleAnswers: !value.shuffleAnswers })}
      >
        <Shuffle />
        {t('mixAnswers')}
        <i aria-hidden="true" />
      </button>
    </>
  )
}

export function TestSetup({
  run,
  lang,
  t,
  preferenceKey,
  close,
  begin,
}: {
  run: Run
  lang: Language
  t: Text
  preferenceKey: string
  close: () => void
  begin: (options: TestOptions, count: number) => void
}) {
  const modal = useRef<HTMLDialogElement>(null)
  const [saved] = useState(() => readOptions(preferenceKey, lang))
  const [options, setOptions] = useState(saved.options)
  const random = run.mode === 'random'
  const mock = run.mode === 'exam'
  const [count, setCount] = useState(random ? saved.count : run.ids.length)
  const timed = mock || options.timed
  useEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  function launch() {
    rememberOptions(preferenceKey, options, random ? count : undefined)
    begin({ ...options, timed }, count)
  }
  return (
    <dialog
      className="setupDialog"
      ref={modal}
      aria-labelledby="setupTitle"
      onCancel={close}
      onClick={(event) => {
        if (event.target === modal.current) close()
      }}
    >
      <div className="testSetup">
        <div className="between">
          <h2 id="setupTitle">{run.ticket ? t('ticket') + ' №' + run.ticket : t(run.mode)}</h2>
          <button className="icon" onClick={close} aria-label={t('close')}>
            <X />
          </button>
        </div>
        {random ? (
          <fieldset>
            <legend>{t('choose')}</legend>
            <div className="testSegments">
              {sizes.map((n) => (
                <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
        ) : (
          <div className="testFacts">
            <ListChecks />
            {quantity(count, t)}
            {timed && (
              <>
                <Clock3 />
                {durationMinutes(count)} {t('minShort')}
              </>
            )}
          </div>
        )}
        <TestFields t={t} value={options} change={setOptions} mock={mock} />
        {timed && (
          <div className="testRules">
            {random && (
              <strong>
                {durationMinutes(count)} {t('minShort')} ·{' '}
              </strong>
            )}
            {t('passRequirement')
              .replace('{min}', String(passingCount(count)))
              .replace('{total}', String(count))}{' '}
            {t('examScoring')}
            {mock && <> {t('timedHint')}</>}
          </div>
        )}
        <div className="setupActions">
          <button className="soft" onClick={close}>
            {t('cancel')}
          </button>
          <button className="primary" onClick={launch}>
            <Play />
            {t(mock ? 'start' : 'beginTest')}
          </button>
        </div>
      </div>
    </dialog>
  )
}

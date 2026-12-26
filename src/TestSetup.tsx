import { useEffect, useRef, useState } from 'react'
import { Check, Clock3, Eye, Flag, ListChecks, Play, Shuffle, X } from 'lucide-react'
import type { Language } from './catalog'
import { durationText, languages, quantity, ticketName, type Text } from './i18n'
import { durationMinutes, mixedSizes, passingCount, type Run, type TestOptions } from './model'
import './testSetup.css'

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
    shuffleQuestions: saved?.shuffleQuestions !== false,
  }
  return { options, count: mixedSizes.includes(saved?.count) ? Number(saved.count) : 20 }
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
  mixed = false,
  studyOnly = false,
}: {
  t: Text
  value: TestOptions
  change: (next: TestOptions) => void
  mock?: boolean
  mixed?: boolean
  studyOnly?: boolean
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
      {studyOnly && (
        <div className="testRules">
          <strong>{t('studyMode')}</strong> · {t('longPractice')}
        </div>
      )}
      {!mock && !studyOnly && (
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
          {mixed && (
            <div className="mixHint" aria-live="polite">
              {t(value.timed ? 'timedHint' : 'studyHint')}
            </div>
          )}
        </fieldset>
      )}
      {(['shuffleQuestions', 'shuffleAnswers'] as const).map((field) => {
        if (!mixed && field === 'shuffleQuestions') return null
        const checked = value[field] !== false
        return (
          <button
            key={field}
            className="answerSwitch"
            role="switch"
            aria-checked={checked}
            onClick={() => change({ ...value, [field]: !checked })}
          >
            <Shuffle />
            {t(field === 'shuffleQuestions' ? 'topic_s' : 'mixAnswers')}
            <i aria-hidden="true" />
          </button>
        )
      })}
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
  begin: (options: TestOptions) => void
}) {
  const modal = useRef<HTMLDialogElement>(null)
  const [options, setOptions] = useState(() => readOptions(preferenceKey, lang).options)
  const mock = run.mode === 'exam'
  const count = run.ids.length
  const timed = mock || options.timed
  useEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  function launch() {
    rememberOptions(preferenceKey, options)
    begin({ ...options, timed })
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
          <h2 id="setupTitle">{run.ticket ? ticketName(run.ticket, t) : t(run.mode)}</h2>
          <button className="icon" onClick={close} aria-label={t('close')}>
            <X />
          </button>
        </div>
        <div className="testFacts">
          <ListChecks />
          {quantity(count, t)}
          {timed && (
            <>
              <Clock3 />
              {durationText(durationMinutes(count), t)}
            </>
          )}
        </div>
        <TestFields t={t} value={options} change={setOptions} mock={mock} />
        {timed && (
          <div className="testRules">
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

import { useEffect, useRef, useState } from 'react'
import { Check, CircleX, Clock3, Eye, Flag, ListChecks, Play, Shuffle, X } from 'lucide-react'
import type { Language } from './catalog'
import { durationText, languages, quantity, ticketName, type Text } from './i18n'
import { mixedSizes, passingCount, runMinutes, type Run, type TestOptions } from './model'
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
    stopOnThirdMistake: saved?.stopOnThirdMistake === true,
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
  ticket = false,
  mixed = false,
  studyOnly = false,
}: {
  t: Text
  value: TestOptions
  change: (next: TestOptions) => void
  mock?: boolean
  ticket?: boolean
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
          <legend>{t(ticket ? 'feedbackMode' : 'answerMode')}</legend>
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
                    {ticket
                      ? t(timed ? 'feedbackLater' : 'feedbackNow')
                      : t(timed ? 'timedMode' : 'studyMode')}
                    {timed === value.timed && <Check />}
                  </strong>
                  {ticket ? (
                    <>
                      <span className="modeCaption">{t(timed ? 'feedbackExam' : 'feedbackStudy')}</span>
                      {(timed
                        ? (['answersHidden', 'canRevise', 'finalReview'] as const)
                        : (['instantCheck', 'instantExplanation', 'answerLocked'] as const)
                      ).map((detail) => (
                        <span key={detail} className="modeDetail">
                          <Check aria-hidden="true" />
                          {t(detail)}
                        </span>
                      ))}
                    </>
                  ) : (
                    <span>{t(timed ? 'timedHint' : 'studyHint')}</span>
                  )}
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
            {ticket ? (
              <span>
                <strong>{t('ticketShuffle')}</strong>
                <small>{t(checked ? 'ticketShuffleHint' : 'ticketFixedAnswers')}</small>
                <small>{t('ticketOrder')}</small>
              </span>
            ) : (
              t(field === 'shuffleQuestions' ? 'topic_s' : 'mixAnswers')
            )}
            <i aria-hidden="true" />
          </button>
        )
      })}
      {mock && (
        <button
          className="answerSwitch"
          role="switch"
          aria-checked={!!value.stopOnThirdMistake}
          onClick={() => change({ ...value, stopOnThirdMistake: !value.stopOnThirdMistake })}
        >
          <CircleX aria-hidden="true" />
          {t('stopOnThirdMistake')}
          <i aria-hidden="true" />
        </button>
      )}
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
  const ticket = run.mode === 'tickets'
  const count = run.ids.length
  useEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  function launch() {
    rememberOptions(preferenceKey, options)
    // The saved mode controls feedback. Both template modes use the exam clock.
    begin(
      ticket
        ? { ...options, timed: true, immediateFeedback: !options.timed, shuffleQuestions: true }
        : { ...options, timed: true },
    )
  }
  return (
    <dialog
      className={ticket ? 'setupDialog ticketSetup' : 'setupDialog'}
      ref={modal}
      aria-labelledby="setupTitle"
      onCancel={close}
      onClick={(event) => {
        if (event.target === modal.current) close()
      }}
    >
      <div className="testSetup">
        <div className="between">
          <div className="setupHeading">
            <h2 id="setupTitle">{run.ticket ? ticketName(run.ticket, t) : t(run.mode)}</h2>
            {ticket && <p>{t('ticketSetupHint')}</p>}
          </div>
          <button className="icon" onClick={close} aria-label={t('close')}>
            <X />
          </button>
        </div>
        {!ticket && (
          <div className="testFacts">
            <ListChecks />
            {quantity(count, t)}
            <Clock3 />
            {durationText(runMinutes(run), t)}
          </div>
        )}
        <TestFields t={t} value={options} change={setOptions} mock={mock} ticket={ticket} />
        {ticket ? (
          <div className="testRules">
            <strong>{t('ticketRuleTitle')}</strong>{' '}
            {t('ticketRule')
              .replace('{questions}', quantity(count, t))
              .replace('{minutes}', String(runMinutes(run)))
              .replace('{min}', String(passingCount(count)))}
          </div>
        ) : (
          <div className="testRules">
            {t('passRequirement')
              .replace('{min}', String(passingCount(count)))
              .replace('{total}', String(count))}{' '}
            {t('examScoring')}
            {mock && <> {t('instantCheck')} {t('answerLocked')}</>}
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

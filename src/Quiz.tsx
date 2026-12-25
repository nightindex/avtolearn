import { useEffect, useState, useRef } from 'react'
import { InlineLoader } from './Loading'
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  Clock3,
  Maximize,
  Minimize,
  Accessibility,
  Globe,
  Sun,
  Moon,
  LogOut,
  CheckCheck,
  ZoomIn,
  ZoomOut,
  X,
  CircleCheck,
  CircleX,
} from 'lucide-react'
import { read, media, type Bank, type Language } from './catalog'
import { translate, languages } from './i18n'
import { ticketStatus, draft, type Draft, type Run } from './model'

type Props = {
  owner?: string
  run: Run
  bank: Bank
  dark: boolean
  onTheme: () => void
  lang: Language
  saved: number[]
  toggle: (id: number) => void
  onSavePractice: (value: Draft) => void
  onExit: () => void
  onEvaluate: (id: number, correct: boolean) => void
  onFinish: (answers: Record<number, boolean>) => void
  retry: () => void
}

export function Quiz({
  owner,
  run,
  bank,
  dark,
  onTheme,
  lang,
  saved,
  toggle,
  onSavePractice,
  onExit,
  onEvaluate,
  onFinish,
  retry,
}: Props) {
  const [resume] = useState(() => draft(lang, owner))
  const [contrast, setContrast] = useState(false)
  const [translated, setTranslated] = useState(resume?.translated ?? {})
  const [requested, setRequested] = useState(resume?.examLang ?? lang)
  const [current, setCurrent] = useState({ lang, bank })
  const [languageError, setLanguageError] = useState(false)
  const pending = requested !== current.lang
  const t = translate(current.lang)
  useEffect(() => {
    if (!pending) return
    let cancelled = false
    const load = requested === lang ? Promise.resolve(bank) : read<Bank>(requested)
    load
      .then((next) => {
        if (cancelled) return
        if (!run.ids.every((id) => next.items[id])) throw Error('Incomplete translation')
        setCurrent({ lang: requested, bank: next })
      })
      .catch(() => {
        if (cancelled) return
        setRequested(current.lang)
        setLanguageError(true)
      })
    return () => {
      cancelled = true
    }
  }, [requested, current.lang, pending, bank, lang, run])
  const [index, setIndex] = useState(resume?.index ?? 0)
  const [answers, setAnswers] = useState<Record<number, number>>(resume?.answers ?? {})
  const [stage, setStage] = useState<'quiz' | 'result' | 'review'>('quiz')
  const [until] = useState(() => resume?.until ?? Date.now() + 25 * 60000)
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((until - Date.now()) / 1000)))
  const [overlay, setOverlay] = useState<'leave' | 'image' | 'submitExam' | 'examTools' | 'lang' | null>(null)
  const [size, setSize] = useState(() => {
    try {
      return localStorage.getItem('avtolearn.quiz.large') === 'true'
    } catch {
      return false
    }
  })
  const ownsFullscreen = useRef(false)
  const [full, setFull] = useState(Boolean(document.fullscreenElement))
  const [screenError, setScreenError] = useState(false)
  useEffect(() => {
    const sync = () => {
      if (!document.fullscreenElement) ownsFullscreen.current = false
      setFull(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      if (ownsFullscreen.current && document.fullscreenElement === document.documentElement)
        void document.exitFullscreen().catch(() => {})
    }
  }, [])
  function resize(large: boolean) {
    setSize(large)
    try {
      localStorage.setItem('avtolearn.quiz.large', String(large))
    } catch {
      /* Session only */
    }
  }
  async function fullscreen() {
    setScreenError(false)
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else {
        await document.documentElement.requestFullscreen()
        ownsFullscreen.current = true
      }
    } catch {
      setScreenError(true)
    }
  }
  const [zoomed, setZoomed] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (overlay) dialog.current?.showModal()
  }, [overlay])
  const finished = useRef(false)
  useEffect(() => {
    if (stage !== 'quiz') return
    const avtoDraft = { run, lang, answers, translated, examLang: requested, index, until }
    history.replaceState({ avtoDraft, learner: owner }, '')
    if (run.topicMode || run.fullBank) onSavePractice(avtoDraft)
  }, [run, lang, answers, index, until, stage, translated, requested, onSavePractice, owner])
  const exam = run.mode === 'exam'
  const lookup = (source: Bank, id: number) => source.exceptions[run.ticket + ':' + id] ?? source.items[id]
  const questions = run.ids.map((id) => lookup(current.bank, id))
  const q = questions[index]
  const picked = answers[q.id]
  const reveal = stage === 'review' || (!exam && picked !== undefined)
  const answerLang = translated[q.id]?.lang ?? lang
  const foreign = picked !== undefined && answerLang !== current.lang
  const title = run.ticket ? t('ticket') + ' №' + run.ticket : t(run.topic ?? run.mode)
  const marked = saved.includes(q.id)
  const results: Record<number, boolean> = {}
  for (const item of questions)
    if (answers[item.id] !== undefined)
      // Answer IDs, option counts and order vary across translations.
      results[item.id] =
        translated[item.id]?.correct ??
        lookup(bank, item.id).answers.some((a) => a.id === answers[item.id] && a.correct)
  const correct = Object.values(results).filter(Boolean).length
  const answered = Object.keys(results).length
  function finish() {
    if (finished.current) return
    finished.current = true
    setOverlay(null)
    onFinish(results)
    setStage('result')
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (!exam || stage !== 'quiz') return
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((until - Date.now()) / 1000))), 500)
    return () => clearInterval(timer)
  }, [exam, stage, until])
  useEffect(() => {
    if (exam && seconds === 0) finish()
  }, [seconds])
  function move(i: number) {
    setIndex(i)
    window.scrollTo(0, 0)
  }
  function pick(id: number) {
    if (reveal || pending) return
    const correct = q.answers.some((a) => a.id === id && a.correct)
    if (!exam) onEvaluate(q.id, correct)
    setTranslated((prev) => {
      const next = { ...prev }
      if (current.lang === lang) delete next[q.id]
      else next[q.id] = { lang: current.lang, correct }
      return next
    })
    setAnswers((a) => ({ ...a, [q.id]: id }))
  }
  const complete = answered === questions.length
  const last = index === questions.length - 1
  const finishing = stage === 'review' ? last : complete && (exam || last)
  const missingIndex = questions.findIndex((item) => answers[item.id] === undefined)
  const nextLabel = finishing
    ? 'finish'
    : last && missingIndex !== index
      ? 'missing'
      : exam && !reveal && picked === undefined && !last
        ? 'skip'
        : 'next'
  function advance() {
    if (exam && stage === 'quiz' && complete) return setOverlay('submitExam')
    if (index < questions.length - 1) move(index + 1)
    else if (stage === 'review') setStage('result')
    else if (!complete) move(missingIndex)
    else finish()
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLVideoElement ||
        stage !== 'quiz' ||
        overlay ||
        e.repeat ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey
      )
        return
      const option = q.answers[Number(e.key) - 1]
      if (option) pick(option.id)
      if (e.key === 'ArrowRight' && (picked !== undefined || (exam && (!last || missingIndex !== index))))
        advance()
      if (e.key === 'ArrowLeft' && index > 0) move(index - 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const numbers = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const strip = numbers.current
    const current = strip?.children[index]
    if (!strip || !current) return
    function fit(row: HTMLDivElement, active: Element, usable: number) {
      // Fit whole buttons between the two navigation controls, including the focus outlines.
      const css = getComputedStyle(row)
      const gap = parseFloat(css.columnGap)
      const visible = Math.max(1, Math.min(row.children.length, Math.floor((usable + gap) / (36 + gap))))
      const fits = visible === row.children.length
      row.classList.toggle('fits', fits)
      if (fits) return
      const width = Math.min(46, (usable + gap) / visible - gap)
      row.style.setProperty('--number-width', width + 'px')
      const bounds = row.getBoundingClientRect()
      const item = active.getBoundingClientRect()
      if (item.left < bounds.left + 4 || item.right > bounds.right - 4)
        row.scrollLeft = Math.max(0, index - Math.floor(visible / 2)) * (width + gap)
    }
    const observer = new ResizeObserver(([entry]) => fit(strip, current, entry.contentRect.width))
    observer.observe(strip)
    return () => observer.disconnect()
  }, [index, stage])
  const graded = !!run.ticket || exam
  const verdict = ticketStatus(correct, questions.length)
  if (stage === 'result')
    return (
      <section lang={current.lang} className="panel result">
        {graded && verdict === 'failed' ? (
          <CircleX className="negative" size={42} />
        ) : (
          <CircleCheck size={42} />
        )}
        <p>{title}</p>
        <h1>
          {graded ? t(verdict) + ' · ' + Math.round((correct * 100) / questions.length) + '%' : t('result')} ·{' '}
          {correct}/{questions.length}
        </h1>
        <p>
          {t('right')}: {correct} · {t('wrong')}: {answered - correct} · {t('skipped')}:{' '}
          {questions.length - answered}
        </p>
        <div className="actions">
          <button
            className="primary"
            onClick={() => {
              move(0)
              setStage('review')
            }}
          >
            {t('review')}
          </button>
          <button className="soft" onClick={retry}>
            {t('retry')}
          </button>
          <button className="soft" onClick={onExit}>
            {t('back')}
          </button>
        </div>
      </section>
    )
  return (
    <div lang={current.lang} className="quiz" data-large={size} data-contrast={contrast}>
      <div className="examTop">
        <div className="examBrand">
          <span />
          AvtoLearn
        </div>
        <strong className="examName">{title}</strong>
        <span className="completion">
          {t('answered')}{' '}
          <b>
            {answered} / {questions.length}
          </b>
        </span>
        {exam && stage === 'quiz' && (
          <strong className="examClock ts-title" data-urgent={seconds <= 120} title={t('remaining')}>
            <Clock3 />
            {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
          </strong>
        )}
        <div className="examTools">
          <button
            className="examLanguage"
            title={t('lang')}
            aria-label={t('lang') + ' · ' + languages[current.lang]}
            onClick={() => setOverlay('lang')}
          >
            <Globe />
            {current.lang === 'uz-cyrl' ? 'ЎЗ' : current.lang.toUpperCase()}
          </button>
          <button title={t('theme')} aria-label={t('theme')} aria-pressed={dark} onClick={onTheme}>
            {dark ? <Sun /> : <Moon />}
          </button>
          {document.fullscreenEnabled && (
            <button
              className="fullToggle"
              title={t(full ? 'windowed' : 'screen')}
              aria-label={t(full ? 'windowed' : 'screen')}
              onClick={fullscreen}
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          )}
          <button
            className="accessToggle"
            title={t('examTools')}
            aria-label={t('examTools')}
            onClick={() => setOverlay('examTools')}
          >
            <Accessibility aria-hidden="true" />
          </button>
          {stage === 'quiz' && (
            <button
              className="examFinish"
              disabled={!answered || (!exam && !complete)}
              onClick={() => setOverlay('submitExam')}
            >
              <CheckCheck />
              {t('finish')}
            </button>
          )}
          <button
            className="examExit"
            onClick={() => (stage === 'review' ? setStage('result') : setOverlay('leave'))}
          >
            <LogOut />
            {t(stage === 'review' ? 'result' : 'exit')}
          </button>
        </div>
      </div>
      {pending && <InlineLoader t={t} />}
      {languageError && (
        <button role="alert" onClick={() => setLanguageError(false)}>
          {t('error')} <X />
        </button>
      )}
      {screenError && (
        <button role="alert" className="text" onClick={() => setScreenError(false)}>
          {t('screenError')}
          <X />
        </button>
      )}
      <progress aria-label={t('answered')} value={answered} max={questions.length} />
      <div
        className="panel question"
        key={current.lang + q.id}
        tabIndex={0}
        role="region"
        aria-labelledby="questionTitle"
      >
        <div className="questionMeta">
          <strong aria-live="polite">
            {t('currentQuestion')} {index + 1} / {questions.length}
          </strong>
          {stage === 'quiz' && missingIndex >= 0 && missingIndex < index && (
            <button className="jumpMissing" onClick={() => move(missingIndex)}>
              {t('missing')}
            </button>
          )}
          <button
            className="icon"
            aria-label={t(marked ? 'unbookmark' : 'bookmark')}
            aria-pressed={marked}
            onClick={() => toggle(q.id)}
          >
            <Bookmark fill={marked ? 'currentColor' : 'none'} />
          </button>
        </div>
        {foreign && (
          <div className="languageNote" role="status">
            {t('answerLanguage')}{' '}
            <button
              onClick={() => {
                setLanguageError(false)
                setRequested(answerLang)
              }}
            >
              {languages[answerLang]}
            </button>{' '}
            {!reveal && t('replaceAnswer')}
          </div>
        )}
        <div className="split withScene">
          <h2 id="questionTitle">{q.title}</h2>
          {q.image ? (
            <button
              className="sceneButton"
              aria-label={t('enlarge')}
              onClick={() => {
                setZoomed(false)
                setOverlay('image')
              }}
            >
              <img className="scene" src={media(q.image)} alt={t('img')} />
              <span>
                <ZoomIn />
              </span>
            </button>
          ) : (
            <div className="scene sceneBrand" aria-hidden="true">
              <span className="questionBrand">AvtoLearn</span>
            </div>
          )}
          <div className="answers">
            {q.answers.map((a, i) => {
              const active = !foreign && a.id === picked
              return (
                <button
                  key={a.id}
                  aria-keyshortcuts={String(i + 1)}
                  disabled={reveal || pending}
                  aria-pressed={active}
                  className={reveal && a.correct ? 'good' : active ? (reveal ? 'bad' : 'picked') : ''}
                  onClick={() => pick(a.id)}
                >
                  <b>{i + 1}</b>
                  <span>{a.text}</span>
                  {reveal && a.correct ? <Check /> : active && reveal ? <X /> : null}
                </button>
              )
            })}
          </div>
        </div>
        {reveal && (
          <div className="feedback" role="status">
            <strong className={results[q.id] ? 'row positive' : 'row negative'}>
              {results[q.id] ? <CircleCheck /> : <CircleX />}
              {t(picked === undefined ? 'skipped' : results[q.id] ? 'right' : 'wrong')}
            </strong>
            {q.explanation && (
              <p>
                <b>{t('explain')}</b>
                {q.explanation}
              </p>
            )}
            {q.video && (
              <details>
                <summary>{t('video')}</summary>
                <video controls preload="none" src={media(q.video)} />
              </details>
            )}
          </div>
        )}
      </div>
      <div className="controls">
        <button className="soft" aria-label={t('back')} disabled={!index} onClick={() => move(index - 1)}>
          <ChevronLeft />
          <span>{t('back')}</span>
        </button>
        <div className="navigator" ref={numbers} role="group" aria-label={t('questionNumbers')}>
          {questions.map((item, i) => (
            <button
              key={item.id}
              aria-current={i === index ? 'step' : undefined}
              className={
                results[item.id] === undefined
                  ? ''
                  : exam && stage === 'quiz'
                    ? 'picked'
                    : results[item.id]
                      ? 'good'
                      : 'bad'
              }
              aria-label={[
                t('currentQuestion'),
                i + 1,
                results[item.id] === undefined
                  ? t('skipped')
                  : exam && stage === 'quiz'
                    ? t('answered')
                    : t(results[item.id] ? 'right' : 'wrong'),
              ].join(' ')}
              onClick={() => move(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <button
          className="primary ts-button"
          aria-label={t(nextLabel)}
          disabled={!reveal && picked === undefined && (!exam || (last && missingIndex === index))}
          onClick={advance}
        >
          <span>{nextLabel === 'missing' ? '№' + (missingIndex + 1) : t(nextLabel)}</span>
          {finishing ? <Check /> : <ArrowRight />}
        </button>
      </div>
      {overlay && (
        <dialog
          ref={dialog}
          aria-label={t(
            overlay === 'image' ? 'img' : overlay === 'submitExam' && !exam ? 'submitTest' : overlay,
          )}
          className={overlay === 'image' ? 'imageDialog' : 'quizDialog'}
          onClose={() => setOverlay(null)}
          onClick={(event) => {
            if (event.target === event.currentTarget) dialog.current?.close()
          }}
        >
          {overlay === 'lang' ? (
            <div className="dialog">
              <div className="between">
                <h2>{t('lang')}</h2>
                <button className="icon" aria-label={t('close')} onClick={() => dialog.current?.close()}>
                  <X />
                </button>
              </div>
              {(Object.keys(languages) as Language[]).map((code) => (
                <button
                  key={code}
                  lang={code}
                  className="choice"
                  aria-pressed={requested === code}
                  onClick={() => {
                    setLanguageError(false)
                    setRequested(code)
                    dialog.current?.close()
                  }}
                >
                  {languages[code]}
                  {requested === code && <Check />}
                </button>
              ))}
            </div>
          ) : overlay === 'examTools' ? (
            <div className="dialog testOptions">
              <div className="between">
                <h2>{t('examTools')}</h2>
                <button
                  autoFocus
                  className="icon"
                  onClick={() => dialog.current?.close()}
                  aria-label={t('close')}
                >
                  <X />
                </button>
              </div>
              <div className="between">
                {t('textSize')}
                <div className="row">
                  {[false, true].map((large) => (
                    <button
                      key={String(large)}
                      className="soft"
                      aria-pressed={size === large}
                      onClick={() => resize(large)}
                    >
                      {large ? '125%' : '100%'}
                    </button>
                  ))}
                </div>
              </div>
              <button className="soft" aria-pressed={contrast} onClick={() => setContrast(!contrast)}>
                {t('contrast')}
                {contrast && <Check />}
              </button>
              {document.fullscreenEnabled && (
                <button
                  className="text"
                  onClick={() => {
                    dialog.current?.close()
                    fullscreen()
                  }}
                >
                  {full ? <Minimize /> : <Maximize />}
                  {t(full ? 'windowed' : 'screen')}
                </button>
              )}
              {stage === 'quiz' && (
                <>
                  <strong>{t('keyboard')}</strong>
                  <div className="between">
                    {t('pickAnswer')}
                    <kbd>1 – {q.answers.length}</kbd>
                  </div>
                  <div className="between">
                    {t('back')}
                    <kbd>←</kbd>
                  </div>
                  <div className="between">
                    {t(nextLabel)}
                    <kbd>→</kbd>
                  </div>
                </>
              )}
            </div>
          ) : overlay === 'image' ? (
            <>
              <div className="between">
                <button className="text" onClick={() => setZoomed(!zoomed)}>
                  {zoomed ? <ZoomOut /> : <ZoomIn />}
                  {t(zoomed ? 'shrink' : 'enlarge')}
                </button>
                <button
                  className="icon"
                  autoFocus
                  aria-label={t('close')}
                  onClick={() => dialog.current?.close()}
                >
                  <X />
                </button>
              </div>
              <div className="imageView" tabIndex={0} data-zoomed={zoomed}>
                <img src={media(q.image)} alt={t('img')} />
              </div>
            </>
          ) : (
            <div className="dialog">
              <h2>{t(overlay === 'submitExam' && !exam ? 'submitTest' : overlay)}</h2>
              <p>
                {overlay === 'leave'
                  ? t(exam ? 'lose' : 'leavePractice')
                  : t('answered') +
                    ' ' +
                    answered +
                    ' / ' +
                    questions.length +
                    ' · ' +
                    t('skipped') +
                    ' ' +
                    (questions.length - answered)}
              </p>
              <div className="actions">
                <button autoFocus className="soft" onClick={() => dialog.current?.close()}>
                  {t('resume')}
                </button>
                <button className="primary" onClick={overlay === 'leave' ? onExit : finish}>
                  {t(overlay === 'leave' ? 'exit' : 'finish')}
                </button>
              </div>
            </div>
          )}
        </dialog>
      )}
    </div>
  )
}

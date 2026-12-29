import { useCallback, useEffect, useState, useRef, type ReactNode } from 'react'
import { InlineLoader } from './Loading'
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  Clock3,
  Maximize,
  Minimize,
  Settings,
  Globe,
  Sun,
  Moon,
  LogOut,
  CheckCheck,
  Grid3X3,
  ZoomIn,
  ZoomOut,
  X,
  CircleCheck,
  CircleDashed,
  CircleX,
} from 'lucide-react'
import { read, media, type Bank, type Language } from './catalog'
import { resumeBank } from './catalogProgress'
import { translate, languages, ticketName } from './i18n'
import {
  clockText,
  draft,
  runMinutes,
  explanationText,
  isTimed,
  resumable,
  orderedAnswers,
  selectedAnswer,
  passingCount,
  reachedMistakeLimit,
  type Draft,
  type Page,
  type Run,
} from './model'
import { QuizResult } from './Results'
import { autoHideScrollbar } from './scrollbar'
import { QuestionImage, useUpcomingImages } from './QuestionImage'

function horizontalSwipe(start: React.Touch, end: React.Touch, minDistance: number) {
  const dx = end.clientX - start.clientX
  const dy = end.clientY - start.clientY
  return Math.abs(dx) >= minDistance && Math.abs(dx) > 1.5 * Math.abs(dy) ? dx : 0
}

function pageNumbers(count: number, current: number, slots: number): (number | null)[] {
  const range = (start: number, size: number) => Array.from({ length: size }, (_, i) => start + i)
  if (count <= slots) return range(0, count)
  if (slots < 7) {
    const start = Math.max(0, Math.min(current - Math.floor(slots / 2), count - slots))
    return range(start, slots)
  }
  const middle = slots - 4
  const start = current - Math.floor(middle / 2)
  if (start <= 1) return [...range(0, slots - 2), null, count - 1]
  if (start + middle >= count - 1) return [0, null, ...range(count - slots + 2, slots - 2)]
  return [0, null, ...range(start, middle), null, count - 1]
}

function QuestionStrip({
  count,
  index,
  label,
  renderNumber,
  children,
}: {
  count: number
  index: number
  label: string
  renderNumber: (i: number) => ReactNode
  children: ReactNode
}) {
  const strip = useRef<HTMLDivElement>(null)
  const [slots, setSlots] = useState(0)
  const [overflow, setOverflow] = useState(false)
  useEffect(() => {
    const row = strip.current!
    const container = row.parentElement!
    const observer = new ResizeObserver((entries) => {
      const gap = parseFloat(getComputedStyle(row).columnGap)
      const width = count > 999 ? 46 : count > 99 ? 40 : 34
      // Decide whether the shortcut is needed before reserving space for it.
      for (const entry of entries) {
        const capacity = Math.floor((entry.contentRect.width + gap) / (width + gap))
        if (entry.target === container) setOverflow(count > capacity)
        else setSlots(capacity)
      }
    })
    observer.observe(container)
    observer.observe(row)
    return () => observer.disconnect()
  }, [count])
  return (
    <div className="questionNav">
      <div className="navigator" ref={strip} role="group" aria-label={label}>
        {pageNumbers(count, index, slots).map((i, key) =>
          i === null ? (
            <span aria-hidden="true" key={'gap' + key}>
              …
            </span>
          ) : (
            renderNumber(i)
          ),
        )}
      </div>
      {overflow && children}
    </div>
  )
}

type Props = {
  returnPage: Page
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
  onFinish: (answers: Record<number, boolean>, snapshot: Draft) => void
  retry: () => void
}

export function Quiz({
  returnPage,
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
  const { replay } = run
  const [resume] = useState(() => {
    if (replay) return
    const saved = draft(lang, owner)
    return run.fullBank ? resumeBank(saved, run.ids) : saved
  })
  const exam = isTimed(run)
  const ticket = run.mode === 'tickets'
  const mock = run.mode === 'exam'
  const immediate = mock || !exam || run.options?.immediateFeedback === true
  const [seed] = useState(() =>
    replay
      ? replay.seed
      : resume
        ? resume.seed
        : run.options?.shuffleAnswers
          ? Math.floor(Math.random() * 4294967296)
          : undefined,
  )
  const [contrast, setContrast] = useState(false)
  const [translated, setTranslated] = useState(replay?.translated ?? resume?.translated ?? {})
  const [requested, setRequested] = useState(
    replay?.examLang ?? resume?.examLang ?? run.options?.language ?? lang,
  )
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
  const [answers, setAnswers] = useState<Record<number, number>>(replay?.answers ?? resume?.answers ?? {})
  const [stage, setStage] = useState<'quiz' | 'result' | 'review'>(replay ? 'result' : 'quiz')
  const [reviewIds, setReviewIds] = useState<number[]>()
  const duration = runMinutes(run) * 60000
  const [until] = useState(() => resume?.until ?? Date.now() + duration)
  const [started] = useState(() => (exam ? until - duration : Date.now() - (resume?.elapsedMs ?? 0)))
  const [elapsed, setElapsed] = useState(replay?.elapsed ?? 0)
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((until - Date.now()) / 1000)))
  const [overlay, setOverlay] = useState<
    'leave' | 'image' | 'submitExam' | 'settings' | 'lang' | 'bank' | null
  >(null)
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
  const [zoomSrc, setZoomSrc] = useState<string>()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (overlay) dialog.current?.showModal()
    if (overlay === 'bank') {
      const active = dialog.current?.querySelector<HTMLButtonElement>('[aria-current]')
      active?.focus()
      active?.scrollIntoView({ block: 'center' })
    }
  }, [overlay])
  const finished = useRef(false)
  const elapsedMs = () => Math.max(0, (exam ? Math.min(until, Date.now()) : Date.now()) - started)
  function snapshot(): Draft {
    return {
      run,
      lang,
      answers,
      translated,
      examLang: requested,
      index,
      until,
      seed,
      elapsedMs: elapsedMs(),
      savedAt: Date.now(),
    }
  }
  const canResume = resumable(run)
  function leave() {
    if (canResume) onSavePractice(snapshot())
    onExit()
  }
  useEffect(() => {
    if (stage !== 'quiz') return
    function save() {
      if (finished.current) return
      const avtoDraft = snapshot()
      history.replaceState({ avtoDraft, learner: owner }, '')
      if (canResume) onSavePractice(avtoDraft)
    }
    save()
    window.addEventListener('pagehide', save)
    return () => window.removeEventListener('pagehide', save)
  }, [run, lang, answers, index, until, stage, translated, requested, onSavePractice, owner])
  const ids = stage === 'review' && reviewIds ? reviewIds : run.ids
  const questions = ids.map((id) => current.bank.items[id])
  const q = questions[index]
  const preload = stage !== 'result' && !pending
  useUpcomingImages(
    preload ? questions[index + 1]?.image : undefined,
    preload ? questions[index + 2]?.image : undefined,
  )
  const choices = orderedAnswers(q, seed)
  const picked = answers[q.id]
  const reveal = stage === 'review' || (immediate && picked !== undefined)
  const showDetails = reveal && (!mock || stage === 'review')
  const answerLang = translated[q.id]?.lang ?? replay?.lang ?? lang
  const foreign = picked !== undefined && answerLang !== current.lang
  const selected = foreign ? undefined : selectedAnswer(q, picked)
  const title = run.ticket ? ticketName(run.ticket, t) : t(run.topic ?? run.mode)
  const marked = saved.includes(q.id)
  const results: Record<number, boolean> = {}
  const archivedWrong = replay && new Set(replay.wrong)
  for (const item of questions)
    if (answers[item.id] !== undefined)
      // Answer IDs, option counts and order vary across translations.
      results[item.id] = archivedWrong
        ? !archivedWrong.has(item.id)
        : (translated[item.id]?.correct ?? selectedAnswer(bank.items[item.id], answers[item.id])?.correct ?? false)
  const answered = Object.keys(results).length
  const mistakeLimitReached = reachedMistakeLimit(run, results)
  const earlyFail = exam && answered < passingCount(run.ids.length)
  function finish() {
    if (replay || finished.current) return
    finished.current = true
    const final = snapshot()
    setElapsed(Math.floor((final.elapsedMs ?? 0) / 1000))
    setOverlay(null)
    onFinish(results, final)
    setStage('result')
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (!exam || stage !== 'quiz') return
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((until - Date.now()) / 1000))), 500)
    return () => clearInterval(timer)
  }, [exam, stage, until])
  useEffect(() => {
    // Finish after the answer and its translation have been saved in this render.
    if (stage === 'quiz' && exam && (seconds === 0 || mistakeLimitReached)) finish()
  }, [stage, exam, seconds, mistakeLimitReached])
  function move(i: number) {
    setIndex(i)
    window.scrollTo(0, 0)
  }
  function pick(id: number) {
    if (reveal || pending) return
    if (exam && Date.now() >= until) return finish()
    const correct = q.answers.some((a) => a.id === id && a.correct)
    if (immediate && !mock) onEvaluate(q.id, correct)
    setTranslated((prev) => {
      const next = { ...prev }
      if (current.lang === lang) delete next[q.id]
      else next[q.id] = { lang: current.lang, correct }
      return next
    })
    setAnswers((a) => ({ ...a, [q.id]: id }))
  }
  const complete = answered === questions.length
  const canPause = canResume && !complete && (answered > 0 || index > 0)
  const pausing = overlay === 'leave' && canPause
  const reviewing = stage === 'review'
  const examName = reviewing && reviewIds ? t(picked === undefined ? 'reviewSkipped' : 'reviewErrors') : title
  const exitLabel = t(reviewing ? 'result' : 'exit')
  const last = index === questions.length - 1
  const missingIndex = questions.findIndex((item) => answers[item.id] === undefined)
  const finishing = stage === 'review' ? last : complete || (last && missingIndex === index)
  const nextLabel = reviewing
    ? last
      ? 'result'
      : 'next'
    : finishing
      ? 'finish'
      : last && missingIndex !== index
        ? 'missing'
        : !reveal && picked === undefined
          ? 'skip'
          : 'next'
  function advance() {
    if (finishing) {
      if (stage === 'review') setStage('result')
      else if (answered) setOverlay('submitExam')
    } else move(last ? missingIndex : index + 1)
  }
  const swipeStart = useRef<React.Touch | null>(null)
  const questionRef = useCallback((panel: HTMLDivElement | null) => {
    if (!panel) return
    const cleanup = autoHideScrollbar(panel)
    // React's touchmove listener is passive. Stop horizontal flings from swallowing the next tap.
    function onMove(e: TouchEvent) {
      const start = swipeStart.current
      if (!start || !e.cancelable || e.touches.length !== 1) return
      if (horizontalSwipe(start, e.touches[0], 8)) e.preventDefault()
    }
    panel.addEventListener('touchmove', onMove, { passive: false })
    return () => {
      swipeStart.current = null
      panel.removeEventListener('touchmove', onMove)
      cleanup?.()
    }
  }, [])
  function startSwipe(e: React.TouchEvent) {
    swipeStart.current =
      e.touches.length === 1 && !(e.target instanceof HTMLVideoElement) ? e.touches[0] : null
  }
  function cancelSwipe() {
    swipeStart.current = null
  }
  function endSwipe(e: React.TouchEvent) {
    const start = swipeStart.current
    cancelSwipe()
    const end = e.changedTouches[0]
    if (!start || e.touches.length || end.identifier !== start.identifier || overlay) return
    const dx = horizontalSwipe(start, end, 50)
    if (!dx) return

    // A swipe over an answer or image must not also activate it.
    if (e.cancelable) e.preventDefault()
    if (dx < 0 && !last) move(index + 1)
    if (dx > 0 && index > 0) move(index - 1)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLVideoElement ||
        stage === 'result' ||
        overlay ||
        e.shiftKey ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey
      )
        return
      const functionKey = ticket && /^F[1-6]$/.test(e.key)
      const option = choices[Number(functionKey ? e.key.slice(1) : e.key) - 1]
      if (functionKey && option && stage === 'quiz') e.preventDefault()
      if (e.repeat) return
      if (option) pick(option.id)
      if (e.key === 'ArrowRight') advance()
      if (e.key === 'ArrowLeft' && index > 0) move(index - 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function renderNumber(i: number) {
    const item = questions[i]
    const known = results[item.id]
    const hidden = !immediate && stage === 'quiz'
    const status = known === undefined ? 'skipped' : hidden ? 'answered' : known ? 'right' : 'wrong'
    return (
      <button
        key={item.id}
        aria-current={i === index ? 'step' : undefined}
        className={known === undefined ? '' : hidden ? 'picked' : known ? 'good' : 'bad'}
        aria-label={[t('currentQuestion'), i + 1, t(status)].join(' ')}
        onClick={() => {
          if (overlay === 'bank') dialog.current?.close()
          move(i)
        }}
      >
        {i + 1}
        {status === 'right' && <Check aria-hidden="true" />}
        {status === 'wrong' && <X aria-hidden="true" />}
      </button>
    )
  }
  if (stage === 'result')
    return (
      <QuizResult
        returnLabel={t(`return-${returnPage}`)}
        lang={current.lang}
        t={t}
        title={title}
        run={run}
        results={results}
        elapsed={elapsed}
        review={(ids, at = 0) => {
          setReviewIds(ids)
          move(at)
          setStage('review')
        }}
        retry={retry}
        exit={onExit}
      />
    )
  return (
    <div lang={current.lang} className="quiz" data-large={size} data-contrast={contrast}>
      <div className="examTop">
        <div className="examBrand">
          <span />
          AvtoLearn
        </div>
        <strong className="examName" title={examName}>
          {examName}
        </strong>
        <span className="completion">
          {!reviewing && <CheckCheck aria-hidden="true" />}
          {t(reviewing ? 'currentQuestion' : 'answered')}{' '}
          <b>
            {reviewing ? index + 1 : answered} / {questions.length}
          </b>
        </span>
        {exam && stage === 'quiz' && (
          <strong className="examClock ts-title" data-urgent={seconds <= 120} title={t('remaining')}>
            <Clock3 />
            {clockText(seconds)}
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
          <button
            className="examTheme"
            title={t('theme')}
            aria-label={t('theme')}
            aria-pressed={dark}
            onClick={onTheme}
          >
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
            className="settingsToggle"
            title={t('settings')}
            aria-label={t('settings')}
            aria-haspopup="dialog"
            onClick={() => setOverlay('settings')}
          >
            <Settings aria-hidden="true" />
          </button>
          {stage === 'quiz' && (
            <button className="examFinish" disabled={!answered} onClick={() => setOverlay('submitExam')}>
              <CheckCheck />
              {t('finish')}
            </button>
          )}
          <button
            className="examExit"
            aria-label={exitLabel}
            title={exitLabel}
            onClick={() => (stage === 'review' ? setStage('result') : setOverlay('leave'))}
          >
            <LogOut />
            <span>{exitLabel}</span>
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
      <progress
        aria-label={t(reviewing ? 'currentQuestion' : 'answered')}
        value={reviewing ? index + 1 : answered}
        max={questions.length}
      />
      <div
        className="panel question"
        ref={questionRef}
        key={current.lang + q.id}
        onTouchStart={startSwipe}
        onTouchEnd={endSwipe}
        onTouchCancel={cancelSwipe}
        onScroll={cancelSwipe}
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
            <QuestionImage
              file={q.image}
              t={t}
              enlarge={(src) => {
                setZoomSrc(src)
                setZoomed(false)
                setOverlay('image')
              }}
            />
          ) : (
            <div className="scene sceneBrand" aria-hidden="true">
              <span className="questionBrand">AvtoLearn</span>
            </div>
          )}
          <div className="answers">
            {choices.map((a, i) => {
              const active = a === selected
              const showCorrect = a.correct && (showDetails || (active && reveal))
              return (
                <button
                  key={a.id}
                  aria-keyshortcuts={ticket ? `F${i + 1} ${i + 1}` : String(i + 1)}
                  disabled={reveal || pending}
                  aria-pressed={active}
                  className={showCorrect ? 'good' : active ? (reveal ? 'bad' : 'picked') : ''}
                  onClick={() => pick(a.id)}
                >
                  <b>{ticket ? `F${i + 1}` : i + 1}</b>
                  <span>{a.text}</span>
                  {showCorrect ? <Check /> : active && reveal ? <X /> : null}
                </button>
              )
            })}
          </div>
        </div>
        {reveal && (
          <div className="feedback" role="status">
            <strong
              className={picked === undefined ? 'row muted' : results[q.id] ? 'row positive' : 'row negative'}
            >
              {picked === undefined ? <CircleDashed /> : results[q.id] ? <CircleCheck /> : <CircleX />}
              {t(picked === undefined ? 'skipped' : results[q.id] ? 'right' : 'wrong')}
            </strong>
            {showDetails && q.explanation && (
              <p>
                <b>{t('explain')}</b>
                {explanationText(q)}
              </p>
            )}
            {showDetails && q.video && (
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
        <QuestionStrip
          count={questions.length}
          index={index}
          label={t('questionNumbers')}
          renderNumber={renderNumber}
        >
          <button
            className="soft allNumbers"
            aria-label={t('bank')}
            title={t('bank')}
            aria-haspopup="dialog"
            onClick={() => setOverlay('bank')}
          >
            <Grid3X3 />
            <span>{t('bank')}</span>
          </button>
        </QuestionStrip>
        <button
          className="primary ts-button"
          aria-label={t(nextLabel)}
          disabled={stage === 'quiz' && finishing && !answered}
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
            pausing
              ? 'pausePractice'
              : overlay === 'image'
                ? 'img'
                : overlay === 'submitExam' && !exam
                  ? 'submitTest'
                  : overlay,
          )}
          className={overlay === 'image' ? 'imageDialog' : overlay === 'bank' ? 'numberDialog' : 'quizDialog'}
          onClose={() => setOverlay(null)}
          onClick={(event) => {
            if (event.target === event.currentTarget) dialog.current?.close()
          }}
        >
          {overlay === 'bank' ? (
            <>
              <div className="between">
                <h2>{t('bank')}</h2>
                <button className="icon" aria-label={t('close')} onClick={() => dialog.current?.close()}>
                  <X />
                </button>
              </div>
              <div className="numberGrid" ref={autoHideScrollbar} role="group" aria-label={t('questionNumbers')}>
                {questions.map((_, i) => renderNumber(i))}
              </div>
            </>
          ) : overlay === 'lang' ? (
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
          ) : overlay === 'settings' ? (
            <div className="dialog testOptions">
              <div className="between">
                <h2>{t('settings')}</h2>
                <button
                  autoFocus
                  className="icon"
                  onClick={() => dialog.current?.close()}
                  aria-label={t('close')}
                >
                  <X />
                </button>
              </div>
              <div className="mobileExamSettings">
                <button className="text" onClick={() => setOverlay('lang')}>
                  <Globe />
                  {t('lang')}
                  <span>{languages[current.lang]}</span>
                </button>
                <button className="text" aria-pressed={dark} onClick={onTheme}>
                  {dark ? <Sun /> : <Moon />}
                  {t('theme')}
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
                    <kbd>{ticket && `F1–F${q.answers.length} / `}1–{q.answers.length}</kbd>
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
              <div className="imageView" ref={autoHideScrollbar} tabIndex={0} data-zoomed={zoomed}>
                <img src={zoomSrc} alt={t('img')} />
              </div>
            </>
          ) : canPause && (overlay === 'leave' || overlay === 'submitExam') ? (
            <div className="dialog pausePractice">
              <h2>{t(pausing ? 'pausePractice' : 'submitTest')}</h2>
              <p>
                <strong>
                  {t('answered')} {answered} / {questions.length}
                </strong>
              </p>
              <p>{t(pausing ? 'pauseHint' : 'finishPracticeHint')}</p>
              <div className="actions">
                <button className="primary" autoFocus onClick={leave}>
                  {t('saveExit')}
                </button>
                <button className="soft" onClick={() => dialog.current?.close()}>
                  {t('keepPracticing')}
                </button>
                {answered > 0 && (
                  <button className="text" onClick={finish}>
                    {t('finishResult')}
                  </button>
                )}
              </div>
            </div>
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
              {overlay === 'submitExam' && !complete && (
                <p className={earlyFail ? 'earlyFail' : undefined}>
                  {earlyFail
                    ? t('earlyFail')
                        .replace('{min}', String(passingCount(run.ids.length)))
                        .replace('{total}', String(run.ids.length))
                    : t(exam ? 'examScoring' : 'practiceScoring')}
                </p>
              )}
              <div className="actions">
                <button
                  autoFocus
                  className={overlay === 'submitExam' && !complete ? 'primary' : 'soft'}
                  onClick={() => dialog.current?.close()}
                >
                  {t('resume')}
                </button>
                <button
                  className={overlay === 'submitExam' && !complete ? 'soft' : 'primary'}
                  onClick={overlay === 'leave' ? leave : finish}
                >
                  {t(overlay === 'leave' ? 'exit' : earlyFail ? 'finishAnyway' : 'finish')}
                </button>
              </div>
            </div>
          )}
        </dialog>
      )}
    </div>
  )
}

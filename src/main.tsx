import { useSyncExternalStore, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  House,
  Map as MapIcon,
  Layers,
  Files,
  Shuffle,
  LibraryBig,
  ListChecks,
  Bookmark,
  TriangleAlert,
  ChartNoAxesCombined,
  CircleAlert,
  ReceiptText,
  Menu,
  X,
  PanelLeft,
  Settings,
} from 'lucide-react'
import { Account } from './Account'
import { Loading } from './Loading'
import { AccountTools, Preferences } from './Preferences'
import type { Learner } from './learner'
import { blankReading } from './merge'
import { Login } from './Login'
import { Home } from './Home'
import { GlobalSearch } from './GlobalSearch'
import type { Destination } from './search'
import { MixedTests } from './MixedTests'
import { Results } from './Results'
import { QuestionList } from './QuestionList'
import { Tickets } from './Tickets'
import { Library } from './Library'
import { Quiz } from './Quiz'
import { autoHideScrollbar } from './scrollbar'
import { readOptions, TestSetup } from './TestSetup'
import { sample, read, type Bank, type Catalog } from './catalog'
import { translate, quantity } from './i18n'
import {
  savePractice,
  mistakes,
  type Draft,
  evaluatePractice,
  record,
  sampleExam,
  draft,
  clearDraft,
  type Page,
  type Run,
  type Profile,
} from './model'
import '@fontsource-variable/manrope'
import './style.css'
import './logbook.css'
import './exam/exam.css'
import './preferences.css'

import { Topics } from './Topics'
import { Autodrome, SimulatorLink } from './Autodrome'
const nav = {
  home: House,
  tickets: Files,
  'mixed-tests': Shuffle,
  topics: Layers,
  bank: ListChecks,
  mistakes: CircleAlert,
  saved: Bookmark,
  progress: ChartNoAxesCombined,
  autodrome: MapIcon,
  signs: TriangleAlert,
  lessons: LibraryBig,
  penalties: ReceiptText,
}
const pages = Object.keys(nav) as Page[]

function migrateBookmark() {
  const legacy = location.hash.slice(1)
  if (legacy === '/login' || pages.some((page) => legacy === '/' + page))
    history.replaceState(history.state, '', legacy + location.search)
}
migrateBookmark()
const atLogin = () => location.pathname === '/' || location.pathname === '/login'
const currentPage = () => pages.find((v) => location.pathname === '/' + v) ?? 'home'

function App({ learner }: { learner: Learner }) {
  const { p, status } = useSyncExternalStore(learner.subscribe, learner.snapshot)
  const setP = learner.set
  const owner = learner.user?.id
  const [login, setLogin] = useState(() => !owner && atLogin())
  const [page, setPage] = useState<Page>(currentPage)
  const [group, setGroup] = useState(0)
  const [libraryTarget, setLibraryTarget] = useState<number>()
  const [searchVisit, setSearchVisit] = useState(0)
  const [activeRun, setRun] = useState<Run | undefined>(() => draft(p.lang, owner)?.run)
  const [attempt, setAttempt] = useState(0)
  const [modal, setModal] = useState<'profile' | 'settings' | null>(null)
  const [setup, setSetup] = useState<Run>()
  const preferenceKey = 'avtolearn.test.' + (owner ?? 'guest') + '.' + p.lang
  const [drawer, setDrawer] = useState(false)
  const narrow = p.collapsed ?? false
  const [data, setData] = useState<Catalog>()
  // A history entry can outlive the catalog that started its full-bank session.
  const run = useMemo(
    () => activeRun?.fullBank && data && !activeRun.replay ? { ...activeRun, ids: data.ids } : activeRun,
    [activeRun, data],
  )
  const [bank, setBank] = useState<Bank>()
  const [error, setError] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const retryLoad = () => {
    setError(false)
    setModal(null)
    setLoadAttempt((n) => n + 1)
  }

  const t = translate(p.lang)
  const [listReturn, setListReturn] = useState<Run['listOrigin']>()
  const [topicReturn, setTopicReturn] = useState<Run['topicOrigin']>()
  const [ticketReturn, setTicketReturn] = useState<Run['origin']>()
  const dialog = useRef<HTMLDialogElement>(null)
  const focusGoal = useRef(false)
  const restoreLanguageFocus = useRef(false)
  useEffect(() => {
    document.documentElement.dataset.theme = p.dark ? 'dark' : 'light'
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', p.dark ? '#011627' : '#ffffff')
    document.documentElement.lang = p.lang
  }, [p])
  useEffect(() => {
    if (modal) {
      dialog.current?.showModal()
      if (focusGoal.current) dialog.current?.querySelector<HTMLInputElement>('#dailyCount')?.focus()
      focusGoal.current = false
    } else dialog.current?.close()
  }, [modal])
  useEffect(() => {
    if (bank && restoreLanguageFocus.current) {
      document.querySelector<HTMLButtonElement>('.tools .lang')?.focus({ preventScroll: true })
      restoreLanguageFocus.current = false
    }
  }, [bank])
  useEffect(() => {
    if (login || data) return
    let active = true
    read<Catalog>('index')
      .then((value) => {
        if (active) setData(value)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [login, data, loadAttempt])
  useEffect(() => {
    if (login) return
    let active = true
    setBank(undefined)
    read<Bank>(p.lang)
      .then((value) => {
        if (active) setBank(value)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [p.lang, login, loadAttempt])
  const route = useCallback(() => {
    migrateBookmark()
    setSetup(undefined)
    if (owner && atLogin()) history.replaceState(null, '', '/home')
    setModal(null)
    setLogin(!owner && atLogin())
    setTopicReturn(undefined)
    setListReturn(undefined)
    setTicketReturn(undefined)
    setPage(currentPage())
    setDrawer(false)
    setGroup(0)
    setLibraryTarget(undefined)
    setRun(draft(p.lang, owner)?.run)
    setAttempt((a) => a + 1)
    window.scrollTo(0, 0)
  }, [owner, p.lang])
  function switchAccess(path: '/login' | '/home') {
    history.pushState(null, '', path)
    route()
  }
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') setDrawer(false)
    }
    window.addEventListener('popstate', route)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('popstate', route)
      window.removeEventListener('keydown', esc)
    }
  }, [route])
  function go(next: Page, id = 0) {
    setLibraryTarget(undefined)
    setTopicReturn(undefined)
    setListReturn(undefined)
    setTicketReturn(undefined)
    if (next !== page) history.pushState(null, '', '/' + next)
    setGroup(id)
    setPage(next)
    setDrawer(false)
    window.scrollTo(0, 0)
  }
  function selectResult(item: Destination) {
    if (item.page === 'tickets') {
      setSetup({ mode: 'tickets', ticket: item.ticket.id, ids: item.ticket.ids })
    } else if (item.page === 'bank') {
      start({ mode: 'bank', ids: [item.id] })
    } else {
      go(item.page)
      // Reset existing filters even when searching from the destination page itself.
      setSearchVisit((n) => n + 1)
      if (item.page === 'topics') {
        setTopicReturn({
          selected: item.key,
          expanded: item.key,
          section: item.section,
          query: t(item.key),
          shuffle: false,
          scroll: 0,
        })
      } else setLibraryTarget(item.id)
    }
  }
  function change(update: Partial<Profile>) {
    if (!login && update.lang && update.lang !== p.lang) restoreLanguageFocus.current = true
    setP((old) => ({ ...old, ...update }))
    setModal(null)
  }
  const onSavePractice = useCallback((value: Draft) => setP((old) => savePractice(old, value)), [setP])
  function start(value: Run, resumed?: Draft) {
    if (resumed) history.replaceState({ learner: owner, avtoDraft: { ...resumed, run: value } }, '')
    setModal(null)
    setSetup(undefined)
    if (value.mode === 'tickets' && !resumed && !value.replay)
      setRun({ ...value, ids: sample(value.ids, value.ids.length) })
    else if (resumed || value.options) setRun(value)
    else {
      const { shuffleAnswers } = readOptions(preferenceKey, p.lang).options
      setRun({ ...value, options: { language: p.lang, timed: false, shuffleAnswers } })
    }
    window.scrollTo(0, 0)
  }
  if (login)
    return (
      <Login
        lang={p.lang}
        dark={p.dark}
        onLanguage={(lang) => change({ lang })}
        onTheme={() => change({ dark: !p.dark })}
        enter={() => switchAccess('/home')}
      />
    )
  if (error)
    return (
      <main className="result">
        {t('error')}{' '}
        <button className="primary" onClick={retryLoad}>
          {t('retry')}
        </button>
      </main>
    )
  const warning =
    status === 'storage' && !owner ? (
      <p role="alert">{t('storage')}</p>
    ) : status === 'offline' || status === 'rejected' || status === 'storage' ? (
      <p role="alert">
        {t(status === 'offline' ? 'cloudOffline' : status === 'storage' ? 'storage' : 'cloudRejected')}{' '}
        <button className="text" onClick={learner.retry}>
          {t('retry')}
        </button>
      </p>
    ) : learner.recoveryWarning ? (
      <p role="alert">{t('recoveryWarning')}</p>
    ) : null
  function toggleQuestion(id: number) {
    change({
      saved: p.saved.includes(id) ? p.saved.filter((x) => x !== id) : [id, ...p.saved],
    })
  }
  if (run && (!data || !bank)) return <Loading key={loadAttempt} t={t} mode="brand" retry={retryLoad} />
  if (data && bank && run && run.ids.every((id) => bank.items[id]))
    return (
      <main className="focus" data-mode={run.mode}>
        {warning}
        <Quiz
          returnPage={page}
          owner={owner}
          key={attempt}
          run={run}
          bank={bank}
          dark={p.dark}
          onTheme={() => change({ dark: !p.dark })}
          lang={p.lang}
          saved={p.saved}
          toggle={toggleQuestion}
          onExit={() => {
            clearDraft()
            setListReturn(run.listOrigin)
            setTopicReturn(run.topicOrigin)
            setTicketReturn(run.origin)
            setRun(undefined)
          }}
          onSavePractice={onSavePractice}
          onEvaluate={(id, correct) => setP((old) => evaluatePractice(old, id, correct))}
          onFinish={(answers, snapshot) => {
            clearDraft()
            setP((old) => record(old, run, answers, snapshot))
          }}
          retry={() => {
            setAttempt((a) => a + 1)
            if (run.mode === 'tickets') start(run)
            if (run.mode === 'exam' || run.mode === 'random')
              start({
                ...run,
                ids:
                  run.mode === 'exam'
                    ? sampleExam(data.ids, p.attempts, run.ids.length)
                    : sample(data.ids, run.ids.length, run.options?.shuffleQuestions),
              })
          }}
        />
      </main>
    )
  return (
    <div className={`app ${drawer ? 'show' : ''} ${narrow ? 'narrow' : ''}`}>
      {drawer && <button className="scrim" aria-label={t('close')} onClick={() => setDrawer(false)} />}
      <aside id="sidebar" ref={autoHideScrollbar}>
        <button
          aria-label={'AvtoLearn · ' + t('home')}
          title={t('home')}
          className="brand"
          onClick={() => go('home')}
        >
          <span />
          AvtoLearn
        </button>
        <nav aria-label={t('menu')}>
          {pages.map((key) => {
            const Icon = nav[key]
            const count = key === 'mistakes' ? mistakes(p).length : key === 'saved' ? p.saved.length : 0
            const navText = t(key === 'topics' ? 'topicsNav' : key)
            const label = count ? navText + ' · ' + quantity(count, t) : navText
            return (
              <div key={key}>
                {key === 'tickets' && <div className="navLabel">{t('learning')}</div>}
                {key === 'autodrome' && (
                  <>
                    <div className="navLabel">{t('driving')}</div>
                    <SimulatorLink t={t} onOpen={() => setDrawer(false)} />
                  </>
                )}
                {key === 'signs' && <div className="navLabel">{t('materials')}</div>}
                <button
                  title={key === 'topics' ? t(key) : label}
                  aria-label={label}
                  aria-current={page === key ? 'page' : undefined}
                  onClick={() => go(key)}
                >
                  <Icon />
                  <span className={key === 'autodrome' ? 'trackLabel' : undefined}>{navText}</span>
                  {count > 0 && (
                    <span className="navCount" data-kind={key}>
                      {count}
                    </span>
                  )}
                </button>
              </div>
            )
          })}
        </nav>
        <div className="sidebarFooter">
          <button
            title={t('settings')}
            aria-label={t('settings')}
            aria-haspopup="dialog"
            onClick={() => {
              setDrawer(false)
              setModal('settings')
            }}
          >
            <Settings />
            <span>{t('settings')}</span>
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header>
          <div className="row">
            <button
              className="icon desktop"
              aria-label={t(narrow ? 'expandNav' : 'collapseNav')}
              title={t(narrow ? 'expandNav' : 'collapseNav')}
              aria-controls="sidebar"
              aria-expanded={!narrow}
              onClick={() => change({ collapsed: !narrow })}
            >
              <PanelLeft />
            </button>
            <button
              className="icon mobile"
              aria-controls="sidebar"
              aria-expanded={drawer}
              aria-label={t('menu')}
              onClick={() => setDrawer(true)}
            >
              <Menu />
            </button>
            <strong>{t(page)}</strong>
          </div>
          {data && bank && (
            <GlobalSearch
              key={p.lang}
              data={data}
              bank={bank}
              t={t}
              lang={p.lang}
              owner={owner}
              select={selectResult}
            />
          )}
          <AccountTools
            p={p}
            t={t}
            learner={learner}
            change={change}
            edit={setModal}
            progress={() => go('progress')}
            signIn={() => switchAccess('/login')}
          />
        </header>
        <main key={page + searchVisit} className={data && bank ? 'pageReady' : undefined}>
          {warning}
          {!data || !bank ? (
            <Loading
              key={loadAttempt}
              t={t}
              mode={page === 'home' ? 'dashboard' : 'list'}
              retry={retryLoad}
            />
          ) : page === 'home' ? (
            <Home
              owner={owner}
              openTicket={(ticket) => selectResult({ page: 'tickets', ticket })}
              resume={(draft) =>
                start({ ...draft.run, listOrigin: undefined, topicOrigin: undefined }, draft)
              }
              editGoal={() => {
                focusGoal.current = true
                setModal('settings')
              }}
              p={p}
              t={t}
              data={data}
              go={go}
              exam={() => setSetup({ mode: 'exam', ids: sampleExam(data.ids, p.attempts) })}
            />
          ) : page === 'mixed-tests' ? (
            <MixedTests
              key={preferenceKey}
              preferenceKey={preferenceKey}
              p={p}
              t={t}
              catalog={data.ids}
              go={go}
              start={start}
            />
          ) : page === 'progress' ? (
            <Results
              go={go}
              run={start}
              p={p}
              t={t}
              ids={data.ids}
              start={() => setSetup({ mode: 'exam', ids: sampleExam(data.ids, p.attempts) })}
            />
          ) : page === 'topics' ? (
            <Topics
              key={preferenceKey}
              preferenceKey={preferenceKey}
              origin={topicReturn}
              t={t}
              profile={p}
              start={start}
            />
          ) : page === 'autodrome' ? (
            <Autodrome t={t} />
          ) : page === 'tickets' ? (
            <Tickets
              t={t}
              bank={bank}
              origin={ticketReturn}
              tickets={data.tickets}
              profile={p}
              start={setSetup}
              resetTickets={() => {
                setTicketReturn(undefined)
                change({ ticketResults: {} })
              }}
              save={(savedTickets) => change({ savedTickets })}
            />
          ) : page === 'bank' || page === 'mistakes' || page === 'saved' ? (
            <QuestionList
              goBank={() => go('bank')}
              page={page}
              t={t}
              bank={bank}
              catalog={data.ids}
              profile={p}
              start={start}
              toggle={toggleQuestion}
              origin={listReturn}
              reset={() => {
                setTopicReturn(undefined)
                setListReturn(undefined)
                change({ mistakeIds: [] })
              }}
            />
          ) : (
            <Library
              reading={p.reading ?? blankReading}
              setReading={(fn) =>
                setP((old) => ({
                  ...old,
                  reading: fn(old.reading ?? blankReading),
                }))
              }
              lang={p.lang}
              key={page + group}
              t={t}
              page={page}
              data={data}
              group={group}
              initialId={libraryTarget}
              setGroup={(id) => go('signs', id)}
            />
          )}
        </main>
        <nav className="dock" aria-label={t('menu')}>
          {(['home', 'tickets', 'signs', 'progress'] as const).map((key) => {
            const Icon = nav[key]
            return (
              <button key={key} aria-current={page === key ? 'page' : undefined} onClick={() => go(key)}>
                <Icon />
                {t(key)}
              </button>
            )
          })}
        </nav>
      </div>
      {setup && data && (
        <TestSetup
          run={setup}
          lang={p.lang}
          t={t}
          preferenceKey={preferenceKey}
          close={() => setSetup(undefined)}
          begin={(options) => start({ ...setup, options })}
        />
      )}
      <dialog
        ref={dialog}
        aria-labelledby="dialogTitle"
        className={modal === 'settings' || modal === 'profile' ? 'preferenceDialog' : undefined}
        onCancel={() => setModal(null)}
        onClick={(e) => {
          if (e.target === dialog.current) setModal(null)
        }}
      >
        <div className="dialog">
          <div className="between">
            <h2 id="dialogTitle">{modal && t(modal)}</h2>
            <button className="icon" aria-label={t('close')} onClick={() => setModal(null)}>
              <X />
            </button>
          </div>
          {!data && modal && <Loading key={loadAttempt} t={t} mode="list" retry={retryLoad} />}
          {data && (modal === 'profile' || modal === 'settings') && (
            <Preferences
              key={modal}
              p={p}
              t={t}
              profile={modal === 'profile'}
              email={learner.user?.email}
              change={change}
              max={data.ids.length}
              cancel={() => setModal(null)}
            />
          )}
        </div>
      </dialog>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <Account>{(learner) => <App key={learner.user?.id ?? 'guest'} learner={learner} />}</Account>,
)

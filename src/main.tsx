import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  House,
  Files,
  LibraryBig,
  ListChecks,
  Bookmark,
  TriangleAlert,
  ChartNoAxesCombined,
  CircleAlert,
  ReceiptText,
  CircleUserRound,
  Moon,
  Sun,
  Globe2,
  ChevronDown,
  Menu,
  X,
  Check,
  PanelLeft,
  Settings,
} from 'lucide-react'
import { Home } from './Home'
import { Results } from './Results'
import { QuestionList } from './QuestionList'
import { Tickets } from './Tickets'
import { Library } from './Library'
import { Quiz } from './Quiz'
import { sample, read, type Bank, type Catalog, type Language } from './catalog'
import { languages, translate, quantity } from './i18n'
import {
  evaluatePractice,
  initial,
  storageKey,
  record,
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

const nav = {
  home: House,
  tickets: Files,
  bank: ListChecks,
  mistakes: CircleAlert,
  saved: Bookmark,
  progress: ChartNoAxesCombined,
  signs: TriangleAlert,
  lessons: LibraryBig,
  penalties: ReceiptText,
}
const pages = Object.keys(nav) as Page[]

const currentPage = () => pages.find((v) => location.hash === '#/' + v) ?? 'home'

function App() {
  const [p, setP] = useState(initial)
  const [page, setPage] = useState<Page>(currentPage)
  const [group, setGroup] = useState(0)
  const [run, setRun] = useState<Run | undefined>(() => draft(p.lang)?.run)
  const [attempt, setAttempt] = useState(0)
  const [modal, setModal] = useState<'profile' | 'random' | 'lang' | 'settings' | null>(null)
  const [drawer, setDrawer] = useState(false)
  const narrow = p.collapsed ?? false
  const [data, setData] = useState<Catalog>()
  const [bank, setBank] = useState<Bank>()
  const [error, setError] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const t = translate(p.lang)
  const [listReturn, setListReturn] = useState<Run['listOrigin']>()
  const [ticketReturn, setTicketReturn] = useState<Run['origin']>()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    document.documentElement.dataset.theme = p.dark ? 'dark' : 'light'
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', p.dark ? '#011627' : '#ffffff')
    document.documentElement.lang = p.lang
    try {
      localStorage.setItem(storageKey, JSON.stringify(p))
    } catch {
      setStorageError(true)
    }
  }, [p])
  useEffect(() => {
    if (modal) dialog.current?.showModal()
    else dialog.current?.close()
  }, [modal])
  useEffect(() => {
    read<Catalog>('index')
      .then(setData)
      .catch(() => setError(true))
  }, [])
  useEffect(() => {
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
  }, [p.lang])
  useEffect(() => {
    function route() {
      setListReturn(undefined)
      setTicketReturn(undefined)
      setPage(currentPage())
      setDrawer(false)
      setGroup(0)
      setRun(draft(p.lang)?.run)
      setAttempt((a) => a + 1)
      window.scrollTo(0, 0)
    }
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') setDrawer(false)
    }
    window.addEventListener('popstate', route)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('popstate', route)
      window.removeEventListener('keydown', esc)
    }
  }, [p.lang])
  function go(next: Page, id = 0) {
    setListReturn(undefined)
    setTicketReturn(undefined)
    if (next !== page) history.pushState(null, '', '#/' + next)
    setGroup(id)
    setPage(next)
    setDrawer(false)
    window.scrollTo(0, 0)
  }
  function change(update: Partial<Profile>) {
    setP((old) => ({ ...old, ...update }))
    setModal(null)
  }
  function start(value: Run) {
    setModal(null)
    setRun(value)
    window.scrollTo(0, 0)
  }
  if (error)
    return (
      <main className="result">
        {t('error')}{' '}
        <button className="primary" onClick={() => location.reload()}>
          {t('retry')}
        </button>
      </main>
    )
  if (!data || !bank)
    return (
      <main className="result" role="status">
        {t('loading')}
      </main>
    )
  const warning = storageError && <p role="alert">{t('storage')}</p>
  function toggleQuestion(id: number) {
    change({ saved: p.saved.includes(id) ? p.saved.filter((x) => x !== id) : [id, ...p.saved] })
  }
  if (run && run.ids.every((id) => bank.items[id]))
    return (
      <main className="focus">
        {warning}
        <Quiz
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
            setTicketReturn(run.origin)
            setRun(undefined)
          }}
          onEvaluate={(id, correct) => setP((old) => evaluatePractice(old, id, correct))}
          onFinish={(answers) => {
            clearDraft()
            setP((old) => record(old, run, answers))
          }}
          retry={() => {
            setAttempt((a) => a + 1)
            if (run.mode === 'exam' || run.mode === 'random')
              start({ ...run, ids: sample(data.ids, run.ids.length) })
          }}
        />
      </main>
    )
  return (
    <div className={`app ${drawer ? 'show' : ''} ${narrow ? 'narrow' : ''}`}>
      {drawer && <button className="scrim" aria-label={t('close')} onClick={() => setDrawer(false)} />}
      <aside id="sidebar">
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
            const count = key === 'mistakes' ? p.mistakeIds.length : key === 'saved' ? p.saved.length : 0
            const label = count ? t(key) + ' · ' + quantity(count, t) : t(key)
            return (
              <div key={key}>
                {key === 'tickets' && <div className="navLabel">{t('learning')}</div>}
                {key === 'signs' && <div className="navLabel">{t('materials')}</div>}
                <button
                  title={label}
                  aria-label={label}
                  aria-current={page === key ? 'page' : undefined}
                  onClick={() => go(key)}
                >
                  <Icon />
                  <span>{t(key)}</span>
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
          <div className="row tools">
            <button className="lang" aria-label={t('lang')} onClick={() => setModal('lang')}>
              <Globe2 />
              {p.lang === 'ru' ? 'RU' : p.lang === 'uz' ? 'UZ' : 'ЎЗ'}
              <ChevronDown size={14} />
            </button>
            <button className="icon" aria-label={t('theme')} onClick={() => change({ dark: !p.dark })}>
              {p.dark ? <Sun /> : <Moon />}
            </button>
            <button className="profile" aria-label={t('profile')} onClick={() => setModal('profile')}>
              <span>{p.name ? p.name[0].toUpperCase() : <CircleUserRound />}</span>
              <b>{p.name || t('guest')}</b>
              <ChevronDown size={15} />
            </button>
          </div>
        </header>
        <main key={page}>
          {warning}
          {page === 'home' ? (
            <Home
              editGoal={() => setModal('profile')}
              p={p}
              t={t}
              data={data}
              go={go}
              exam={() => start({ mode: 'exam', ids: sample(data.ids, 20) })}
              random={() => setModal('random')}
            />
          ) : page === 'progress' ? (
            <Results
              p={p}
              t={t}
              ids={data.ids}
              start={() => start({ mode: 'exam', ids: sample(data.ids, 20) })}
            />
          ) : page === 'tickets' ? (
            <Tickets
              t={t}
              bank={bank}
              origin={ticketReturn}
              tickets={data.tickets}
              profile={p}
              start={start}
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
                setListReturn(undefined)
                change({ mistakeIds: [] })
              }}
            />
          ) : (
            <Library
              key={page + group}
              t={t}
              page={page}
              data={data}
              group={group}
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
      <dialog
        ref={dialog}
        onCancel={() => setModal(null)}
        onClick={(e) => {
          if (e.target === dialog.current) setModal(null)
        }}
      >
        <div className="dialog">
          <div className="between">
            <h2>{modal && t(modal)}</h2>
            <button className="icon" aria-label={t('close')} onClick={() => setModal(null)}>
              <X />
            </button>
          </div>
          {modal === 'lang' &&
            (Object.keys(languages) as Language[]).map((lang) => (
              <button className="choice" onClick={() => change({ lang })} key={lang}>
                {languages[lang]}
                {lang === p.lang && <Check />}
              </button>
            ))}
          {modal === 'random' && (
            <>
              <p>{t('choose')}</p>
              {[10, 20, 50].map((n) => (
                <button
                  className="choice"
                  key={n}
                  onClick={() => start({ mode: 'random', ids: sample(data.ids, n) })}
                >
                  {quantity(n, t)}
                </button>
              ))}
            </>
          )}
          {(modal === 'profile' || modal === 'settings') && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const values = new FormData(e.currentTarget)
                change({
                  name: String(values.get('name')).trim(),
                  goal: Number(values.get('goal')),
                  ...(modal === 'settings'
                    ? { lang: values.get('lang') as Language, dark: values.has('dark') }
                    : {}),
                })
              }}
            >
              <p>{t('local')}</p>
              {modal === 'settings' && (
                <>
                  <label>
                    {t('lang')}
                    <select name="lang" defaultValue={p.lang}>
                      {Object.entries(languages).map(([code, name]) => (
                        <option key={code} value={code}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="nightSetting">
                    <Moon />
                    {t('nightSetting')}
                    <input type="checkbox" name="dark" defaultChecked={p.dark} />
                  </label>
                </>
              )}
              <label>
                {t('name')}
                <input name="name" maxLength={28} defaultValue={p.name} placeholder={t('guest')} />
              </label>
              <label>
                {t('target')}
                <input
                  name="goal"
                  type="number"
                  min={1}
                  max={data.ids.length}
                  required
                  defaultValue={p.goal}
                />
              </label>
              <button className="primary">{t('apply')}</button>
            </form>
          )}
        </div>
      </dialog>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Files,
  History,
  Layers,
  ListChecks,
  ReceiptText,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react'
import { media, type Bank, type Catalog, type Language, type Lesson } from './catalog'
import type { Text } from './i18n'
import { buildIndex, findMatches, matchRange, normalizeSearch, type SearchItem } from './search'
import './globalSearch.css'

declare const __LESSON_TITLES__: Pick<Lesson, 'id' | 'title'>[]
const icons = {
  tickets: Files,
  topics: Layers,
  bank: ListChecks,
  signs: TriangleAlert,
  lessons: BookOpen,
  penalties: ReceiptText,
}

type Props = {
  data: Catalog
  bank: Bank
  lang: Language
  t: Text
  owner?: string
  select: (item: SearchItem) => void
}

function readRecent(key: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(value)) return value.filter((q) => typeof q === 'string').slice(0, 5)
  } catch {
    /* Search also works without storage. */
  }
  return []
}

function Highlight({ item, term }: { item: SearchItem; term: string }) {
  const range = matchRange(item, term)
  if (!range) return item.title
  const [start, end] = range
  return (
    <>
      {item.title.slice(0, start)}
      <mark>{item.title.slice(start, end)}</mark>
      {item.title.slice(end)}
    </>
  )
}

export function GlobalSearch({ data, bank, t, lang, owner, select }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [opened, setOpened] = useState(false)
  const [query, setQuery] = useState('')
  const [limits, setLimits] = useState<Partial<Record<SearchItem['page'], number>>>({})
  const storageKey = 'avtolearn.search.' + (owner ?? 'guest') + '.' + lang
  const [recent, setRecent] = useState(() => readRecent(storageKey))
  const index = useMemo(
    () => (opened ? buildIndex(data, bank, lang, t, __LESSON_TITLES__) : []),
    [opened, data, bank, lang, t],
  )
  const term = normalizeSearch(query)
  const groups = useMemo(() => findMatches(index, term), [index, term])
  function open() {
    setOpened(true)
    if (document.activeElement === document.body) trigger.current?.focus()
    dialog.current?.showModal()
    input.current?.focus()
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'k') return
      if (document.querySelector('dialog[open], .app.show')) return
      e.preventDefault()
      open()
    }
    const close = () => dialog.current?.close()
    window.addEventListener('keydown', shortcut)
    window.addEventListener('popstate', close)
    return () => {
      window.removeEventListener('keydown', shortcut)
      window.removeEventListener('popstate', close)
    }
  }, [])
  function update(value: string) {
    setQuery(value)
    setLimits({})
    input.current?.focus()
    dialog.current?.querySelector('.findBody')?.scrollTo(0, 0)
  }
  function save(values: string[]) {
    setRecent(values)
    try {
      if (values.length) localStorage.setItem(storageKey, JSON.stringify(values))
      else localStorage.removeItem(storageKey)
    } catch {
      /* Keep changes in memory if storage is unavailable. */
    }
  }
  function choose(item: SearchItem) {
    save([query.trim(), ...recent.filter((value) => normalizeSearch(value) !== term)].slice(0, 5))
    dialog.current?.close()
    select(item)
  }
  return (
    <>
      <button
        ref={trigger}
        className="icon findTrigger"
        aria-haspopup="dialog"
        aria-label={t('globalSearch')}
        aria-keyshortcuts="Control+k Meta+k"
        onClick={open}
      >
        <Search />
        <span>{t('search')}</span>
        <kbd>Ctrl K</kbd>
      </button>
      <dialog
        className="findDialog"
        ref={dialog}
        aria-label={t('globalSearch')}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close()
        }}
        onClose={() => {
          setQuery('')
          setLimits({})
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter' && e.target === input.current && term) {
            // Do not activate the newly focused button in the destination dialog.
            e.preventDefault()
            const first = groups.values().next().value?.[0]
            if (first) choose(first)
          }
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
          e.preventDefault()
          const options = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.findBody button'))
          const i = options.indexOf(document.activeElement as HTMLButtonElement)
          const next = e.key === 'ArrowDown' ? i + 1 : i < 0 ? options.length - 1 : i - 1
          ;(options[next] ?? input.current)?.focus()
        }}
      >
        <div className="findBox">
          <div className="findField">
            <Search />
            <input
              ref={input}
              type="text"
              enterKeyHint="search"
              maxLength={100}
              autoComplete="off"
              placeholder={t('searchHint')}
              aria-label={t('globalSearch')}
              value={query}
              onChange={(e) => update(e.target.value)}
            />
            {query && (
              <button className="icon" aria-label={t('clearRecent')} onClick={() => update('')}>
                <X />
              </button>
            )}
            <button className="text" onClick={() => dialog.current?.close()}>
              {t('close')}
            </button>
          </div>
          <div className="findBody">
            {!term && recent.length > 0 && (
              <>
                <div className="findHeading">
                  {t('recentSearch')}
                  <button
                    className="text"
                    onClick={() => {
                      save([])
                      input.current?.focus()
                    }}
                  >
                    {t('clearRecent')}
                  </button>
                </div>
                {recent.map((value) => (
                  <button className="findRow" key={value} onClick={() => update(value)}>
                    <History />
                    <span>{value}</span>
                    <ArrowUpRight />
                  </button>
                ))}
              </>
            )}
            {term && !groups.size && <p role="status">{t('empty')}</p>}
            {!groups.size && (
              <>
                <div className="findHeading">{t('trySearch')}</div>
                <div className="findExamples">
                  {[String(data.tickets.at(-1)?.id ?? 1), '3.27', t('exampleSearch')].map((value) => (
                    <button key={value} onClick={() => update(value)}>
                      {value}
                    </button>
                  ))}
                </div>
              </>
            )}
            {Array.from(groups, ([page, items]) => {
              const Icon = icons[page]
              const shown = items.slice(0, limits[page] ?? 4)
              const more = Math.min(20, items.length - shown.length)
              return (
                <section key={page}>
                  <div className="findHeading">
                    {t(page)} · {items.length}
                  </div>
                  {shown.map((item) => (
                    <button
                      className="findRow"
                      key={
                        item.page === 'tickets' ? item.ticket.id : item.page === 'topics' ? item.key : item.id
                      }
                      onClick={() => choose(item)}
                    >
                      {item.image ? <img src={media(item.image)} alt="" /> : <Icon />}
                      <span lang={page === 'signs' ? 'uz' : lang}>
                        {page === 'bank' && <small>№{item.code} · </small>}
                        <Highlight item={item} term={term} />
                      </span>
                      <ChevronRight />
                    </button>
                  ))}
                  {more > 0 && (
                    <button
                      className="text findMore"
                      onClick={() => setLimits({ ...limits, [page]: shown.length + more })}
                    >
                      {t('more')} · {more}
                    </button>
                  )}
                </section>
              )
            })}
          </div>
        </div>
      </dialog>
    </>
  )
}

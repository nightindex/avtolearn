import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Bookmark, CircleCheck, CircleDashed, CircleX, Search } from 'lucide-react'
import { media, sample, type Bank } from './catalog'
import { quantity, type Text } from './i18n'
import type { Draft, ListFilter, ListOrigin, Profile, Run } from './model'
import { ResetProgress } from './ResetProgress'
import './questions.css'

type Props = {
  page: 'bank' | 'saved' | 'mistakes'
  catalog: number[]
  bank: Bank
  t: Text
  profile: Profile
  origin?: ListOrigin
  toggle: (id: number) => void
  start: (run: Run, resumed?: Draft) => void
  reset: () => void
  goBank: () => void
}
const batch = 24
const normalize = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[‘’ʻʼ`]/g, "'")
export function QuestionList({
  page,
  catalog,
  bank,
  t,
  profile,
  origin,
  toggle,
  start,
  reset,
  goBank,
}: Props) {
  const review = page === 'mistakes'
  const [query, setQuery] = useState(origin?.query ?? '')
  const defaultFilter = review ? 'wrong' : 'all'
  const [filter, setFilter] = useState<ListFilter>(
    review && origin?.filter !== 'right' ? 'wrong' : (origin?.filter ?? defaultFilter),
  )
  const [limit, setLimit] = useState(origin?.limit ?? batch)
  const root = useRef<HTMLElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const numbers = new Map(catalog.map((id, i) => [id, i + 1]))
  const saved = new Set(profile.saved)
  const ids = (review ? profile.mistakeIds : page === 'saved' ? profile.saved : catalog).filter(
    (id) => numbers.has(id) && bank.items[id],
  )
  const savedBank = profile.bankDrafts?.[profile.lang]
  const resume =
    savedBank?.run.fullBank &&
    savedBank.run.ids.length === ids.length &&
    savedBank.run.ids.every((id, i) => id === ids[i]) &&
    ids[savedBank.index] !== undefined
      ? savedBank
      : undefined
  const status = (id: number) =>
    profile.latest[id] === true ? 'right' : review || profile.latest[id] === false ? 'wrong' : 'fresh'
  const term = normalize(query)
  const number = term.match(/^[№#]?\s*(\d+)$/)?.[1]
  const matches = ids.filter((id) =>
    number ? numbers.get(id) === Number(number) : !term || normalize(bank.items[id].title).includes(term),
  )
  const counts = { all: matches.length, right: 0, wrong: 0, fresh: 0 }
  for (const id of matches) counts[status(id)]++
  const list = matches.filter((id) => filter === 'all' || status(id) === filter)
  const filters: ListFilter[] = review ? ['wrong', 'right'] : ['all', 'fresh', 'right', 'wrong']
  const labels = {
    all: t('allTickets'),
    fresh: t('untouched'),
    right: t(review ? 'corrected' : 'right'),
    wrong: t(review ? 'needsWork' : 'wrong'),
  }
  const done = ids.filter((id) => (review ? status(id) === 'right' : status(id) !== 'fresh')).length
  const percent = done === ids.length ? 100 : Math.min(99, Math.round((done * 100) / ids.length))
  const emptyGroup = review && !term && !list.length

  useLayoutEffect(() => {
    if (!origin || !root.current) return
    const rows = root.current.querySelectorAll<HTMLButtonElement>('.studyOpen')
    const target =
      origin.anchor !== undefined
        ? (root.current.querySelector<HTMLButtonElement>('[data-question="' + origin.anchor + '"]') ??
          rows[Math.min(origin.position, rows.length - 1)])
        : root.current.querySelector<HTMLButtonElement>('.studyStart:enabled')
    const focus =
      target ??
      root.current.querySelector<HTMLButtonElement>('.studyNone button') ??
      search.current ??
      root.current
    focus.focus({ preventScroll: true })
    if (target && origin.anchor !== undefined)
      window.scrollBy(0, target.getBoundingClientRect().top - origin.scroll)
    else window.scrollTo(0, origin.scroll)
    if (!target) focus.scrollIntoView({ block: 'nearest' })
  }, [origin])

  function launch(pool: number[], button?: HTMLButtonElement, position = 0) {
    const listOrigin = {
      query,
      filter,
      limit,
      position,
      anchor: button ? pool[0] : undefined,
      scroll: button ? button.getBoundingClientRect().top : window.scrollY,
    }
    start({ mode: page, ids: pool.length > 20 ? sample(pool, 20) : pool, listOrigin })
  }
  function clear() {
    setQuery('')
    setFilter(defaultFilter)
    setLimit(batch)
    window.scrollTo(0, 0)
  }
  if (!ids.length)
    return (
      <section ref={root} tabIndex={-1} className="studyEmpty panel">
        <svg className="studyRoad" viewBox="0 0 180 94" fill="none" aria-hidden="true">
          <circle cx="90" cy="46" r="45" fill="var(--wash)" />
          <path d="M7 65 47 22l29 30 35-32 53 45Z" fill="var(--track)" stroke="var(--line)" />
          <path d="M54 91C8 55 137 69 102 44c57 28-49 22-5 47Z" fill="var(--accent)" />
          <path d="M75 90C31 60 144 67 102 44" stroke="var(--paper)" strokeWidth="2" strokeDasharray="6 5" />
          <path d="M102 45V6" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
          <path d="M103 6q9-5 17 0t15 0v19q-8 5-15 0t-17 0Z" fill="var(--accent)" />
        </svg>
        <h2>{t(review ? 'noMistakes' : 'noSaved')}</h2>
        <p>{t(review ? 'reviewEmpty' : 'saveEmpty')}</p>
        <button
          className="primary"
          onClick={review ? () => start({ mode: 'bank', ids: sample(catalog, 20) }) : goBank}
        >
          {t(review ? 'startStudy' : 'bank')}
          <ArrowRight />
        </button>
      </section>
    )

  return (
    <section className="studyList" ref={root} tabIndex={-1}>
      <div className="studyOverview">
        <div className="studyMeter">
          <div>
            <strong>
              {t(review ? 'fixedAnswers' : 'done')} <b>{done}</b> / {ids.length}
            </strong>
            <b>{done > 0 && percent === 0 ? '<1' : percent}%</b>
          </div>
          <progress aria-label={t(review ? 'fixedAnswers' : 'done')} max={ids.length} value={done} />
        </div>
        {!emptyGroup && (
          <div className="studyActions">
            {page === 'bank' ? (
              <>
                <button className="text bankQuick" disabled={!list.length} onClick={() => launch(list)}>
                  {t(term || filter !== 'all' ? 'bankSelection' : 'random')} · {Math.min(list.length, 20)}
                </button>
                <button
                  className="primary studyStart bankStart"
                  onClick={() =>
                    start(
                      {
                        mode: 'bank',
                        fullBank: true,
                        ids,
                        listOrigin: { query, filter, limit, position: 0, scroll: window.scrollY },
                      },
                      resume,
                    )
                  }
                >
                  <span>
                    {t(resume ? 'bankResume' : 'bankStart')}
                    <small>
                      {resume
                        ? t('currentQuestion') + ' ' + (resume.index + 1) + ' / ' + ids.length
                        : quantity(ids.length, t)}
                    </small>
                  </span>
                  <ArrowRight />
                </button>
              </>
            ) : (
              <button className="primary studyStart" disabled={!list.length} onClick={() => launch(list)}>
                {t(review && filter === 'wrong' ? 'reviewWrong' : 'startStudy')}{' '}
                {list.length > 0 && '· ' + Math.min(list.length, 20)} <ArrowRight />
              </button>
            )}
          </div>
        )}
      </div>
      {review && (
        <div className="mistakeTools">
          <span>{t('keptMistakes')}</span>
          <ResetProgress
            scope="mistakes"
            count={ids.length}
            t={t}
            confirm={() => {
              clear()
              reset()
            }}
          />
        </div>
      )}
      <div className="studyTools">
        <label className="search">
          <Search />
          <input
            ref={search}
            type="search"
            value={query}
            aria-label={t('questionSearch')}
            placeholder={t('questionSearch')}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(batch)
              window.scrollTo(0, 0)
            }}
          />
        </label>
        <div className="studyFilters" role="group" aria-label={t('pickFilter')}>
          {filters.map((f) => (
            <button
              key={f}
              data-state={f}
              aria-pressed={f === filter}
              onClick={() => {
                setFilter(f)
                setLimit(batch)
                window.scrollTo(0, 0)
              }}
            >
              {labels[f]} <b>{counts[f]}</b>
            </button>
          ))}
        </div>
      </div>
      {emptyGroup ? (
        <div className="studyNone">
          <p role="status">{t(filter === 'wrong' ? 'allCorrected' : 'noCorrections')}</p>
          <button className="text" onClick={() => setFilter(filter === 'wrong' ? 'right' : 'wrong')}>
            {filter === 'wrong' ? labels.right : labels.wrong} <ArrowRight />
          </button>
        </div>
      ) : !list.length ? (
        <div className="studyNone">
          <p role="status">{t('empty')}</p>
          <button
            className="text"
            onClick={() => {
              clear()
              search.current?.focus()
            }}
          >
            {t('clearSearch')}
          </button>
        </div>
      ) : (
        <ul className="studyRows">
          {list.slice(0, limit).map((id, i) => {
            const q = bank.items[id]
            const state = status(id)
            const Icon = state === 'fresh' ? CircleDashed : state === 'right' ? CircleCheck : CircleX
            const marked = saved.has(id)
            return (
              <li key={id}>
                <button
                  className="studyOpen"
                  data-question={id}
                  onClick={(e) => launch([id], e.currentTarget, i)}
                >
                  <span className="studyNumber">№{numbers.get(id)}</span>
                  <span className="studyThumb">
                    {q.image ? (
                      <img loading="lazy" src={media(q.image)} alt="" />
                    ) : (
                      <span className="questionBrand" aria-hidden="true" />
                    )}
                  </span>
                  <span className="studyTitle">{q.title}</span>
                  <span className="studyState" data-state={state}>
                    <Icon />
                    {state === 'fresh' ? t('fresh') : t(state)}
                  </span>
                </button>
                <button
                  className="icon studyMark"
                  aria-label={t(marked ? 'unbookmark' : 'bookmark') + ' №' + numbers.get(id)}
                  aria-pressed={marked}
                  onClick={(e) => {
                    if (page === 'saved') {
                      const row = e.currentTarget.closest('li')
                      const next = (
                        row?.nextElementSibling ?? row?.previousElementSibling
                      )?.querySelector<HTMLButtonElement>('.studyMark')
                      if (next) next.focus({ preventScroll: true })
                      else root.current?.focus({ preventScroll: true })
                    }
                    toggle(id)
                  }}
                >
                  <Bookmark fill={marked ? 'currentColor' : 'none'} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {list.length > limit && (
        <button className="soft studyMore" onClick={() => setLimit(limit + batch)}>
          {t('more')} · {Math.min(batch, list.length - limit)}
        </button>
      )}
    </section>
  )
}

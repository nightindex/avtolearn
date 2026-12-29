import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Bookmark,
  Check,
  CircleCheck,
  CircleX,
  RotateCcw,
  Search,
  Shuffle,
  X,
} from 'lucide-react'
import { ResetProgress } from './ResetProgress'
import { quantity, ticketName, type Text } from './i18n'
import {
  ticketStatus,
  passPercent,
  type Profile,
  type Run,
  type TicketFilter,
  type TicketOrigin,
} from './model'
import { media, type Bank, type Ticket } from './catalog'
import { currentTicketResult } from './catalogProgress'
import './tickets.css'

const filters = {
  all: 'allTickets',
  fresh: 'untouched',
  passed: 'passedTickets',
  failed: 'failedTickets',
  saved: 'keepTickets',
} as const
const emptyHints = {
  saved: 'saveTicketHint',
  failed: 'noFailedTickets',
  fresh: 'noFreshTickets',
  passed: 'noTickets',
  all: 'noTickets',
} as const
type Props = {
  tickets: Ticket[]
  bank: Bank
  profile: Profile
  t: Text
  start: (run: Run) => void
  resetTickets: () => void
  save: (ids: number[]) => void
  origin?: TicketOrigin
}

export function Tickets({ tickets, bank, profile, t, start, save, resetTickets, origin }: Props) {
  const [filter, setFilter] = useState<TicketFilter>(origin?.filter ?? 'all')
  const [query, setQuery] = useState(origin?.query ?? '')
  const book = useRef<HTMLElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const saved = profile.savedTickets ?? []
  const rows = tickets.map((ticket) => {
    const result = currentTicketResult(profile, ticket)
    const status: 'fresh' | 'passed' | 'failed' = result ? ticketStatus(result.score, result.total) : 'fresh'
    return { ticket, result, status, marked: saved.includes(ticket.id) }
  })
  const tally = (items: typeof rows) => {
    const counts = { all: items.length, fresh: 0, passed: 0, failed: 0, saved: 0 }
    for (const row of items) {
      counts[row.status]++
      if (row.marked) counts.saved++
    }
    return counts
  }
  const counts = tally(rows)
  const matches = rows.filter(({ ticket }) => String(ticket.id).startsWith(query))
  const totals = query ? tally(matches) : counts
  const solved = counts.passed + counts.failed
  const allPassed = counts.all > 0 && counts.passed === counts.all
  const list = matches.filter(
    ({ status, marked }) => filter === 'all' || status === filter || (filter === 'saved' && marked),
  )
  // Keep the recommendation and random pick within the learner's current selection.
  const suggestion =
    list.find((row) => String(row.ticket.id) === query) ??
    list.find((row) => row.status === 'fresh') ??
    list.find((row) => row.status === 'failed') ??
    list[0]
  const next = suggestion?.ticket
  const image = next?.ids
    .map((id) => bank.items[id]?.image)
    .find(Boolean)
  const name = (id: number) => ticketName(id, t)

  // The quiz replaces this view. Restore the same viewport anchor even when a result changes its filter.
  useLayoutEffect(() => {
    if (!origin || !book.current) return
    const { source, top } = origin
    const root = book.current
    const cards = Array.from(root.querySelectorAll<HTMLButtonElement>('.ticketOpen'))
    const button =
      typeof source === 'number'
        ? (cards.find((el) => Number(el.dataset.id) >= source) ?? cards.at(-1))
        : root.querySelector<HTMLButtonElement>('[data-launch="' + source + '"]:enabled')
    const target = button ?? root.querySelector<HTMLButtonElement>('.ticketFilters [aria-pressed=true]')
    if (!target) return
    target.focus({ preventScroll: true })
    // A pinned recommendation can have the same top offset across many rows.
    if (source === 'next' && origin.scroll !== undefined) window.scrollTo(0, origin.scroll)
    else window.scrollBy(0, target.getBoundingClientRect().top - top)
    target.scrollIntoView({ block: 'nearest' })
  }, [origin])

  function launch(ticket: Ticket, source: TicketOrigin['source'], button: HTMLButtonElement) {
    start({
      mode: 'tickets',
      ticket: ticket.id,
      ids: ticket.ids,
      origin: { filter, query, source, top: button.getBoundingClientRect().top, scroll: window.scrollY },
    })
  }
  function toggleMark(id: number, marked: boolean, index: number) {
    if (filter === 'saved' && marked) {
      const marks = book.current?.querySelectorAll<HTMLButtonElement>('.ticketMark')
      const target =
        marks?.[index + 1] ??
        marks?.[index - 1] ??
        book.current?.querySelector<HTMLButtonElement>('.ticketFilters [aria-pressed=true]')
      target?.focus({ preventScroll: true })
    }
    save(marked ? saved.filter((item) => item !== id) : [...saved, id])
  }
  function choose(value: TicketFilter) {
    setFilter(value)
  }

  return (
    <section className="ticketBook" ref={book}>
      <div className="ticketLayout">
        <div className="ticketControls">
          <div className="ticketTools">
            <div className="ticketHeading">
              <h2>{t('selectTicket')}</h2>
              <small>
                {t('ticketGoal')} {passPercent}%
              </small>
            </div>
            <div className="ticketSearch">
              <Search />
              <input
                ref={search}
                aria-label={t('findTicket')}
                placeholder={t('findTicket')}
                inputMode="numeric"
                enterKeyHint="go"
                value={query}
                onChange={(e) =>
                  setQuery(
                    e.target.value
                      .replace(/\D/g, '')
                      .replace(/^0+(?=\d)/, '')
                      .slice(0, 5),
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setQuery('')
                  if (
                    e.key === 'Enter' &&
                    query &&
                    next &&
                    (String(next.id) === query || list.length === 1) &&
                    !e.repeat
                  ) {
                    book.current
                      ?.querySelector<HTMLButtonElement>('.ticketOpen[data-id="' + next.id + '"]')
                      ?.click()
                  }
                }}
              />
              {query && (
                <button
                  aria-label={t('clearTicketNumber')}
                  onClick={() => {
                    setQuery('')
                    search.current?.focus()
                  }}
                >
                  <X />
                </button>
              )}
            </div>
            <button
              className="drawTicket"
              data-launch="random"
              aria-label={t('drawTicket')}
              title={t('drawTicket')}
              disabled={!list.length}
              onClick={(e) =>
                launch(list[Math.floor(Math.random() * list.length)].ticket, 'random', e.currentTarget)
              }
            >
              <Shuffle />
              <span>{t('drawTicket')}</span>
            </button>
            {solved > 0 && (
              <ResetProgress
                t={t}
                scope="tickets"
                count={solved}
                confirm={() => {
                  choose('all')
                  setQuery('')
                  resetTickets()
                  search.current?.focus()
                }}
              />
            )}
          </div>
          <div className="ticketFilters" role="group" aria-label={t('tickets')}>
            {(Object.keys(filters) as TicketFilter[]).map((value) => (
              <button
                key={value}
                data-status={value}
                aria-pressed={filter === value}
                aria-label={t(filters[value]) + ' ' + totals[value]}
                title={t(filters[value])}
                onClick={() => choose(value)}
              >
                {value === 'saved' && <Bookmark fill={filter === 'saved' ? 'currentColor' : 'none'} />}
                <span>{t(filters[value])}</span>
                <b>{totals[value]}</b>
              </button>
            ))}
          </div>
        </div>
        <div className="ticketAside">
          {next && (
            <section className="nextTicket" aria-labelledby="suggestedTicket">
              {image && (
                <div className="ticketPicture">
                  <img key={image} src={media(image)} alt="" />
                </div>
              )}
              <div className="ticketDetails">
                <h2 id="suggestedTicket" aria-live="polite">
                  {name(next.id)}
                </h2>
                <div className="ticketRule">
                  <span>{quantity(next.ids.length, t)}</span>
                  <span>
                    {t('passing')}{' '}
                    <b>
                      {Math.ceil((next.ids.length * passPercent) / 100)}/{next.ids.length}
                    </b>
                  </span>
                </div>
                {suggestion.result && (
                  <div className="lastTicketResult" data-status={suggestion.status}>
                    {t(suggestion.status)}
                    {' · '}
                    {t('latestScore')}{' '}
                    <b>
                      {suggestion.result.score}/{suggestion.result.total}
                    </b>
                  </div>
                )}
                <button
                  className="primary ts-button"
                  data-launch="next"
                  aria-label={t(suggestion.result ? 'retryTicket' : 'startTicket') + ' · ' + name(next.id)}
                  onClick={(e) => launch(next, 'next', e.currentTarget)}
                >
                  {suggestion.result ? (
                    <>
                      <RotateCcw />
                      <span>{t('retryTicket')}</span>
                      <span className="shortTicketLabel">{t('retry')}</span>
                    </>
                  ) : (
                    <>
                      <span>{t('startTicket')}</span>
                      <span className="shortTicketLabel">{t('beginTicket')}</span>
                      <ArrowRight />
                    </>
                  )}
                </button>
              </div>
            </section>
          )}
          <section className="ticketMeter" aria-label={t('ticketProgress')}>
            <div className="meterHeading">
              <h2>
                {allPassed ? (
                  <>
                    <CircleCheck />
                    {t('allPassed')}
                  </>
                ) : (
                  t('solvedTickets')
                )}
              </h2>
              <span>
                <b>{solved}</b> / {counts.all}
              </span>
            </div>
            <div className="ticketScale" aria-hidden="true">
              <div data-status="passed" style={{ flex: counts.passed }} />
              <div data-status="failed" style={{ flex: counts.failed }} />
              <div style={{ flex: counts.fresh }} />
            </div>
            <div className="ticketTotals">
              {(['passed', 'failed', 'fresh'] as const).map((value) => (
                <button
                  key={value}
                  data-status={value}
                  aria-pressed={filter === value}
                  onClick={() => {
                    setQuery('')
                    choose(value === filter ? 'all' : value)
                  }}
                >
                  <i />
                  {t(value === 'fresh' ? 'remainingTickets' : filters[value])}
                  <b>{counts[value]}</b>
                </button>
              ))}
            </div>
          </section>
        </div>
        <div className="ticketIndex">
          {!list.length ? (
            <div className="ticketEmpty" role="status">
              {query ? <Search /> : filter === 'saved' ? <Bookmark /> : <CircleCheck />}
              <p>{t(query ? 'noTicketMatches' : emptyHints[filter])}</p>
              <button
                className="text"
                onClick={() => {
                  choose('all')
                  setQuery('')
                  search.current?.focus()
                }}
              >
                {t('showTickets')}
                <ArrowRight />
              </button>
            </div>
          ) : (
            <div className="tickets">
              {list.map(({ ticket, result, status, marked }, index) => {
                const percent = result ? Math.round((result.score * 100) / result.total) : 0
                const score = result
                  ? t('right') + ' ' + result.score + '/' + result.total + ' · ' + percent + '%'
                  : quantity(ticket.ids.length, t)
                return (
                  <article
                    key={ticket.id}
                    className="ticket"
                    data-status={status}
                    data-next={next?.id === ticket.id}
                  >
                    <button
                      className="ticketOpen"
                      data-id={ticket.id}
                      aria-label={[
                        name(ticket.id),
                        t(status),
                        score,
                        t(result ? 'retry' : 'beginTicket'),
                      ].join(', ')}
                      title={name(ticket.id) + ' · ' + (result ? t('latestScore') + ' · ' : '') + score}
                      onClick={(e) => launch(ticket, ticket.id, e.currentTarget)}
                    >
                      <strong>
                        <span>№</span>
                        {ticket.id}
                      </strong>
                      {result ? (
                        <span className="ticketScore">
                          {status === 'passed' ? <Check /> : <CircleX />}
                          {result.score}/{result.total}
                          <small>{percent}%</small>
                        </span>
                      ) : (
                        <span className="ticketQuantity">{quantity(ticket.ids.length, t)}</span>
                      )}
                    </button>
                    <button
                      className="ticketMark"
                      aria-pressed={marked}
                      aria-label={t(marked ? 'unbookmark' : 'bookmark') + ' · ' + name(ticket.id)}
                      title={t(marked ? 'unbookmark' : 'bookmark')}
                      onClick={() => toggleMark(ticket.id, marked, index)}
                    >
                      <Bookmark fill={marked ? 'currentColor' : 'none'} />
                    </button>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

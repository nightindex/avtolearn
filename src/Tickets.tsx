import { ResetProgress } from './ResetProgress'
import { useLayoutEffect, useRef, useState } from 'react'
import { Bookmark, ArrowRight, CircleCheck, CircleDashed, RotateCcw, Shuffle, CircleX } from 'lucide-react'
import { quantity, type Text } from './i18n'
import {
  ticketStatus,
  passPercent,
  type Profile,
  type Run,
  type TicketFilter,
  type TicketOrigin,
} from './model'
import { media, type Bank, type Ticket } from './catalog'
import './tickets.css'

const filters = {
  allTickets: 'all',
  untouched: 'fresh',
  passedTickets: 'passed',
  failedTickets: 'failed',
  keepTickets: 'saved',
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
  const book = useRef<HTMLElement>(null)
  const saved = profile.savedTickets ?? []
  const rows = tickets.map((ticket) => {
    const result = profile.ticketResults?.[ticket.id]
    const status: 'fresh' | 'passed' | 'failed' = result ? ticketStatus(result.score, result.total) : 'fresh'
    return { ticket, result, status, marked: saved.includes(ticket.id) }
  })
  const counts = { all: rows.length, fresh: 0, passed: 0, failed: 0, saved: 0 }
  for (const row of rows) {
    counts[row.status]++
    if (row.marked) counts.saved++
  }
  const solved = counts.passed + counts.failed
  const list = rows.filter(
    (row) => filter === 'all' || row.status === filter || (filter === 'saved' && row.marked),
  )
  const suggestion = rows.find((row) => row.status === 'fresh') ?? rows.find((row) => row.status === 'failed')
  const next = suggestion?.ticket
  const image = next?.ids
    .map((id) => (bank.exceptions[next.id + ':' + id] ?? bank.items[id])?.image)
    .find(Boolean)
  const name = (id: number) => t('ticket') + ' №' + id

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
    window.scrollBy(0, target.getBoundingClientRect().top - top)
    target.scrollIntoView({ block: 'nearest' })
  }, [origin])

  function launch(ticket: Ticket, source: TicketOrigin['source'], button: HTMLButtonElement) {
    start({
      mode: 'tickets',
      ticket: ticket.id,
      ids: ticket.ids,
      origin: { filter, source, top: button.getBoundingClientRect().top },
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
  return (
    <section className="ticketBook" ref={book}>
      <div className="ticketOverview">
        <div className="ticketMeter">
          <div className="meterHeading">
            <h2>{t('solvedTickets')}</h2>
            <span className="ts-title">
              <b>{solved}</b> / {counts.all}
            </span>
          </div>
          <div className="ticketScale" role="group" aria-label={t('ticketProgress')}>
            {(['passed', 'failed', 'fresh'] as const).map((value) => {
              const label =
                t(value === 'passed' ? 'passedTickets' : value === 'failed' ? 'failedTickets' : 'untouched') +
                ' ' +
                counts[value]
              return (
                counts[value] > 0 && (
                  <button
                    key={value}
                    data-status={value}
                    style={{ flex: counts[value] }}
                    aria-label={label}
                    title={label}
                    aria-pressed={filter === value}
                    onClick={() => setFilter(filter === value ? 'all' : value)}
                  />
                )
              )
            })}
          </div>
          <div className="ticketTotals">
            {(['passed', 'failed', 'fresh'] as const).map((value) => (
              <button
                key={value}
                data-status={value}
                onClick={() => setFilter(filter === value ? 'all' : value)}
                aria-pressed={filter === value}
              >
                <i />
                {t(
                  value === 'passed'
                    ? 'passedTickets'
                    : value === 'failed'
                      ? 'failedTickets'
                      : 'remainingTickets',
                )}{' '}
                <b>{counts[value]}</b>
              </button>
            ))}
          </div>
        </div>
        {next ? (
          <div className="nextTicket">
            {image && <img src={media(image)} alt="" />}
            <div>
              <div className="nextLabel">
                <strong>{name(next.id)}</strong>
                <small>{quantity(next.ids.length, t)}</small>
              </div>
              <button
                className="primary ts-button"
                data-launch="next"
                onClick={(e) => launch(next, 'next', e.currentTarget)}
              >
                {t(suggestion.result ? 'retryTicket' : solved ? 'continueStudy' : 'firstTicket')}
                <ArrowRight />
              </button>
            </div>
          </div>
        ) : (
          <div className="nextTicket complete">
            <CircleCheck />
            {t('allPassed')}
          </div>
        )}
      </div>
      <div className="ticketBar">
        <div className="ticketFilters" role="group" aria-label={t('tickets')}>
          {(Object.keys(filters) as (keyof typeof filters)[]).map((key) => {
            const value = filters[key]
            return (
              <button
                key={key}
                data-status={value}
                aria-pressed={filter === value}
                onClick={() => setFilter(filter === value ? 'all' : value)}
              >
                {value === 'saved' && <Bookmark />}
                {t(key)} <b>{counts[value]}</b>
              </button>
            )
          })}
        </div>
        <button
          className="drawTicket"
          data-launch="random"
          disabled={!list.length}
          onClick={(e) =>
            launch(list[Math.floor(Math.random() * list.length)].ticket, 'random', e.currentTarget)
          }
        >
          <Shuffle />
          {t('drawTicket')}
        </button>
      </div>
      <div className="ticketKey">
        <span>
          {t('ticketGoal')} <b>{passPercent}%</b>
        </span>
        {solved > 0 && (
          <>
            <span>
              <i className="hit" />
              {t('right')}
            </span>
            <span>
              <i className="miss" />
              {t('wrong')}
            </span>
            <ResetProgress
              t={t}
              scope="tickets"
              count={solved}
              confirm={() => {
                setFilter('all')
                resetTickets()
              }}
            />
          </>
        )}
      </div>
      {!list.length && (
        <div className="ticketEmpty" role="status">
          <p>{filter === 'saved' ? t('saveTicketHint') : t('noTickets')}</p>
          <button className="text" onClick={() => setFilter('all')}>
            {t('showTickets')}
            <ArrowRight />
          </button>
        </div>
      )}
      <div className="tickets">
        {list.map(({ ticket, result, status, marked }, index) => {
          const StateIcon = status === 'passed' ? CircleCheck : status === 'failed' ? CircleX : CircleDashed
          return (
            <article key={ticket.id} className="ticket" data-status={status}>
              <button
                className="ticketOpen"
                data-id={ticket.id}
                onClick={(e) => launch(ticket, ticket.id, e.currentTarget)}
              >
                <span className="ticketBody">
                  <strong className="ticketTitle">{name(ticket.id)}</strong>
                  {result ? (
                    <span className="ticketScore" title={t('latestScore')}>
                      <span>
                        <b className="ts-title">{Math.round((result.score * 100) / result.total)}%</b>{' '}
                        <small>
                          {t('right')} {result.score}/{result.total}
                        </small>
                      </span>
                      <span className="scoreStrip" aria-hidden="true">
                        {Array.from({ length: result.total }, (_, i) => (
                          <i key={i} className={i < result.score ? 'hit' : 'miss'} />
                        ))}
                      </span>
                    </span>
                  ) : (
                    <small>{quantity(ticket.ids.length, t)}</small>
                  )}
                </span>
                <span className="ticketStub">
                  <span className="ticketState">
                    <StateIcon />
                    {t(status)}
                  </span>
                  <span className="ticketAction">
                    {t(result ? 'retry' : 'beginTicket')}
                    {result ? <RotateCcw /> : <ArrowRight />}
                  </span>
                </span>
              </button>
              <button
                className="ticketMark"
                aria-pressed={marked}
                aria-label={t(marked ? 'unbookmark' : 'bookmark') + ' · ' + name(ticket.id)}
                onClick={() => toggleMark(ticket.id, marked, index)}
              >
                <Bookmark fill={marked ? 'currentColor' : 'none'} />
              </button>
            </article>
          )
        })}
      </div>
    </section>
  )
}

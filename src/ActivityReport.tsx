import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { activityDay, activityOf, weekEnding } from './activity'
import type { Profile } from './model'
import type { Text } from './i18n'
import './activity.css'

const shortDate = (date: string) => date.slice(8) + '.' + date.slice(5, 7)
const longDate = (date: string) => shortDate(date) + '.' + date.slice(0, 4)

export function ActivityReport({ p, t }: { p: Profile; t: Text }) {
  const [week, setWeek] = useState(0)
  const [selected, setSelected] = useState<string>()
  const activity = activityOf(p)
  const today = activityDay(Date.now())
  const dates = Object.keys(activity).filter((date) => date <= today)
  if (!dates.length) return null

  // Skip empty weeks when paging through long breaks between study sessions.
  const end = Date.parse(today)
  const weekMs = 7 * 86400000
  const offsets = [
    ...new Set([0, ...dates.map((date) => Math.floor((end - Date.parse(date)) / weekMs))]),
  ].sort((a, b) => a - b)
  const index = Math.max(0, offsets.indexOf(week))
  const days = weekEnding(new Date(end - offsets[index] * weekMs).toISOString().slice(0, 10))
  const peak = Math.max(1, ...days.map((day) => activity[day]?.attempts ?? 0))
  const active = selected && days.includes(selected) ? selected : undefined
  const range = active ? [active] : days
  const totals = range.reduce(
    (sum, date) => {
      const item = activity[date]
      if (item) {
        sum.attempts += item.attempts
        sum.score += item.score
        sum.total += item.total
      }
      return sum
    },
    { attempts: 0, score: 0, total: 0 },
  )
  const partial = Object.values(activity).reduce((sum, d) => sum + d.attempts, 0) < p.completed

  function showWeek(i: number) {
    setWeek(offsets[i])
    setSelected(undefined)
  }
  return (
    <section className="activityReport" aria-labelledby="activityTitle">
      <div className="activityHead">
        <h2 id="activityTitle">{t('studyActivity')}</h2>
        <div className="activityDates">
          <button
            type="button"
            aria-label={t('earlierActivity')}
            disabled={index === offsets.length - 1}
            onClick={() => showWeek(index + 1)}
          >
            <ChevronLeft />
          </button>
          <span aria-live="polite">
            {shortDate(days[0])} – {longDate(days[6])}
          </span>
          <button
            type="button"
            aria-label={t('laterActivity')}
            disabled={!index}
            onClick={() => showWeek(index - 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="activityBars">
        {days.map((date) => {
          const count = activity[date]?.attempts ?? 0
          return (
            <button
              type="button"
              key={date}
              aria-pressed={date === active}
              aria-label={longDate(date) + ', ' + t('attempts') + ' ' + count}
              onClick={() => setSelected(active === date ? undefined : date)}
            >
              <span className="activityBar" style={{ height: (count * 68) / peak + 'px' }}>
                <b>{count}</b>
              </span>
              <span>
                {date.slice(8)}
                <span className="activityMonth">.{date.slice(5, 7)}</span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="activityTotals" aria-live="polite">
        {active ? (
          <span className="activityChoice">
            <b>{shortDate(active)}</b>
            <button className="text" type="button" onClick={() => setSelected(undefined)}>
              {t('wholeWeek')}
            </button>
          </span>
        ) : (
          <strong>{t('wholeWeek')}</strong>
        )}
        <span>
          {t('attempts')} <b>{totals.attempts}</b>
        </span>
        <span>
          {t('right')}{' '}
          <b>
            {totals.score} / {totals.total}
          </b>
        </span>
      </div>
      <p>
        {t('activityBasis')}
        {partial && ' ' + t('activityPartial')}
      </p>
    </section>
  )
}

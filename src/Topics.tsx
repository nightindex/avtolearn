import { useLayoutEffect, useState } from 'react'
import {
  CircleAlert,
  CircleDashed,
  ListChecks,
  Search,
  X,
  ChevronDown,
  Shuffle,
  BookOpen,
  Users,
  Ambulance,
  Bandage,
  TrafficCone,
  Route,
  CornerUpRight,
  Milestone,
  Gauge,
  ParkingSquare,
  Waypoints,
  TrainFront,
  House,
  Lightbulb,
  Truck,
  Bus,
  Wrench,
  Bike,
  ClipboardCheck,
  UserRound,
  CloudSun,
  Eye,
  Car,
  ShieldCheck,
  ParkingCircle,
  TriangleAlert,
  CircleCheck,
  CircleDot,
  Play,
} from 'lucide-react'
import { durationText, languages, quantity, type Text } from './i18n'
import { durationMinutes } from './model'
import { sample } from './catalog'
import type { Profile, Run, TopicFilter, TopicOrigin, TopicMode, Draft } from './model'
import groups from './topics.json'
import { readOptions, rememberOptions, TestFields } from './TestSetup'
import './topics.css'

const sections = [
  ['topic_rules', 'topicRulesTab'],
  ['topic_safe', 'topicSafeTab'],
  ['topic_aid', 'topicAidTab'],
] as const
const symbols = {
  topic_firstAid: Ambulance,
  topic_injuries: Bandage,
  topic_terms: BookOpen,
  topic_duties: Users,
  topic_warning: 1,
  topic_priority: 2,
  topic_prohibit: 3,
  topic_mandatory: 4,
  topic_info: 5,
  topic_service: 6,
  topic_plates: 7,
  topic_horizontal: Route,
  topic_vertical: TrafficCone,
  topic_signals: TrafficCone,
  topic_maneuver: CornerUpRight,
  topic_lanes: Milestone,
  topic_speed: Gauge,
  topic_stop: ParkingSquare,
  topic_cross: Waypoints,
  topic_rail: TrainFront,
  topic_zones: House,
  topic_lights: Lightbulb,
  topic_tow: Truck,
  topic_cargo: Bus,
  topic_tech: Wrench,
  topic_bike: Bike,
  topic_official: ClipboardCheck,
  topic_driver: UserRound,
  topic_weather: CloudSun,
  topic_vision: Eye,
  topic_control: Car,
  topic_performance: Gauge,
  topic_systems: ShieldCheck,
  topic_parking: ParkingCircle,
  topic_flow: Route,
  topic_emergency: TriangleAlert,
}
const topics = { ...groups.topic_rules, ...groups.topic_aid, ...groups.topic_safe }
const keys = Object.keys(topics) as (keyof typeof topics)[]
const all = Object.values(topics).flat()
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘ʻʼ'`]/g, '')
    .replace(/ё/g, 'е')
    .trim()

const filters = {
  all: 'topicAll',
  new: 'topicNew',
  active: 'topicActive',
  finished: 'topicFinished',
  errors: 'topicErrors',
} as const
const statusIcons = { new: CircleDashed, active: CircleDot, finished: CircleCheck }

export function Topics({
  preferenceKey,
  t,
  profile,
  start,
  origin,
}: {
  preferenceKey: string
  t: Text
  profile: Profile
  start: (run: Run, resumed?: Draft) => void
  origin?: TopicOrigin
}) {
  const { latest, lang, topicDrafts = [] } = profile
  const [options, setOptions] = useState(() => readOptions(preferenceKey, lang).options)
  const rows = keys.map((key) => {
    const ids = topics[key]
    const unanswered = ids.filter((id) => latest[id] === undefined)
    const wrong = ids.filter((id) => latest[id] === false)
    const answered = ids.length - unanswered.length
    const status = answered === 0 ? 'new' : unanswered.length ? 'active' : 'finished'
    return { key, ids, unanswered, wrong, answered, status } as const
  })
  function matches(row: (typeof rows)[number], value: TopicFilter) {
    return value === 'all' || (value === 'errors' ? row.wrong.length > 0 : row.status === value)
  }
  const [filter, setFilter] = useState<TopicFilter>(() => {
    const selected = rows.find((row) => row.key === origin?.selected)
    const previous = origin?.filter ?? 'all'
    return selected && matches(selected, previous) ? previous : 'all'
  })
  const [shuffle, setShuffle] = useState(origin?.shuffle ?? false)
  const [section, setSection] = useState<TopicOrigin['section']>(origin?.section ?? 'topic_rules')
  const [query, setQuery] = useState(origin?.query ?? '')
  const [expanded, setExpanded] = useState(origin?.expanded)
  useLayoutEffect(() => {
    if (origin) {
      document.querySelector<HTMLButtonElement>('.topicRow[data-return]')?.focus({ preventScroll: true })
      window.scrollTo(0, origin.scroll)
    }
  }, [origin])
  const score = (ids: number[]) => ids.filter((id) => latest[id]).length
  const total = score(all)
  const search = normalize(query)
  const scope = rows.filter(({ key }) =>
    search ? normalize(t(key)).includes(search) : key in groups[section],
  )
  const visible = scope.filter((row) => matches(row, filter))
  const completed = rows.filter((row) => row.status === 'finished').length
  return (
    <section className="topics">
      <div className="topicIntro">
        <h1>{t('chooseTopic')}</h1>
        <div className="topicTotal">
          <span>{t('topicProgress')}</span>
          <strong>
            {total} / {all.length}
          </strong>
        </div>
        <progress aria-label={t('topicProgress')} value={total} max={all.length} />
        <div className="topicCompleted">
          <CircleCheck />
          {t('topicCompletedCount')}{' '}
          <strong>
            {completed} / {rows.length}
          </strong>
        </div>
      </div>
      <div className="topicTools">
        <div className="topicSearch">
          <Search />
          <input
            aria-label={t('searchTopics')}
            placeholder={t('searchTopics')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuery('')
            }}
          />
          {query && (
            <button aria-label={t('clearSearch')} onClick={() => setQuery('')}>
              <X />
            </button>
          )}
        </div>
        <select
          className="topicFilter"
          aria-label={t('topicStatus')}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as TopicFilter)
            setExpanded(undefined)
          }}
        >
          {(Object.keys(filters) as TopicFilter[]).map((f) => (
            <option value={f} key={f}>
              {t(filters[f])} · {scope.filter((row) => matches(row, f)).length}
            </option>
          ))}
        </select>
        <label className="topicShuffle">
          <Shuffle />
          {t('topic_s')}
          <input
            type="checkbox"
            role="switch"
            checked={shuffle}
            onChange={(e) => setShuffle(e.target.checked)}
          />
        </label>
      </div>
      <div className="topicBook">
        <div className="topicTabs">
          {sections.map(([id, label]) => (
            <button
              key={id}
              aria-pressed={!search && id === section}
              onClick={() => {
                setSection(id)
                setQuery('')
                setExpanded(undefined)
              }}
            >
              <span className="topicLong">{t(id)}</span>
              <span className="topicShort">{t(label)}</span>
              <small>{rows.filter((row) => row.key in groups[id] && matches(row, filter)).length}</small>
            </button>
          ))}
        </div>
        {!visible.length && (
          <div className="topicEmpty">
            <p>{t('empty')}</p>
            <button
              onClick={() => {
                setQuery('')
                setFilter('all')
              }}
            >
              {t('clearSearch')}
            </button>
          </div>
        )}
        {visible.map(({ key, ids, wrong, answered, unanswered, status }) => {
          const correct = answered - wrong.length
          const Icon = symbols[key]
          const StatusIcon = statusIcons[status]
          const open = expanded === key
          const paused = options.timed
            ? []
            : topicDrafts.filter(
                (d) =>
                  d.lang === lang &&
                  d.run.topic === key &&
                  d.run.topicMode &&
                  d.run.ids.every((id) => ids.includes(id)),
              )
          const pools = { next: unanswered, all: ids, random: ids, wrong, unanswered }
          const primary: TopicMode =
            paused[0]?.run.topicMode ?? (unanswered.length ? 'next' : wrong.length ? 'wrong' : 'all')
          const modes = [
            ['all', 'bank', ListChecks],
            ['random', 'random', Shuffle],
            ['wrong', 'topicWrong', CircleAlert],
            ['unanswered', 'topicUnanswered', CircleDashed],
            ['next', 'topicNext', Play],
          ] as const
          function action(mode: TopicMode, main = false) {
            const saved = paused.find((d) => d.run.topicMode === mode)
            const [, label, Icon] = modes.find(([id]) => id === mode)!
            const pool = pools[mode]
            const count =
              saved?.run.ids.length ??
              (mode === 'next' || mode === 'random' ? Math.min(20, pool.length) : pool.length)
            function launch() {
              if (!saved) rememberOptions(preferenceKey, options)
              const set =
                saved?.run.ids ?? (shuffle || mode === 'random' ? sample(pool, count) : pool.slice(0, count))
              start(
                {
                  mode: 'topics',
                  options: saved ? saved.run.options : options,
                  topic: key,
                  topicMode: mode,
                  topicOrigin: {
                    selected: key,
                    filter,
                    section,
                    query,
                    shuffle,
                    expanded,
                    scroll: window.scrollY,
                  },
                  ids: set,
                },
                saved,
              )
            }
            const title = saved
              ? t('topicResume')
              : main && mode === 'all'
                ? t('topicReview')
                : main && mode === 'next'
                  ? correct || wrong.length
                    ? t('topicResume')
                    : t('startStudy')
                  : t(label)
            return (
              <button
                key={mode}
                className={main ? 'topicPrimary' : 'topicOption'}
                disabled={!count}
                onClick={launch}
              >
                {main ? <Play /> : <Icon />}
                <span>
                  {title}
                  <small>
                    {saved
                      ? t(label) + ' · ' + Object.keys(saved.answers).length + '/' + count
                      : quantity(count, t)}
                    {options.timed && count > 0 && ' · ' + durationText(durationMinutes(count), t)}
                  </small>
                </span>
              </button>
            )
          }
          return (
            <div key={key} className="topicEntry">
              <button
                className="topicRow"
                data-return={key === origin?.selected || undefined}
                aria-expanded={open}
                onClick={() => setExpanded(open ? undefined : key)}
              >
                <span className="topicIcon">
                  {typeof Icon === 'number' ? (
                    <img src={'/assets/road-signs/types/type-' + Icon + '.png'} alt="" />
                  ) : (
                    <Icon />
                  )}
                </span>
                <span className="topicName">
                  {t(key)}
                  {!!paused.length && (
                    <small>
                      <Play />
                      {t('topicResume')}
                    </small>
                  )}
                </span>
                <span className="topicCount">
                  {answered ? answered + ' / ' + ids.length : quantity(ids.length, t)}
                  {wrong.length > 0 && (
                    <small>
                      {t('wrong')} · {wrong.length}
                    </small>
                  )}
                </span>
                <span className="topicScore" data-status={status}>
                  <StatusIcon />
                  {t(filters[status])}
                </span>
                <ChevronDown className="topicChevron" />
              </button>
              {open && (
                <>
                  <details className="topicSetup">
                    <summary>
                      {t('quizOptions')} · {t(options.timed ? 'timedMode' : 'studyMode')} ·{' '}
                      {languages[options.language]}
                    </summary>
                    <div className="testSetup">
                      <TestFields t={t} value={options} change={setOptions} />
                      {options.timed && (
                        <div className="testRules">
                          {t('testPace')} · {t('examScoring')}
                        </div>
                      )}
                    </div>
                  </details>
                  <div className="topicSets">
                    <div className="topicPlan">
                      <div className="topicSummary">
                        <span>
                          {t('topicAnswered')} {ids.length - unanswered.length}/{ids.length}
                        </span>
                        <strong>
                          {Math.round((100 * correct) / ids.length)}% {t('topic_c').toLowerCase()}
                        </strong>
                      </div>
                      <div className="topicMeter" aria-hidden="true">
                        <i style={{ width: (correct / ids.length) * 100 + '%' }} />
                        <i style={{ width: (wrong.length / ids.length) * 100 + '%' }} />
                      </div>
                      {action(primary, true)}
                    </div>
                    <div className="topicOptions">
                      {modes.map(([mode]) =>
                        mode !== primary &&
                        (mode !== 'next' ||
                          paused.some((d) => d.run.topicMode === 'next') ||
                          unanswered.length > 20)
                          ? action(mode)
                          : null,
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

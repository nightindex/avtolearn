import { RoadSigns } from './RoadSigns'
import { Loading } from './Loading'
import { useState, useEffect, useRef } from 'react'
import DOMPurify from 'dompurify'
import {
  CircleCheck,
  ExternalLink,
  BookOpen,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  X,
  Search,
} from 'lucide-react'
import { media, read, type Catalog, type Lesson, type Language, type Fine } from './catalog'
import { languages, type Text, type Key } from './i18n'
import { type Page, type Reading } from './model'

type Props = {
  reading: Reading
  setReading: (fn: (prev: Reading) => Reading) => void
  t: Text
  lang: Language
  data: Catalog
  page: Page
  group: number
  initialId?: number
  setGroup: (id: number) => void
}
export function SignGroups({
  t,
  data,
  select,
  compact = false,
}: {
  t: Text
  data: Catalog
  select: (id: number) => void
  compact?: boolean
}) {
  const groups = data.signs.filter((s) => data.roadSigns.some((r) => r.typeId === s.id))
  return (
    <div className={compact ? 'groups compact' : 'groups'}>
      {groups.slice(0, compact ? 4 : undefined).map((g) => (
        <button key={g.id} className="panel group" onClick={() => select(g.id)}>
          <img alt="" src={media(g.image)} />
          <span>{t(('sign' + g.id) as Key)}</span>
          <ChevronRight />
        </button>
      ))}
    </div>
  )
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/['‘’ʻʼ`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
const groupNames = {
  rules: 'refRules',
  signs: 'refSigns',
  driver: 'refDriver',
  aid: 'refAid',
  moto: 'refMoto',
  law: 'refLaw',
  speed: 'refSpeed',
  road: 'refRoad',
  car: 'refCar',
  docs: 'refDocs',
  other: 'refOther',
} as const
const signLesson: Record<number, number> = { 196: 1, 855: 2, 856: 3, 857: 4, 858: 5, 859: 6, 860: 7 }
const ratesURL = 'https://gov.uz/oz/imv/news/view/190290'
const rulesURL = 'https://lex.uz/uz/docs/-5953883'
// PF–115, effective 1 September 2026. Update refDate and ratesURL with the rate.
const baseRate = 440000
const money = new Intl.NumberFormat('ru', { maximumFractionDigits: 0 })
const baseLabel = money.format(baseRate)
function fineText(p: Fine, lang: Language, t: Text) {
  const { article: a, part: b } = p
  const article =
    lang === 'ru'
      ? 'Ст. ' + a + (b ? ', ч. ' + b : '')
      : a + (lang === 'uz' ? '-modda' : '-модда') + (b ? ', ' + b + (lang === 'uz' ? '-qism' : '-қисм') : '')
  const amount =
    (p.rate === '⅓'
      ? '≈ ' + money.format(baseRate / 3)
      : p.rate
          .split('-')
          .map((x) => money.format(baseRate * Number(x)))
          .join(' – ')) +
    ' ' +
    t('refMoney')
  const note: Key | undefined = [1, 2, 14, 15, 24, 41, 46, 47].includes(p.id)
    ? 'refWarn'
    : p.group === 'speed'
      ? 'refSpeedNote'
      : [34, 42].includes(p.id)
        ? 'refLicense'
        : [36, 37].includes(p.id)
          ? 'refAlt'
          : p.id === 12
            ? 'refConfiscate'
            : undefined
  return { article, amount, note }
}
function lessonLanguages(lesson: Lesson) {
  return [languages[lesson.language], lesson.secondLanguage && languages[lesson.secondLanguage]]
    .filter(Boolean)
    .join(' / ')
}
export function Library({ reading, setReading, t, data, page, group, setGroup, lang, initialId }: Props) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [lessons, setLessons] = useState<Lesson[]>()
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [index, setIndex] = useState<number | null>(null)
  const targetFine = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!targetFine.current) return
    targetFine.current.open = true
    targetFine.current.querySelector('summary')?.focus({ preventScroll: true })
    targetFine.current.scrollIntoView({ block: 'center' })
  }, [initialId])

  const reader = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const theory = page === 'lessons'
  useEffect(() => {
    if (!theory) return
    let active = true
    read<Lesson[]>('lessons')
      .then((list) => {
        if (!active) return
        setLessons(list)
        const found = list.findIndex((lesson) => lesson.id === initialId)
        if (found >= 0) {
          setQuery('')
          setCategory('')
          setIndex(found)
        }
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [theory, retry, initialId])
  const term = normalize(query)
  const topics = lessons
    ?.map((lesson, i) => ({ lesson, num: i + 1 }))
    .filter(
      ({ lesson, num }) =>
        (!category || lesson.group === category) &&
        (String(num) === term || normalize(Object.values(lesson.title).join(' ')).includes(term)),
    )
  const current = index === null ? undefined : topics?.[index]
  useEffect(() => {
    if (!current) return
    const dlg = reader.current!
    if (!dlg.open) dlg.showModal()
    const el = dlg.querySelector('article')!
    const id = current.lesson.id
    el.scrollTop = reading.positions[id] ?? 0
    setReading((prev) => ({ ...prev, last: id }))
    let position = el.scrollTop
    let timer: number | undefined
    const persist = () =>
      setReading((prev) => ({ ...prev, positions: { ...prev.positions, [id]: position } }))
    const remember = () => {
      position = el.scrollTop
      window.clearTimeout(timer)
      timer = window.setTimeout(persist, 180)
    }
    el.addEventListener('scroll', remember)
    return () => {
      el.removeEventListener('scroll', remember)
      window.clearTimeout(timer)
      persist()
    }
  }, [current?.lesson.id])
  if (page === 'signs')
    return <RoadSigns t={t} data={data} group={group} setGroup={setGroup} initialId={initialId} />
  const fines = theory
    ? []
    : data.penalties
        .map((p) => ({ ...p, ...fineText(p, lang, t) }))
        .filter((p) => {
          if (category && category !== p.group) return false
          const text = normalize(
            [
              ...Object.values(p.title),
              ...Object.values(p.detail ?? {}),
              p.article,
              p.amount,
              p.rate,
              p.note ? t(p.note) : '',
            ].join(' '),
          )
          const compact = (s: string) =>
            s
              .replace(/[¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => '-' + c.normalize('NFKC'))
              .replace(/(\d)[.⁻–](\d)/g, '$1-$2')
              .replace(/\s/g, '')
          return text.includes(term) || compact(text).includes(compact(term))
        })
  const total = theory ? topics?.length : fines.length
  const label = t(theory ? 'findTopic' : 'findFine')
  const categories = theory
    ? (['rules', 'signs', 'driver', 'aid', 'moto', 'law'] as const)
    : (['road', 'speed', 'car', 'docs', 'other'] as const)
  const last = lessons?.find((x) => x.id === reading.last)
  const done = current && reading.done.includes(current.lesson.id)
  function clear() {
    setQuery('')
    setCategory('')
    search.current?.focus()
  }
  return (
    <section className="referenceBook">
      <div className="refIntro">
        <div>
          <h1>{t(theory ? 'refLessons' : 'refFine')}</h1>
          {theory ? <p>{t('refHelp')}</p> : <p>{t('refCaveat')}</p>}
        </div>
        {theory ? (
          <div className="refStatus">
            <strong>
              {t('readDone')} {reading.done.length} / {lessons?.length ?? '…'}
            </strong>
            <progress value={reading.done.length} max={lessons?.length || 1} aria-label={t('readDone')} />
            <a href={rulesURL} target="_blank" rel="noreferrer">
              {t('refCode')} <ExternalLink />
            </a>
          </div>
        ) : (
          <a className="refRate" href={ratesURL} target="_blank" rel="noreferrer">
            <strong>
              1 {t('refRate')} = {baseLabel} {t('refMoney')}
            </strong>
            <span>
              {t('refDate')} <ExternalLink />
            </span>
          </a>
        )}
      </div>
      {theory && last && lessons && (
        <button
          className="lastLesson"
          onClick={() => {
            clear()
            setIndex(lessons.indexOf(last))
          }}
        >
          <BookOpen />
          <span>
            <small>{t('readAgain')}</small>
            {last.title[lang]}
          </span>
          <ChevronRight />
        </button>
      )}
      <div className="refControls">
        <label className="search">
          <Search />
          <input
            ref={search}
            type="search"
            value={query}
            placeholder={label}
            aria-label={label}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select value={category} aria-label={t('refSelect')} onChange={(e) => setCategory(e.target.value)}>
          <option value="">{t('allTickets')}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {t(groupNames[c])}
            </option>
          ))}
        </select>
      </div>
      <div className="refCaption">
        <h2>
          {category
            ? t(groupNames[category as keyof typeof groupNames])
            : t(theory ? 'topicIndex' : 'fineIndex')}{' '}
          <small aria-live="polite">{total}</small>
        </h2>
        {(term || category) && (
          <button className="text" onClick={clear}>
            {t('clearSearch')}
          </button>
        )}
      </div>
      <div className="panel bookRows">
        {total === undefined && (
          <div className="bookEmpty">
            {failed ? (
              <>
                <p role="alert">{t('error')}</p>
                <button
                  className="text"
                  onClick={() => {
                    setFailed(false)
                    setRetry(retry + 1)
                  }}
                >
                  {t('retry')}
                </button>
              </>
            ) : (
              <Loading key={retry} t={t} mode="list" retry={() => setRetry(retry + 1)} />
            )}
          </div>
        )}
        {total === 0 && (
          <div className="bookEmpty">
            <p role="status">{t('empty')}</p>
            <button className="text" onClick={clear}>
              {t('clearSearch')}
            </button>
          </div>
        )}
        {theory &&
          topics?.map(({ lesson, num }, i) => (
            <button className="topicLine" key={lesson.id} onClick={() => setIndex(i)}>
              <span>
                {reading.done.includes(lesson.id) ? <CircleCheck aria-label={t('readDone')} /> : num}
              </span>
              <strong>
                {signLesson[lesson.id] && (
                  <img
                    className="lessonSign"
                    alt=""
                    src={'/assets/road-signs/types/type-' + signLesson[lesson.id] + '.png'}
                  />
                )}
                {lesson.title[lang]}
                <small>
                  {t(groupNames[lesson.group])} · {lessonLanguages(lesson)}
                </small>
              </strong>
              <ChevronRight />
            </button>
          ))}
        {fines.map((p) => (
          <details key={p.id} className="fineLine" ref={p.id === initialId ? targetFine : undefined}>
            <summary>
              <span>
                {p.title[lang]}
                <small>
                  {p.article} · {p.rate.replace('-', '–').replace('.', ',')} {t('refRate')}
                </small>
              </span>
              <b>{p.amount}</b>
              <ChevronDown />
            </summary>
            <div className="fineDetail">
              <strong>
                {p.rate.replace('-', '–').replace('.', ',')} × {baseLabel} {p.rate === '⅓' ? '≈' : '='}{' '}
                {p.amount.replace('≈ ', '')}
              </strong>
              {p.detail && <p>{p.detail[lang]}</p>}
              {p.note && <p>{t(p.note)}</p>}
              <a href={'https://lex.uz/ru/docs/97661#' + p.anchor} target="_blank" rel="noreferrer">
                {t('refArticle')} <ExternalLink />
              </a>
            </div>
          </details>
        ))}
      </div>
      <dialog
        onClose={() => setIndex(null)}
        ref={reader}
        aria-labelledby="lessonName"
        className="lessonReader"
      >
        {current && topics && index !== null && (
          <>
            <div className="readerBar">
              <b>
                {t('topic')} {current.num}
              </b>
              <button className="icon" aria-label={t('close')} onClick={() => reader.current?.close()}>
                <X />
              </button>
            </div>
            <article lang={current.lesson.language} key={current.lesson.id} tabIndex={0}>
              <h2 id="lessonName" lang={lang}>
                {current.lesson.title[lang]}
              </h2>
              <div className="refNotice" lang={lang}>
                {lessonLanguages(current.lesson)} · {t('refArchive')}{' '}
                <a href={rulesURL} target="_blank" rel="noreferrer">
                  {t('refCode')}
                </a>
              </div>
              {signLesson[current.lesson.id] && (
                <div className="lessonSigns">
                  {data.roadSigns
                    .filter(
                      (sign) =>
                        sign.typeId === signLesson[current.lesson.id] &&
                        sign.code.includes('.') &&
                        sign.image,
                    )
                    .slice(0, 4)
                    .map((sign) => (
                      <figure key={sign.id}>
                        <img src={media(sign.image)} alt={sign.title} />
                        <figcaption>{sign.code}</figcaption>
                      </figure>
                    ))}
                </div>
              )}
              <Topic lesson={current.lesson} />
            </article>
            <div className="readerBar">
              <button className="text" disabled={!index} onClick={() => setIndex(index - 1)}>
                <ChevronLeft />
                {t('back')}
              </button>
              <button
                className="readToggle"
                aria-pressed={!!done}
                onClick={() => {
                  const id = current.lesson.id
                  setReading((prev) => ({
                    ...prev,
                    done: done ? prev.done.filter((x) => x !== id) : [...prev.done, id],
                  }))
                }}
              >
                <CircleCheck />
                {t(done ? 'readDone' : 'markRead')}
              </button>
              <button
                className="text"
                disabled={index === topics.length - 1}
                onClick={() => setIndex(index + 1)}
              >
                {t('next')}
                <ChevronRight />
              </button>
            </div>
          </>
        )}
      </dialog>
    </section>
  )
}
function Topic({ lesson }: { lesson: Lesson }) {
  return lesson.blocks.map((html, i) => (
    <div
      key={i}
      dangerouslySetInnerHTML={{
        __html: DOMPurify.sanitize(html.replace(/<p>(?:&nbsp;|\s)*<\/p>/gi, ''), {
          ALLOWED_TAGS: [
            'p',
            'br',
            'strong',
            'em',
            'ol',
            'ul',
            'li',
            'b',
            'i',
            'h2',
            'h3',
            'h4',
            'table',
            'tr',
            'td',
            'th',
            'tbody',
            'thead',
          ],
          ALLOWED_ATTR: ['colspan', 'rowspan'],
        }),
      }}
    />
  ))
}

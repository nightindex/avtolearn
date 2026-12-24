import { RoadSigns } from './RoadSigns'
import { useState, useEffect, useRef } from 'react'
import DOMPurify from 'dompurify'
import { ChevronRight, ChevronDown, ChevronLeft, X, Search } from 'lucide-react'
import { media, read, type Catalog, type Lesson } from './catalog'
import { type Text, type Key } from './i18n'
import { type Page } from './model'

type Props = {
  t: Text
  data: Catalog
  page: Page
  group: number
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
export function Library({ t, data, page, group, setGroup }: Props) {
  const [query, setQuery] = useState('')
  const [lessons, setLessons] = useState<Lesson[]>()
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [index, setIndex] = useState<number | null>(null)
  const reader = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const reading = index !== null
  useEffect(() => {
    if (reading) reader.current?.showModal()
  }, [reading])
  const theory = page === 'lessons'
  useEffect(() => {
    if (theory)
      read<Lesson[]>('lessons')
        .then(setLessons)
        .catch(() => setFailed(true))
  }, [theory, retry])
  if (page === 'signs') return <RoadSigns t={t} data={data} group={group} setGroup={setGroup} />
  const term = normalize(query)
  const topics = lessons
    ?.map((lesson, i) => ({ lesson, num: i + 1 }))
    .filter(({ lesson, num }) => normalize(lesson.title).includes(term) || String(num) === term)
  const fines = theory
    ? []
    : data.penalties.filter((p) =>
        normalize([p.title, p.article, p.description, p.amount].join(' ')).includes(term),
      )
  const total = theory ? topics?.length : fines.length
  const label = t(theory ? 'findTopic' : 'findFine')
  const current = index === null ? undefined : topics?.[index]
  return (
    <section className="referenceBook">
      <div className="bookHead">
        <div>
          <h2>
            {t(theory ? 'topicIndex' : 'fineIndex')} <small aria-live="polite">{total}</small>
          </h2>
          <span className="muted">{t(theory ? 'lessonSource' : 'source')}</span>
        </div>
        <label className="search">
          <Search />
          <input
            ref={search}
            type="search"
            value={query}
            placeholder={label}
            aria-label={label}
            onChange={(e) => {
              setQuery(e.target.value)
              setIndex(null)
            }}
          />
        </label>
      </div>
      <div className="panel bookRows">
        {total === undefined && (
          <div className="bookEmpty" role="status">
            {failed ? (
              <>
                <p>{t('error')}</p>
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
              t('loading')
            )}
          </div>
        )}
        {total === 0 && (
          <div className="bookEmpty" role="status">
            <Search />
            <p>{t('empty')}</p>
            <button
              className="text"
              onClick={() => {
                setQuery('')
                search.current?.focus()
              }}
            >
              {t('clearSearch')}
            </button>
          </div>
        )}
        {topics?.map(({ lesson, num }, i) => (
          <button
            className="topicLine"
            key={lesson.id}
            onClick={() => {
              setIndex(i)
            }}
          >
            <span>{num}</span>
            <strong lang="uz">{lesson.title}</strong>
            <ChevronRight />
          </button>
        ))}
        {fines.map((p) => (
          <details key={p.id} className="fineLine" lang="uz">
            <summary>
              <span>
                {p.title}
                <small>{p.article}</small>
              </span>
              <b>{p.amount}</b>
              <ChevronDown />
            </summary>
            <p>{p.description}</p>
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
            <article lang="uz" key={current.lesson.id} tabIndex={0}>
              <h2 id="lessonName">{current.lesson.title}</h2>
              <Topic lesson={current.lesson} />
            </article>
            <div className="readerBar">
              <button className="text" disabled={!index} onClick={() => setIndex(index - 1)}>
                <ChevronLeft />
                {t('back')}
              </button>
              <span>
                {index + 1} / {topics.length}
              </span>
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

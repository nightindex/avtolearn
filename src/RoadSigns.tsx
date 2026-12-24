import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { media, type Catalog, type Sign } from './catalog'
import type { Text, Key } from './i18n'
import './signs.css'

type Props = { t: Text; data: Catalog; group: number; setGroup: (id: number) => void }
const normalize = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[‘’ʻʼ`]/g, "'")
const batch = 24

// Some source titles contain the remainder of the number after the group prefix.
function readSign(sign: Sign) {
  const parts = sign.code === String(sign.typeId) ? sign.title.match(/^(\d+(?:\.\d+)*)\.?\s+(.+)$/) : null
  const code = sign.typeId === 10 ? '' : parts ? sign.code + '.' + parts[1] : sign.code
  const title = (sign.typeId !== 10 && parts ? parts[2] : sign.title).trim()
  return { ...sign, code, title, search: normalize(title + ' ' + sign.description) }
}

function detailText(sign: Sign) {
  const description = sign.description.trim()
  const [first, ...rest] = description.split(/\r?\n/)
  const key = (text: string) => normalize(text).replace(/[\s.«»“”"']/g, '')
  return key(first) === key(sign.code + sign.title) || key(first) === key(sign.title)
    ? rest.join('\n').trim()
    : description
}

export function RoadSigns({ t, data, group, setGroup }: Props) {
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(batch)
  const [index, setIndex] = useState<number | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const items = useMemo(
    () =>
      data.roadSigns
        .map(readSign)
        .sort((a, b) => a.typeId - b.typeId || a.code.localeCompare(b.code, 'en', { numeric: true })),
    [data],
  )
  const groups = data.signs.filter((g) => items.some((s) => s.typeId === g.id))
  const label = (id: number) => t(('sign' + id) as Key)
  const term = normalize(query)
  const byCode = /^\d+[.\d]*$/.test(term)
  const list = items.filter(
    (s) =>
      (!group || s.typeId === group) &&
      (!term ||
        (byCode
          ? (s.code || String(s.typeId)) === term || s.code.startsWith(term.endsWith('.') ? term : term + '.')
          : s.search.includes(term) || normalize(label(s.typeId)).includes(term))),
  )
  const current = index === null ? undefined : list[index]
  const description = current && detailText(current)
  const overview = !group && !term
  const count = (n: number) => {
    const unit = t('signUnits')
    if (unit !== 'знаков' || (n % 100 >= 11 && n % 100 <= 14)) return n + ' ' + unit
    return n + ' ' + (n % 10 === 1 ? 'знак' : n % 10 >= 2 && n % 10 <= 4 ? 'знака' : unit)
  }
  const open = current !== undefined
  useEffect(() => {
    if (open) dialog.current?.showModal()
  }, [open])
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [index])
  function move(step: number) {
    if (index === null || index + step < 0 || index + step >= list.length) return
    setIndex(index + step)
  }
  function reset() {
    setQuery('')
    setLimit(batch)
    input.current?.focus()
    window.scrollTo(0, 0)
  }
  return (
    <section className="signBook">
      <div className="signTools">
        {group !== 0 ? (
          <button className="text" onClick={() => setGroup(0)}>
            <ArrowLeft />
            {t('all')}
          </button>
        ) : (
          <h2>{t('signGroups')}</h2>
        )}
        <label className="search">
          <Search />
          <input
            type="search"
            ref={input}
            value={query}
            placeholder={t('signSearch')}
            aria-label={t('signSearch')}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(batch)
            }}
          />
        </label>
      </div>
      {overview && (
        <div className="signGroups">
          {groups.map((g) => {
            const signs = items.filter((s) => s.typeId === g.id)
            return (
              <button key={g.id} className="signGroup" onClick={() => setGroup(g.id)}>
                <img alt="" src={media(g.image)} />
                <span>
                  <strong>{label(g.id)}</strong>
                  <small>
                    {t('signGroup')} {g.id} · {count(signs.length)}
                  </small>
                </span>
                <ChevronRight />
              </button>
            )
          })}
        </div>
      )}
      <div className="signHeading">
        <h2>
          {group ? label(group) : term ? t('signResults') : t('all')}{' '}
          <span aria-live="polite">{list.length}</span>
        </h2>
        <small>{t('source')}</small>
      </div>
      {!list.length && (
        <div className="studyNone">
          <p role="status">{t('empty')}</p>
          <button className="text" onClick={reset}>
            {t('clearSearch')}
          </button>
        </div>
      )}
      <div className="signGallery">
        {list.slice(0, limit).map((s, i) => (
          <button className="signCard" key={s.id} aria-haspopup="dialog" onClick={() => setIndex(i)}>
            <img alt="" loading="lazy" src={media(s.image)} />
            {s.code && <b>{s.code}</b>}
            <span lang="uz">{s.title}</span>
          </button>
        ))}
      </div>
      {limit < list.length && (
        <button className="soft studyMore" onClick={() => setLimit(limit + batch)}>
          {t('more')} · {Math.min(batch, list.length - limit)}
        </button>
      )}
      {current && index !== null && (
        <dialog
          className="signDialog"
          ref={dialog}
          aria-labelledby="signName"
          onClose={() => setIndex(null)}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close()
          }}
          onKeyDown={(e) => {
            if (e.target instanceof HTMLMediaElement || e.altKey || e.ctrlKey || e.metaKey) return
            if (e.key === 'ArrowLeft') move(-1)
            if (e.key === 'ArrowRight') move(1)
          }}
        >
          <div className="signDetail">
            <div className="between">
              <strong>{label(current.typeId)}</strong>
              <button
                className="icon"
                aria-label={t('close')}
                autoFocus
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </div>
            <div className="signBody" ref={body} tabIndex={0} lang="uz">
              <img className="signLarge" alt="" src={media(current.image)} />
              <h2 id="signName" aria-live="polite">
                {current.code} {current.title}
              </h2>
              {current.audio && (
                <audio key={current.audio} controls preload="none" src={media(current.audio)} />
              )}
              {description && <p>{description}</p>}
              {current.previewImages
                ?.filter((f) => f !== current.image)
                .map((f) => (
                  <img className="signExample" key={f} alt={current.title} src={media(f)} />
                ))}
              {current.video && (
                <video key={current.video} controls preload="none" src={media(current.video)} />
              )}
            </div>
            <div className="between">
              <button className="soft" disabled={!index} onClick={() => move(-1)}>
                <ChevronLeft />
                {t('back')}
              </button>
              <span>
                {index + 1} / {list.length}
              </span>
              <button className="primary" disabled={index === list.length - 1} onClick={() => move(1)}>
                {t('next')}
                <ChevronRight />
              </button>
            </div>
          </div>
        </dialog>
      )}
    </section>
  )
}

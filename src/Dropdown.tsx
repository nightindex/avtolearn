import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Globe2 } from 'lucide-react'
import { languages, translate } from './i18n'
import type { Language } from './catalog'

export function Dropdown({
  label,
  kind,
  trigger,
  children,
}: {
  label: string
  kind: 'profile' | 'lang' | 'ticketMore'
  trigger: ReactNode
  children: (close: () => void) => ReactNode
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  function close() {
    setOpen(false)
    button.current?.focus()
  }
  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    const first =
      panel.current?.querySelector<HTMLButtonElement>('button[aria-pressed=true]') ??
      panel.current?.querySelector('button')
    first?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  return (
    <div
      className="learnerDrop"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.preventDefault()
          e.stopPropagation()
          close()
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          if (!open) {
            setOpen(true)
            return
          }
          const items = Array.from(panel.current!.querySelectorAll<HTMLButtonElement>('button:enabled'))
          const i = items.indexOf(document.activeElement as HTMLButtonElement)
          items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
        }
      }}
    >
      <button
        type="button"
        className={kind}
        ref={button}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        {trigger}
        {kind !== 'ticketMore' && <ChevronDown />}
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label={label}
          className={'learnerChoices ' + kind + 'Choices'}
          ref={panel}
        >
          {children(close)}
        </div>
      )}
    </div>
  )
}

const short = { ru: 'RU', uz: 'UZ', 'uz-cyrl': 'ЎЗ' }
export function LanguageDropdown({
  lang,
  onChange,
  full = false,
}: {
  lang: Language
  onChange: (lang: Language) => void
  full?: boolean
}) {
  return (
    <Dropdown
      kind="lang"
      label={translate(lang)('lang') + ', ' + languages[lang]}
      trigger={
        full ? (
          languages[lang]
        ) : (
          <>
            <Globe2 />
            {short[lang]}
          </>
        )
      }
    >
      {(close) =>
        (Object.keys(languages) as Language[]).map((code) => (
          <button
            type="button"
            key={code}
            lang={code}
            aria-pressed={lang === code}
            onClick={() => {
              close()
              if (lang !== code) onChange(code)
            }}
          >
            {languages[code]}
            {lang === code && <Check />}
          </button>
        ))
      }
    </Dropdown>
  )
}

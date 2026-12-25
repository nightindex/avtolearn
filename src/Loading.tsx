import { useEffect, useState } from 'react'
import type { Text } from './i18n'
import './loading.css'

function useVisible() {
  const [visible, show] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => show(true), 250)
    return () => clearTimeout(timer)
  }, [])
  return visible
}

export function InlineLoader({ t }: { t: Text }) {
  const visible = useVisible()
  return (
    <span className="inlineWait" role="status" aria-label={visible ? t('loading') : undefined}>
      {visible && <span className="waitTrack" />}
    </span>
  )
}

function Rows() {
  return (
    <div className="waitRows">
      {[0, 1, 2, 3].map((i) => (
        <div key={i}>
          <span />
          <span />
        </div>
      ))}
    </div>
  )
}

type Props = {
  t: Text
  mode: 'brand' | 'dashboard' | 'list'
  profile?: boolean
  retry?: () => void
}

export function Loading({ t, mode, profile, retry }: Props) {
  const visible = useVisible()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000)
    return () => clearTimeout(timer)
  }, [])
  if (!visible) return null
  const notice = slow && (
    <div className="waitNotice">
      <div role="status">{t('slowLoad')}</div>
      <button className="text" onClick={retry ?? (() => location.reload())}>
        {t('retry')}
      </button>
    </div>
  )
  if (mode === 'brand')
    return (
      <main className="waitBrand">
        <div className="waitIdentity" role="status">
          <span className="waitWheel" aria-hidden="true" />
          <strong>AvtoLearn</strong>
          <span className="waitTrack" />
          <span>{profile ? t('loadingProgress') : t('loading')}</span>
        </div>
        {notice}
      </main>
    )
  return (
    <div className="waitContent">
      {notice}
      <div role="status" aria-label={t('loading')}>
        {mode === 'dashboard' ? (
          <div className="logbook waitHome" aria-hidden="true">
            <div className="waitHero">
              <span />
              <span />
              <span />
            </div>
            <div className="goal">
              <span />
              <span />
            </div>
            <div className="practice">
              <span />
              <Rows />
            </div>
            <div className="summary">
              <span />
              <Rows />
            </div>
          </div>
        ) : (
          <div aria-hidden="true">
            <Rows />
          </div>
        )}
      </div>
    </div>
  )
}

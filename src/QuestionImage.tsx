import { useEffect, useRef, useState } from 'react'
import { Image as ImageIcon, ImageOff, RotateCw, ZoomIn } from 'lucide-react'
import { media } from './catalog'
import type { Text } from './i18n'

export function useUpcomingImages(next?: string, following?: string) {
  const queued = useRef(new Map<string, HTMLImageElement>())
  useEffect(() => {
    // Keep overlapping requests when advancing one question, but only retain two images.
    const images = queued.current
    for (const file of images.keys()) {
      if (file !== next && file !== following) images.delete(file)
    }
    for (const file of [next, following]) {
      if (!file || images.has(file)) continue
      const image = new Image()
      image.fetchPriority = 'low'
      image.src = media(file)
      images.set(file, image)
    }
  }, [next, following])
}

type Props = { file: string; t: Text; enlarge: (src: string) => void }

export function QuestionImage({ file, t, enlarge }: Props) {
  const [src, setSrc] = useState(() => media(file))
  const [status, setStatus] = useState<'pending' | 'loading' | 'ready' | 'error'>('pending')
  const busy = status === 'pending' || status === 'loading'
  const failed = status === 'error'

  useEffect(() => {
    if (status !== 'pending') return
    const timer = window.setTimeout(() => {
      setStatus((current) => (current === 'pending' ? 'loading' : current))
    }, 200)
    return () => window.clearTimeout(timer)
  }, [status])

  function retry() {
    // Give an explicit retry a fresh URL even if the browser cached a failed response.
    setSrc(media(file) + '?retry=' + Date.now())
    setStatus('pending')
  }

  return (
    <button
      className="sceneButton scene"
      data-state={status}
      aria-busy={busy}
      disabled={busy}
      aria-label={failed ? undefined : t(busy ? 'loadingImage' : 'enlarge')}
      onClick={failed ? retry : () => enlarge(src)}
    >
      {failed ? (
        <strong className="sceneRetry" role="alert">
          <ImageOff aria-hidden="true" />
          {t('imageFailed')}
          <small>
            <RotateCw aria-hidden="true" />
            {t('retry')}
          </small>
        </strong>
      ) : (
        <img
          src={src}
          alt={t('img')}
          fetchPriority="high"
          onLoad={() => setStatus('ready')}
          onError={() => setStatus('error')}
        />
      )}
      {status === 'loading' && <ImageIcon className="sceneLoading" aria-hidden="true" />}
      {status === 'ready' && (
        <span>
          <ZoomIn />
        </span>
      )}
    </button>
  )
}

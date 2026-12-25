import { useState, useRef } from 'react'
import {
  CarFront,
  ExternalLink,
  ZoomIn,
  X,
  CircleCheck,
  Plus,
  Minus,
  Maximize,
  Motorbike,
  Truck,
  ClipboardList,
} from 'lucide-react'
import type { Text } from './i18n'
import './autodrome.css'

export function SimulatorLink({ t, onOpen }: { t: Text; onOpen?: () => void }) {
  const label = t(onOpen ? 'simulator' : 'openDrive')
  return (
    <a
      className={onOpen ? 'simLink' : 'primary simLink'}
      href="https://autodrome.vercel.app/"
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label + ' · ' + t('separateTab')}
      title={label + ' · ' + t('separateTab')}
      onClick={onOpen}
    >
      <CarFront />
      <span>{label}</span>
      <ExternalLink />
    </a>
  )
}

// Step numbers follow the printed markers on each supplied diagram.
const guides = [
  {
    label: 'B, C, D',
    icon: CarFront,
    desc: 'trackCar',
    image: 'b-c-d-main.jpg',
    steps: [
      'driveStart',
      'driveWalk',
      'trackHill',
      'driveTurns',
      'trackJunction',
      'driveSnake',
      'trackTurnBox',
      'trackTrain',
      'driveSpeed',
      'driveStop',
      'trackParking',
      'driveFinish',
    ],
  },
  {
    label: 'A',
    icon: Motorbike,
    desc: 'trackBike',
    image: 'a-category.png',
    steps: [
      'driveStart',
      'driveSnake',
      'trackLane',
      'trackBrake',
      'trackHalf',
      'trackWidth',
      'trackSlow',
      'trackEight',
      'driveFinish',
    ],
  },
  {
    label: 'BE, CE, DE',
    icon: Truck,
    desc: 'trackTrailer',
    image: 'be-ce-de.png',
    steps: ['driveStart', 'trackDock', 'trackExit', 'trackReverse', 'driveFinish'],
  },
] as const

function Guide({ guide, t }: { guide: (typeof guides)[number]; t: Text }) {
  const [errors, setErrors] = useState(false)
  const [scale, setScale] = useState(1)
  const dialog = useRef<HTMLDialogElement>(null)
  const label = (errors ? t('trackErrors') : t('autodrome')) + ' · ' + guide.label
  const src = '/assets/autodrome/' + (errors ? 'b-c-d-extra.png' : guide.image)
  function open(table: boolean) {
    setErrors(table)
    setScale(1)
    dialog.current?.showModal()
    dialog.current?.querySelector('section')?.scrollTo(0, 0)
  }
  return (
    <>
      <p className="guideHint">{t(guide.desc)}</p>
      <div className="trackLayout">
        <div className="trackMedia">
          <div className="guideSheet">
            <button
              className="guideImage"
              onClick={() => open(false)}
              aria-label={t('enlarge') + ' · ' + guide.label}
            >
              <img src={'/assets/autodrome/' + guide.image} alt={t('autodrome') + ' · ' + guide.label} />
            </button>
            <div className="guideTools">
              <button onClick={() => open(false)}>
                <ZoomIn />
                {t('enlarge')}
              </button>
              {guide.desc === 'trackCar' && (
                <button onClick={() => open(true)}>
                  <ClipboardList />
                  {t('trackErrors')}
                </button>
              )}
            </div>
          </div>
          <div className="guideCriteria">
            <h3>{t('trackAssessment')}</h3>
            <ul>
              {(['trackLines', 'trackSmooth', 'trackOrder', 'trackEnds'] as const).map((item) => (
                <li key={item}>
                  <CircleCheck />
                  {t(item)}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="guideDetails">
          <h3>
            {t('guideExercises')} <span>{guide.steps.length}</span>
          </h3>
          <ol>
            {guide.steps.map((step) => (
              <li key={step}>{t(step)}</li>
            ))}
          </ol>
        </div>
      </div>
      <dialog
        className="guideZoom"
        ref={dialog}
        aria-label={label}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close()
        }}
      >
        <div className="guideZoomBar">
          <strong>{label}</strong>
          <button
            className="icon"
            aria-label={t('guideZoomOut')}
            disabled={scale <= 1}
            onClick={() => setScale(scale - 0.5)}
          >
            <Minus />
          </button>
          <button
            className="icon"
            title={t('guideFit')}
            aria-label={t('guideFit')}
            onClick={() => setScale(1)}
          >
            <Maximize />
          </button>
          <button
            className="icon"
            aria-label={t('enlarge')}
            disabled={scale >= 5}
            onClick={() => setScale(scale + 0.5)}
          >
            <Plus />
          </button>
          <button className="icon" aria-label={t('close')} onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <section tabIndex={0} aria-label={label}>
          <img src={src} alt={label} style={{ width: scale * 100 + '%' }} />
        </section>
      </dialog>
    </>
  )
}
export function Autodrome({ t }: { t: Text }) {
  const [category, setCategory] = useState(0)
  const guide = guides[category]
  return (
    <section className="trackPage">
      <div className="trackIntro">
        <div className="guideSwitch" role="group" aria-label={t('trackCategories')}>
          {guides.map(({ label, icon: Icon }, i) => (
            <button key={label} aria-pressed={category === i} onClick={() => setCategory(i)}>
              <Icon />
              {label}
            </button>
          ))}
        </div>
        <SimulatorLink t={t} />
      </div>
      <Guide key={guide.image} guide={guide} t={t} />
      <a
        className="trackGuide"
        href="https://www.youtube.com/watch?v=l-Blp4wemQg"
        target="_blank"
        rel="noopener noreferrer"
        title={t('separateTab')}
      >
        {t('autodrome')} <ExternalLink />
      </a>
    </section>
  )
}

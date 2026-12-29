import { useState } from 'react'
import {
  CircleUserRound,
  Globe2,
  Moon,
  Sun,
  Settings,
  ChartNoAxesCombined,
  LogIn,
  LogOut,
  Pencil,
  CloudCheck,
  CloudUpload,
  CloudOff,
  Monitor,
  Minus,
  Plus,
} from 'lucide-react'
import { quantity, type Text } from './i18n'
import type { Language } from './catalog'
import { day, type Profile } from './model'
import type { Learner } from './learner'
import { Dropdown, LanguageDropdown } from './Dropdown'
import { logout } from './auth'

type Props = { p: Profile; t: Text; change: (patch: Partial<Profile>) => void }
function Avatar({ name }: { name: string }) {
  return (
    <span className="learnerAvatar" aria-hidden="true">
      {name ? Array.from(name)[0].toUpperCase() : <CircleUserRound />}
    </span>
  )
}

export function AccountTools({
  p,
  t,
  change,
  learner,
  edit,
  progress,
  signIn,
}: Props & {
  learner: Learner
  edit: (section: 'settings' | 'profile') => void
  progress: () => void
  signIn: () => void
}) {
  const email = learner.user?.email
  const name = p.name || email?.split('@')[0] || ''
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const status = learner.state.status
  const StateIcon = !learner.user
    ? Monitor
    : status === 'saved'
      ? CloudCheck
      : status === 'saving'
        ? CloudUpload
        : CloudOff
  async function exit() {
    setBusy(true)
    setFailed(false)
    try {
      if (!(await learner.flush())) {
        if (!learner.rejectedSaveOnDevice) return setFailed(true)
        if (!window.confirm(t('exitWithPending'))) return
      }
      await logout()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="row tools">
      <LanguageDropdown lang={p.lang} onChange={(lang) => change({ lang })} />
      <button className="icon headerTheme" aria-label={t('theme')} onClick={() => change({ dark: !p.dark })}>
        {p.dark ? <Sun /> : <Moon />}
      </button>
      <Dropdown
        label={t('profile')}
        kind="profile"
        trigger={
          <>
            <Avatar name={name} />
            <b>{name || t('guestMode')}</b>
          </>
        }
      >
        {(close) => (
          <>
            <div className="learnerIdentity">
              <Avatar name={name} />
              <div>
                <b>{name || t('guestMode')}</b>
                {email && <small>{email}</small>}
              </div>
            </div>
            <div className="learnerSync" role="status">
              <StateIcon />
              {t(
                !learner.user
                  ? 'local'
                  : status === 'saving'
                    ? 'cloudSaving'
                    : status === 'rejected'
                      ? 'cloudRejected'
                      : status === 'offline'
                        ? 'cloudOffline'
                        : status === 'storage'
                          ? 'storage'
                          : 'cloudReady',
              )}
            </div>
            <button
              onClick={() => {
                close()
                edit('profile')
              }}
            >
              <Pencil />
              {t('editProfile')}
            </button>
            <button
              onClick={() => {
                close()
                progress()
              }}
            >
              <ChartNoAxesCombined />
              {t('progress')}
            </button>
            <button
              onClick={() => {
                close()
                edit('settings')
              }}
            >
              <Settings />
              {t('settings')}
            </button>
            <div className="learnerAccess">
              {learner.user ? (
                <button disabled={busy} onClick={exit}>
                  <LogOut />
                  {t('signOut')}
                </button>
              ) : (
                <button
                  onClick={() => {
                    close()
                    signIn()
                  }}
                >
                  <LogIn />
                  {t('signIn')}
                </button>
              )}
              {failed && <p role="alert">{t('cloudExitError')}</p>}
            </div>
          </>
        )}
      </Dropdown>
    </div>
  )
}

export function Preferences({
  p,
  t,
  change,
  profile,
  email,
  max,
  cancel,
}: Props & {
  profile: boolean
  email?: string
  max: number
  cancel: () => void
}) {
  const [name, setName] = useState(p.name)
  const [goal, setGoal] = useState(String(p.goal))
  const [dark, setDark] = useState(p.dark)
  const [lang, setLang] = useState(p.lang)
  const today = p.daily.date === day() ? p.daily.ids.length : 0
  const count = Number(goal)
  const valid = Number.isInteger(count) && count >= 1 && count <= max
  const fallback = email?.split('@')[0] || t('guestMode')
  return (
    <form
      className="prefs"
      onSubmit={(e) => {
        e.preventDefault()
        change(profile ? { name: name.trim() } : { goal: count, dark, lang })
      }}
    >
      {profile ? (
        <>
          <div className="learnerIdentity">
            <Avatar name={name.trim() || email?.split('@')[0] || ''} />
            <div>
              <b>{name.trim() || fallback}</b>
              <small>{email || t('local')}</small>
            </div>
          </div>
          <label>
            {t('name')}
            <input
              name="name"
              autoComplete="nickname"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={28}
              placeholder={fallback}
            />
          </label>
        </>
      ) : (
        <>
          <div className="prefRow prefLanguage">
            <Globe2 />
            {t('lang')}
            <LanguageDropdown lang={lang} onChange={setLang} full />
          </div>
          <label className="prefRow">
            <Moon />
            {t('nightSetting')}
            <input
              type="checkbox"
              role="switch"
              name="dark"
              checked={dark}
              onChange={(e) => setDark(e.target.checked)}
            />
          </label>
          <div className="goalEditor">
            <div className="prefRow">
              <label htmlFor="dailyCount">{t('dailyGoalLabel')}</label>
              <div className="goalAdjust">
                <button
                  type="button"
                  disabled={count <= 1}
                  aria-label={t('lessGoal')}
                  onClick={() => setGoal(String(Math.max(1, Math.floor(count) - 1)))}
                >
                  <Minus />
                </button>
                <input
                  id="dailyCount"
                  name="goal"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={max}
                  required
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  onFocus={(e) => e.target.select()}
                />
                <button
                  type="button"
                  disabled={count >= max}
                  aria-label={t('moreGoal')}
                  onClick={() => setGoal(String(Math.min(max, Math.floor(count) + 1)))}
                >
                  <Plus />
                </button>
              </div>
            </div>
            <div className="goalPreview" aria-live="polite">
              {valid ? (
                <>
                  {t('target')}
                  <b>
                    {today} / {quantity(count, t)}
                  </b>
                </>
              ) : (
                <span>
                  {t('questions')}: 1–{max}
                </span>
              )}
            </div>
            <div className="goalTrack">
              <div
                style={{
                  width: valid ? Math.min(100, (today / count) * 100) + '%' : '0%',
                }}
              />
            </div>
          </div>
        </>
      )}
      <div className="prefsActions">
        <button type="button" onClick={cancel}>
          {t('cancel')}
        </button>
        <button className="primary" disabled={!profile && !valid}>
          {t('apply')}
        </button>
      </div>
    </form>
  )
}

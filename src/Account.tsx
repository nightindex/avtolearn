import { useEffect, useState, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase, restore, logout, minimumPasswordLength } from './auth'
import { openLearner, type Learner } from './learner'
import { ProfileError } from './profile'
import { translate } from './i18n'
import { initial, clearDraft } from './model'
import './account.css'
import { Loading } from './Loading'

export function Account({ children }: { children: (learner: Learner) => ReactNode }) {
  const [user, setUser] = useState<User | null>()
  const [learner, setLearner] = useState<Learner>()
  const [failure, setFailure] = useState<'cloudError' | 'cloudRejected' | 'linkError'>()
  const [recovery, setRecovery] = useState(false)
  const [offer, setOffer] = useState(false)
  const [busy, setBusy] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [guest] = useState(initial)
  const t = translate(learner?.state.p.lang ?? guest.lang)

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    restore()
      .then((current) => {
        if (!active) return
        const recoveryOwner = sessionStorage.getItem('avtolearn.recovery')
        if (recoveryOwner !== current?.id) sessionStorage.removeItem('avtolearn.recovery')
        setRecovery(!!current && recoveryOwner === current.id)
        setUser(current ?? null)
        const subscription = supabase?.auth.onAuthStateChange((event, session) => {
          if (event === 'SIGNED_OUT') {
            clearDraft()
            history.replaceState(null, '', '/login')
          }
          if (['SIGNED_IN', 'PASSWORD_RECOVERY', 'SIGNED_OUT', 'INITIAL_SESSION'].includes(event)) {
            if (!session || sessionStorage.getItem('avtolearn.recovery') !== session.user.id) {
              sessionStorage.removeItem('avtolearn.recovery')
              setRecovery(false)
            }
            setUser((prev) => (prev?.id === session?.user.id ? prev : (session?.user ?? null)))
          }
        }).data.subscription
        unsubscribe = () => subscription?.unsubscribe()
      })
      .catch(() => {
        if (active) setFailure('linkError')
      })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])
  useEffect(() => {
    if (user === undefined || recovery) return
    let active = true
    let stop: (() => void) | undefined
    setFailure(undefined)
    setLearner(undefined)
    setOffer(false)
    setInvalid(false)
    if (location.pathname === '/' || (user && location.pathname === '/login'))
      history.replaceState(history.state, '', (user ? '/home' : '/login') + location.search)
    openLearner(user ?? undefined, supabase)
      .then((store) => {
        if (!active) return
        stop = store.watch()
        setOffer(!!store.offer)
        setLearner(store)
      })
      .catch((error) => {
        if (active) setFailure(error instanceof ProfileError ? 'cloudRejected' : 'cloudError')
      })
    return () => {
      active = false
      stop?.()
    }
  }, [user, recovery])
  useEffect(() => {
    const profile = learner?.state.p ?? guest
    document.documentElement.lang = profile.lang
    document.documentElement.dataset.theme = profile.dark ? 'dark' : 'light'
  }, [learner, guest])
  async function exit() {
    try {
      await logout()
    } catch {
      setInvalid(true)
    }
  }
  if (!failure && !recovery && !offer && learner && learner.user?.id === user?.id) return children(learner)
  if (!failure && !recovery && (!offer || learner?.user?.id !== user?.id))
    return <Loading t={t} mode="brand" profile={!!user} />
  return (
    <main className="accountPage">
      <section className="panel">
        <div className="brand">
          <span />
          AvtoLearn
        </div>
        {failure ? (
          <>
            <p role="alert">{t(failure)}</p>
            <button className="primary" onClick={() => location.reload()}>
              {t('retry')}
            </button>
            {user && (
              <button className="soft" onClick={exit}>
                {t('signOut')}
              </button>
            )}
          </>
        ) : recovery ? (
          <form
            method="post"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!supabase || busy || !user) return
              const password = String(new FormData(e.currentTarget).get('password'))
              setBusy(true)
              try {
                const { data } = await supabase.auth.getSession()
                if (data.session?.user.id !== user.id || sessionStorage.getItem('avtolearn.recovery') !== user.id)
                  throw Error('Recovery session changed')
                const { error } = await supabase.auth.updateUser({ password })
                if (error) throw error
                sessionStorage.removeItem('avtolearn.recovery')
                setRecovery(false)
                setInvalid(false)
              } catch {
                setInvalid(true)
              } finally {
                setBusy(false)
              }
            }}
          >
            <h1>{t('authReset')}</h1>
            <label>
              {t('newPassword')}
              <input name="password" type="password" autoComplete="new-password" minLength={minimumPasswordLength} required />
              <small>{t('authShort')}</small>
            </label>
            <button disabled={busy} className="primary">
              {t('savePassword')}
            </button>
            <button type="button" className="soft" onClick={exit}>
              {t('signOut')}
            </button>
          </form>
        ) : offer && learner && (
          <>
            <h1>{t('importTitle')}</h1>
            <strong>{user?.email}</strong>
            <p>{t('importInfo')}</p>
            <button
              className="primary"
              onClick={() => {
                learner.decide(true)
                setOffer(false)
              }}
            >
              {t('importYes')}
            </button>
            <button
              className="soft"
              onClick={() => {
                learner.decide(false)
                setOffer(false)
              }}
            >
              {t('importNo')}
            </button>
          </>
        )}
        {invalid && <p role="alert">{t('authError')}</p>}
      </section>
    </main>
  )
}

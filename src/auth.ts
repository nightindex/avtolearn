import { createClient } from '@supabase/supabase-js'
import type { Language } from './catalog'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true },
      })
    : null
export const emailEnabled = import.meta.env.VITE_ENABLE_EMAIL_AUTH === 'true'
export const minimumPasswordLength = 15

export async function googleEnabled(signal: AbortSignal) {
  if (!url || !key) return false
  const response = await fetch(url.replace(/\/$/, '') + '/auth/v1/settings', {
    headers: { apikey: key },
    signal,
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('Auth settings unavailable')
  return (await response.json()).external?.google === true
}

// Keep the allowlisted Supabase callback at the root when signing in from /login.
const callback = location.origin + '/'
export type AuthRequest =
  | { action: 'login' | 'register'; email: string; password: string; lang: Language }
  | { action: 'reset'; email: string }
  | { action: 'google' }

export async function authenticate(request: AuthRequest) {
  if (!supabase) return 'unavailable'
  const { auth } = supabase
  if (request.action === 'google') {
    const { error } = await auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callback } })
    if (error) throw error
    return 'redirecting'
  }
  if (!emailEnabled) return 'unavailable'
  if (request.action === 'reset') {
    const { error } = await auth.resetPasswordForEmail(request.email, {
      redirectTo: callback + '?recovery=1',
    })
    if (error) throw error
    return 'checkEmail'
  }
  const credentials = { email: request.email, password: request.password }
  const { data, error } =
    request.action === 'register'
      ? await auth.signUp({ ...credentials, options: { emailRedirectTo: callback, data: { language: request.lang } } })
      : await auth.signInWithPassword(credentials)
  if (request.action === 'register' && (error?.code === 'email_exists' || error?.code === 'user_already_exists'))
    return 'checkEmail'
  if (error) throw error
  return data.session ? 'authenticated' : 'checkEmail'
}

// Consume the PKCE callback before choosing the initial page.
export async function restore() {
  if (!supabase) return
  const params = new URLSearchParams(location.search)
  const code = params.get('code')
  const failure = params.has('error') || location.hash.startsWith('#error=')
  if (code || failure) {
    try {
      if (!code || failure) throw Error('Invalid callback')
      const { data, error } = await supabase.auth.exchangeCodeForSession(code)
      if (error || !data.session) throw error ?? Error('No session')
      // Only the SDK's locally initiated recovery flow should open the reset form.
      sessionStorage.removeItem('avtolearn.recovery')
      if ('redirectType' in data && data.redirectType === 'recovery') {
        sessionStorage.setItem('avtolearn.recovery', data.session.user.id)
      }
    } finally {
      history.replaceState(null, '', location.pathname)
    }
  }
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session?.user
}
export async function logout() {
  if (!supabase) return
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) throw error
  sessionStorage.removeItem('avtolearn.recovery')
}

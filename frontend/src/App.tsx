import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import './style.css'
import { API_BASE_URL, API_STATUS_URL } from './config'
import { supabase } from './supabase'

type ApiStatus = {
  application: string
  status: string
  garmin_integration: string
}

type AthleteProfile = {
  id: string
  display_name: string | null
  created_at: string
  updated_at: string
}

type ConnectionState = 'checking' | 'connected' | 'disconnected'
type AuthMode = 'login' | 'register' | 'forgot' | 'reset'

const PASSWORD_RESET_REDIRECT = 'https://trainpeakassist.netlify.app'

function App() {
  const [connection, setConnection] = useState<ConnectionState>('checking')
  const [apiStatus, setApiStatus] = useState<ApiStatus | null>(null)
  const [lastChecked, setLastChecked] = useState<string | null>(null)
  const [retrying, setRetrying] = useState(false)

  const [session, setSession] = useState<Session | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authMode, setAuthMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authMessage, setAuthMessage] = useState('')
  const [authError, setAuthError] = useState('')

  const [profile, setProfile] = useState<AthleteProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileSaving, setProfileSaving] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [profileError, setProfileError] = useState('')
  const [profileMessage, setProfileMessage] = useState('')

  const checkApi = useCallback(async () => {
    if (!API_STATUS_URL.startsWith('https://')) {
      setConnection('disconnected')
      setApiStatus(null)
      setLastChecked(new Date().toLocaleTimeString())
      return
    }

    setRetrying(true)
    try {
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), 10000)
      try {
        const response = await fetch(API_STATUS_URL, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
          cache: 'no-store',
        })
        if (!response.ok) throw new Error(`API returned HTTP ${response.status}`)

        const data: ApiStatus = await response.json()
        if (
          data.application !== 'TrainPeakAssist' ||
          data.status !== 'operational'
        ) {
          throw new Error('Unexpected API response')
        }
        setApiStatus(data)
        setConnection('connected')
      } finally {
        window.clearTimeout(timeout)
      }
    } catch {
      setApiStatus(null)
      setConnection('disconnected')
    } finally {
      setLastChecked(new Date().toLocaleTimeString())
      setRetrying(false)
    }
  }, [])

  useEffect(() => {
    void checkApi()
    const interval = window.setInterval(() => void checkApi(), 60000)
    return () => window.clearInterval(interval)
  }, [checkApi])

  useEffect(() => {
    let mounted = true
    const initializeAuth = async () => {
      const { data, error } = await supabase.auth.getSession()
      if (!mounted) return
      if (error) setAuthError(error.message)
      else setSession(data.session)
      setAuthLoading(false)
    }
    void initializeAuth()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession)
      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('reset')
        setPassword('')
        setConfirmPassword('')
        setAuthMessage('Recovery link verified. Enter your new password below.')
        setAuthError('')
        return
      }
      setAuthMessage('')
      setAuthError('')
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  // Load only the signed-in user's profile. The backend derives identity
  // from the verified Supabase token; the browser does not submit a user ID.
  useEffect(() => {
    let cancelled = false

    const loadProfile = async () => {
      if (!session) {
        setProfile(null)
        setDisplayName('')
        setProfileError('')
        setProfileMessage('')
        setProfileLoading(false)
        return
      }

      if (!API_BASE_URL.startsWith('https://')) {
        setProfileError('The secure API URL is not configured.')
        setProfileLoading(false)
        return
      }

      setProfileLoading(true)
      setProfileError('')
      setProfileMessage('')
      try {
        const {
          data: { session: currentSession },
          error: sessionError,
        } = await supabase.auth.getSession()
        if (sessionError) throw sessionError
        if (!currentSession) {
          throw new Error('Your session has expired. Please sign in again.')
        }

        const response = await fetch(`${API_BASE_URL}/api/v1/me/profile`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${currentSession.access_token}`,
          },
          cache: 'no-store',
        })
        if (response.status === 401) {
          throw new Error('Your session is invalid or expired. Please sign in again.')
        }
        if (!response.ok) {
          throw new Error(`Could not load your profile (HTTP ${response.status}).`)
        }

        const data: AthleteProfile = await response.json()
        if (!cancelled) {
          setProfile(data)
          setDisplayName(data.display_name ?? '')
        }
      } catch (error) {
        if (!cancelled) {
          setProfileError(
            error instanceof Error ? error.message : 'Unable to load your profile.'
          )
        }
      } finally {
        if (!cancelled) setProfileLoading(false)
      }
    }

    void loadProfile()
    return () => {
      cancelled = true
    }
  }, [session])

  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAuthBusy(true)
    setAuthMessage('')
    setAuthError('')
    try {
      if (authMode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        })
        if (error) throw error
        if (data.session) {
          setAuthMessage('Your account has been created successfully.')
        } else {
          setAuthMessage(
            'Registration received. Please check your email and confirm your address before logging in.'
          )
          setAuthMode('login')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error
        setAuthMessage('Login successful.')
      }
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : 'Authentication failed. Please try again.'
      )
    } finally {
      setAuthBusy(false)
    }
  }

  const handleForgotPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAuthBusy(true)
    setAuthMessage('')
    setAuthError('')
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: PASSWORD_RESET_REDIRECT,
      })
      if (error) throw error
      setAuthMessage(
        'If the email address is registered, a password recovery email will be sent. Check your inbox and spam folder.'
      )
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : 'Unable to request password recovery. Please try again.'
      )
    } finally {
      setAuthBusy(false)
    }
  }

  const handlePasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAuthMessage('')
    setAuthError('')
    if (password.length < 8) {
      setAuthError('Your password must contain at least 8 characters.')
      return
    }
    if (password !== confirmPassword) {
      setAuthError('The passwords do not match.')
      return
    }

    setAuthBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      setPassword('')
      setConfirmPassword('')
      setAuthMode('login')
      setAuthMessage(
        'Your password has been updated successfully. You are signed in.'
      )
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : 'Unable to update your password. Please request a new recovery link.'
      )
    } finally {
      setAuthBusy(false)
    }
  }

  const handleProfileSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = displayName.trim()
    if (!name || name.length > 80) {
      setProfileError('Display name must contain 1–80 characters.')
      setProfileMessage('')
      return
    }
    if (!API_BASE_URL.startsWith('https://')) {
      setProfileError('The secure API URL is not configured.')
      return
    }

    setProfileSaving(true)
    setProfileError('')
    setProfileMessage('')
    try {
      const {
        data: { session: currentSession },
        error: sessionError,
      } = await supabase.auth.getSession()
      if (sessionError) throw sessionError
      if (!currentSession) {
        throw new Error('Your session has expired. Please sign in again.')
      }

      const response = await fetch(`${API_BASE_URL}/api/v1/me/profile`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${currentSession.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ display_name: name }),
      })
      if (response.status === 401) {
        throw new Error('Your session is invalid or expired. Please sign in again.')
      }
      if (!response.ok) {
        throw new Error(`Could not save your profile (HTTP ${response.status}).`)
      }

      const updatedProfile: AthleteProfile = await response.json()
      setProfile(updatedProfile)
      setDisplayName(updatedProfile.display_name ?? '')
      setProfileMessage('Your profile has been updated.')
    } catch (error) {
      setProfileError(
        error instanceof Error ? error.message : 'Unable to save your profile.'
      )
    } finally {
      setProfileSaving(false)
    }
  }

  const handleLogout = async () => {
    setAuthBusy(true)
    setAuthMessage('')
    setAuthError('')
    const { error } = await supabase.auth.signOut()
    if (error) {
      setAuthError(error.message)
    } else {
      setAuthMode('login')
      setPassword('')
      setConfirmPassword('')
      setAuthMessage('You have been signed out.')
    }
    setAuthBusy(false)
  }

  const connectionLabel = {
    checking: 'CHECKING API',
    connected: 'API CONNECTED',
    disconnected: 'API UNAVAILABLE',
  }[connection]

  return (
    <main className="container">
      <header>
        <div className="brand">TRAINPEAKASSIST</div>
        <span className="status">{connectionLabel}</span>
      </header>

      <section className="hero">
        <p className="eyebrow">ATHLETE PERFORMANCE PLATFORM</p>
        <h1>
          Train smarter.
          <br />
          Understand your performance.
        </h1>
        <p className="description">
          Your training history, fitness trends, endurance,
          intensity and recovery in one place.
        </p>

        <div className="connection-panel">
          <div className="connection-heading">
            <div>
              <p className="panel-label">BACKEND CONNECTION</p>
              <h2>
                <span className={`connection-dot ${connection}`} />
                {connection === 'connected'
                  ? 'Backend operational'
                  : connection === 'checking'
                    ? 'Checking connection'
                    : 'Unable to reach backend'}
              </h2>
            </div>
            <button
              className="retry-button"
              onClick={() => void checkApi()}
              disabled={retrying}
            >
              {retrying ? 'Checking...' : 'Retry'}
            </button>
          </div>

          <div className="connection-details">
            <div>
              <span>API status</span>
              <strong>{apiStatus?.status ?? connection}</strong>
            </div>
            <div>
              <span>Garmin integration</span>
              <strong>{apiStatus?.garmin_integration ?? 'Not verified'}</strong>
            </div>
            <div>
              <span>Last checked</span>
              <strong>{lastChecked ?? 'Waiting...'}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        {authLoading ? (
          <p>Checking authentication session...</p>
        ) : authMode === 'reset' ? (
          <>
            <p className="panel-label">ACCOUNT RECOVERY</p>
            <h2>Set a new password</h2>
            <p className="auth-description">
              Choose a new password for your TrainPeakAssist account.
            </p>
            <form className="auth-form" onSubmit={handlePasswordReset}>
              <label htmlFor="reset-password">New password</label>
              <input
                id="reset-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
              />
              <label htmlFor="confirm-password">Confirm new password</label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Enter your new password again"
              />
              <button className="auth-button" type="submit" disabled={authBusy}>
                {authBusy ? 'Updating password...' : 'Update password'}
              </button>
            </form>
          </>
        ) : session ? (
          <>
            <p className="panel-label">YOUR ACCOUNT</p>
            <h2>Athlete Profile</h2>
            <p className="auth-description">
              Signed in as <strong>{session.user.email}</strong>
            </p>

            {profileLoading && (
              <p className="auth-description">Loading your athlete profile...</p>
            )}

            {profile && (
              <form className="auth-form" onSubmit={handleProfileSave}>
                <label htmlFor="display-name">Display name</label>
                <input
                  id="display-name"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  maxLength={80}
                  required
                  placeholder="Enter your display name"
                />
                <button
                  className="auth-button"
                  type="submit"
                  disabled={profileSaving || profileLoading}
                >
                  {profileSaving ? 'Saving...' : 'Save profile'}
                </button>
              </form>
            )}

            {profile && (
              <div className="profile-information">
                <p>
                  <span>Account ID</span>
                  <strong>{profile.id}</strong>
                </p>
                <p>
                  <span>Account created</span>
                  <strong>
                    {new Date(profile.created_at).toLocaleDateString()}
                  </strong>
                </p>
              </div>
            )}

            {profileMessage && (
              <p className="auth-message" role="status">{profileMessage}</p>
            )}
            {profileError && (
              <p className="auth-error" role="alert">{profileError}</p>
            )}

            <button
              className="auth-button"
              onClick={() => void handleLogout()}
              disabled={authBusy}
            >
              {authBusy ? 'Signing out...' : 'Sign out'}
            </button>
          </>
        ) : authMode === 'forgot' ? (
          <>
            <p className="panel-label">ACCOUNT RECOVERY</p>
            <h2>Forgot your password?</h2>
            <p className="auth-description">
              Enter your registered email address and we'll request a
              password recovery link.
            </p>
            <form className="auth-form" onSubmit={handleForgotPassword}>
              <label htmlFor="recovery-email">Email address</label>
              <input
                id="recovery-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
              <button className="auth-button" type="submit" disabled={authBusy}>
                {authBusy ? 'Sending request...' : 'Send recovery email'}
              </button>
            </form>
            <button
              className="auth-switch"
              type="button"
              onClick={() => {
                setAuthMode('login')
                setAuthMessage('')
                setAuthError('')
              }}
            >
              Back to sign in
            </button>
          </>
        ) : (
          <>
            <p className="panel-label">ATHLETE ACCOUNT</p>
            <h2>
              {authMode === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="auth-description">
              {authMode === 'login'
                ? 'Sign in to access your athlete account.'
                : 'Register to start your TrainPeakAssist account.'}
            </p>
            <form className="auth-form" onSubmit={handleAuth}>
              <label htmlFor="auth-email">Email address</label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                autoComplete={
                  authMode === 'login' ? 'current-password' : 'new-password'
                }
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
              />
              <button className="auth-button" type="submit" disabled={authBusy}>
                {authBusy
                  ? 'Please wait...'
                  : authMode === 'login'
                    ? 'Sign in'
                    : 'Create account'}
              </button>
            </form>

            {authMode === 'login' && (
              <button
                className="auth-switch"
                type="button"
                onClick={() => {
                  setAuthMode('forgot')
                  setAuthMessage('')
                  setAuthError('')
                }}
              >
                Forgot your password?
              </button>
            )}
            <button
              className="auth-switch"
              type="button"
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login')
                setAuthMessage('')
                setAuthError('')
                setPassword('')
              }}
            >
              {authMode === 'login'
                ? 'New here? Create an account'
                : 'Already registered? Sign in'}
            </button>
          </>
        )}

        {authMessage && (
          <p className="auth-message" role="status">{authMessage}</p>
        )}
        {authError && (
          <p className="auth-error" role="alert">{authError}</p>
        )}
      </section>

      <section className="features">
        <article>
          <h2>Training Analytics</h2>
          <p>Training load, intensity and performance trends.</p>
        </article>
        <article>
          <h2>Activity History</h2>
          <p>Running, cycling and other supported activities.</p>
        </article>
        <article>
          <h2>Recovery Insights</h2>
          <p>Recovery and endurance analysis.</p>
        </article>
      </section>

      <footer>
        TrainPeakAssist · Supabase authentication enabled
      </footer>
    </main>
  )
}

export default App

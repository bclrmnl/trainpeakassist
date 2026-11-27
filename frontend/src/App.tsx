
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import './style.css'
import { API_STATUS_URL } from './config'
import { supabase } from './supabase'

type ApiStatus = {
  application: string
  status: string
  garmin_integration: string
}

type ConnectionState = 'checking' | 'connected' | 'disconnected'
type AuthMode = 'login' | 'register'

function App() {
  const [connection, setConnection] =
    useState<ConnectionState>('checking')

  const [apiStatus, setApiStatus] =
    useState<ApiStatus | null>(null)

  const [lastChecked, setLastChecked] =
    useState<string | null>(null)

  const [retrying, setRetrying] = useState(false)

  const [session, setSession] = useState<Session | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authMode, setAuthMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authMessage, setAuthMessage] = useState('')
  const [authError, setAuthError] = useState('')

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
      const timeout = window.setTimeout(
        () => controller.abort(),
        10000
      )

      try {
        const response = await fetch(API_STATUS_URL, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
          cache: 'no-store',
        })

        if (!response.ok) {
          throw new Error(`API returned HTTP ${response.status}`)
        }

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

    const interval = window.setInterval(() => {
      void checkApi()
    }, 60000)

    return () => window.clearInterval(interval)
  }, [checkApi])

  useEffect(() => {
    let mounted = true

    const initializeAuth = async () => {
      const { data, error } = await supabase.auth.getSession()

      if (!mounted) return

      if (error) {
        setAuthError(error.message)
      } else {
        setSession(data.session)
      }

      setAuthLoading(false)
    }

    void initializeAuth()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
      setAuthMessage('')
      setAuthError('')
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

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

  const handleLogout = async () => {
    setAuthBusy(true)
    setAuthMessage('')
    setAuthError('')

    const { error } = await supabase.auth.signOut()

    if (error) {
      setAuthError(error.message)
    } else {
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
              <strong>
                {apiStatus?.garmin_integration ?? 'Not verified'}
              </strong>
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
        ) : session ? (
          <>
            <p className="panel-label">YOUR ACCOUNT</p>
            <h2>Welcome to TrainPeakAssist</h2>
            <p className="auth-description">
              Signed in as <strong>{session.user.email}</strong>
            </p>
            <p className="auth-description">
              Your account is authenticated. Athlete data and protected
              API features will be enabled in a later step.
            </p>
            <button
              className="auth-button"
              onClick={() => void handleLogout()}
              disabled={authBusy}
            >
              {authBusy ? 'Signing out...' : 'Sign out'}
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
                  authMode === 'login'
                    ? 'current-password'
                    : 'new-password'
                }
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
              />

              <button
                className="auth-button"
                type="submit"
                disabled={authBusy}
              >
                {authBusy
                  ? 'Please wait...'
                  : authMode === 'login'
                    ? 'Sign in'
                    : 'Create account'}
              </button>
            </form>

            <button
              className="auth-switch"
              type="button"
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login')
                setAuthMessage('')
                setAuthError('')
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

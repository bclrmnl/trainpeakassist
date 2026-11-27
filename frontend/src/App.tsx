import { useCallback, useEffect, useState } from 'react'
import './style.css'
import { API_STATUS_URL } from './config'

type ApiStatus = {
  application: string
  status: string
  garmin_integration: string
}

type ConnectionState = 'checking' | 'connected' | 'disconnected'

function App() {
  const [connection, setConnection] =
    useState<ConnectionState>('checking')

  const [apiStatus, setApiStatus] =
    useState<ApiStatus | null>(null)

  const [lastChecked, setLastChecked] =
    useState<string | null>(null)

  const [retrying, setRetrying] = useState(false)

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
      const timeout = setTimeout(() => controller.abort(), 10000)

      try {
        const response = await fetch(API_STATUS_URL, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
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
        clearTimeout(timeout)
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
              <strong>
                {apiStatus?.status ?? connection}
              </strong>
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

        <div className="notice">
          Platform initialization successful.
          Authentication and Garmin integration are not yet enabled.
        </div>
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
        TrainPeakAssist · Backend connectivity enabled
      </footer>
    </main>
  )
}

export default App

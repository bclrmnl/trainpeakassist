import './style.css'

function App() {
  return (
    <main className="container">
      <header>
        <div className="brand">TRAINPEAKASSIST</div>
        <span className="status">DEVELOPMENT</span>
      </header>

      <section className="hero">
        <p className="eyebrow">ATHLETE PERFORMANCE PLATFORM</p>
        <h1>Train smarter.<br />Understand your performance.</h1>
        <p className="description">
          Your training history, fitness trends, endurance,
          intensity and recovery in one place.
        </p>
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
        TrainPeakAssist · Initial development scaffold
      </footer>
    </main>
  )
}

export default App

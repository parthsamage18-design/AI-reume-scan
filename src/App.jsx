import { useEffect, useRef, useState } from 'react'
import './App.css'

const API_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')
const API_URL = `${API_BASE}/analyze`

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
    </svg>
  )
}

function FileIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 3h7l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm7 0v5h5M9 13h6M9 17h6" />
    </svg>
  )
}

function App() {
  const fileInputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [jobDescription, setJobDescription] = useState('')
  const [loading, setLoading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const [authMode, setAuthMode] = useState('login')
  const [authOpen, setAuthOpen] = useState(true)
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authName, setAuthName] = useState('')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authUser, setAuthUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('resumeai_user')) } catch { return null }
  })

  const isAuthenticated = Boolean(authUser && localStorage.getItem('resumeai_token'))

  useEffect(() => {
    if (isAuthenticated) {
      setAuthOpen(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    const token = localStorage.getItem('resumeai_token')
    if (!token) return

    fetch(`${API_BASE}/users/me`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then(async (response) => {
      if (!response.ok) {
        localStorage.removeItem('resumeai_token')
        localStorage.removeItem('resumeai_user')
        setAuthUser(null)
        setAuthOpen(true)
        setAuthMode('login')
        return
      }
      const user = await response.json()
      localStorage.setItem('resumeai_user', JSON.stringify(user))
      setAuthUser(user)
    }).catch(() => {})
  }, [])

  const selectFile = (selected) => {
    if (!selected) return
    const name = selected.name.toLowerCase()
    const validExtension = name.endsWith('.pdf') || name.endsWith('.docx')
    const validMime = selected.type === 'application/pdf'
      || selected.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      || selected.type === ''
    if (!validExtension || !validMime) {
      setError('Please upload a PDF or DOCX file.')
      return
    }
    if (selected.size > 10 * 1024 * 1024) {
      setError('Your resume must be smaller than 10 MB.')
      return
    }
    setFile(selected)
    setError('')
    setResult(null)
  }

  const analyze = async () => {
    if (!file) {
      setError('Choose a resume before starting the analysis.')
      return
    }

    setLoading(true)
    setError('')

    const formData = new FormData()
    formData.append('resume', file)
    formData.append('job_description', jobDescription)

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('resumeai_token')}` },
        body: formData,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.detail || 'The analysis service could not process this resume.')
      }
      setResult(data)
    } catch (requestError) {
      setError(requestError.message || 'Unable to connect to the analysis service.')
    } finally {
      setLoading(false)
    }
  }

  const submitAuth = async (event) => {
    event.preventDefault()
    setAuthLoading(true)
    setAuthError('')

    const endpoint = authMode === 'register' ? '/register' : '/login'
    const payload = authMode === 'register'
      ? { name: authName, email: authEmail, password: authPassword }
      : { email: authEmail, password: authPassword }

    try {
      const response = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Authentication failed.')

      localStorage.setItem('resumeai_token', data.access_token)
      localStorage.setItem('resumeai_user', JSON.stringify(data.user))
      setAuthUser(data.user)
      setAuthOpen(false)
      setAuthPassword('')
    } catch (authFailure) {
      setAuthError(authFailure.message || 'Unable to connect to the server.')
    } finally {
      setAuthLoading(false)
    }
  }

  const logout = () => {
    localStorage.removeItem('resumeai_token')
    localStorage.removeItem('resumeai_user')
    setAuthUser(null)
    setFile(null)
    setResult(null)
    setAuthOpen(true)
    setAuthMode('login')
  }

  const sampleResult = result && (
    <section className="report" aria-live="polite">
      <div className="report-header">
        <div>
          <p className="eyebrow">Resume analysis report</p>
          <h2>{result.summary}</h2>
          <p>Prepared for {authUser?.name || 'your career review'} · {new Date().toLocaleDateString()}</p>
          <div className="target-role-badge">Target role: <strong>{result.target_role || 'General Professional Role'}</strong></div>
        </div>
        <button className="outline-button" onClick={() => window.print()}>Download PDF</button>
      </div>

      <div className="report-summary">
        <div className="score-ring report-ring" style={{ '--score': `${result.score * 3.6}deg` }}>
          <div><strong>{result.score}</strong><span>ATS SCORE</span></div>
        </div>
        <div className="score-detail">
          <span>Resume readiness</span>
          <h3>{result.score >= 80 ? 'Excellent' : result.score >= 60 ? 'Needs optimization' : 'Action required'}</h3>
          <p>{result.score >= 80 ? 'Your resume is well aligned and ready for job applications.' : 'Improve keyword alignment and add measurable achievements.'}</p>
        </div>
        <div className="metric"><strong>{result.matched_skills?.length || 0}</strong><span>Skills matched</span></div>
        <div className="metric"><strong>{result.missing_skills?.length || 0}</strong><span>Skills missing</span></div>
      </div>

      <div className="report-grid">
        <article className="report-panel">
          <div className="panel-title"><div><span className="status-dot green" />Matched skills</div><b>{result.matched_skills?.length || 0}</b></div>
          <div className="chip-row">
            {(result.matched_skills || []).map((skill) => <span className="chip good" key={skill}>{skill}</span>)}
            {!result.matched_skills?.length && <p className="empty-copy">No matching keywords identified.</p>}
          </div>
        </article>

        <article className="report-panel">
          <div className="panel-title"><div><span className="status-dot amber" />Priority skills</div><b>{result.missing_skills?.length || 0}</b></div>
          <div className="chip-row">
            {(result.missing_skills || []).map((skill) => <span className="chip missing" key={skill}>{skill}</span>)}
            {!result.missing_skills?.length && <p className="empty-copy">No high-priority gaps found.</p>}
          </div>
        </article>
      </div>

      <div className="report-grid resume-review-grid">
        <article className="report-panel">
          <div className="panel-title"><div><span className="status-dot amber" />Weak points</div></div>
          <ul className="review-list">
            {(result.weak_points || []).map((item, index) => <li key={index}>{item}</li>)}
            {!result.weak_points?.length && <li>No major weak points detected.</li>}
          </ul>
        </article>

        <article className="report-panel">
          <div className="panel-title"><div><span className="status-dot amber" />Missing sections</div></div>
          <div className="chip-row">
            {(result.missing_sections || []).map((item) => <span className="chip missing" key={item}>{item}</span>)}
            {!result.missing_sections?.length && <p className="empty-copy">All essential sections are present.</p>}
          </div>
        </article>

        <article className="report-panel">
          <div className="panel-title"><div><span className="status-dot green" />Important things to include</div></div>
          <ul className="review-list">
            {(result.important_sections || []).map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </article>
      </div>

      <div className="report-grid action-grid">
        <article className="report-panel add-panel">
          <div className="panel-title"><div><span className="status-dot green" />What to add</div></div>
          <ul className="review-list">
            {(result.add_recommendations || []).map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </article>

        <article className="report-panel remove-panel">
          <div className="panel-title"><div><span className="status-dot amber" />What to remove or avoid</div></div>
          <ul className="review-list">
            {(result.remove_recommendations || []).map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </article>
      </div>

      <article className="recommendations">
        <div className="panel-title"><div><span className="status-dot purple" />Recommended improvements</div></div>
        <ol>
          {(result.suggestions || []).map((item, index) => <li key={index}><span>{String(index + 1).padStart(2, '0')}</span><p>{item}</p></li>)}
        </ol>
      </article>
    </section>
  )

  if (!isAuthenticated) {
    return (
      <main className="auth-page">
        <section className="auth-brand-panel">
          <a className="brand auth-brand" href="#top"><span className="brand-mark"><FileIcon /></span><span>Resume<span>AI</span></span></a>
          <div>
            <p className="eyebrow">Professional resume intelligence</p>
            <h1>Get hired with<br /><em>confidence.</em></h1>
            <p>Unlock an in-depth resume report, keyword analysis, and a clear improvement roadmap.</p>
          </div>
          <div className="auth-proof"><span>✓</span> Secure account access <span>✓</span> Private analysis</div>
        </section>

        <section className="auth-form-panel">
          <div className="auth-card auth-card-page">
            <p className="eyebrow">Welcome {authMode === 'login' ? 'back' : 'to ResumeAI'}</p>
            <h2>{authMode === 'login' ? 'Sign in to your account' : 'Create your account'}</h2>
            <p className="auth-intro">{authMode === 'login' ? 'Continue to your resume analysis dashboard.' : 'Start creating stronger, recruiter-ready resumes.'}</p>

            <form onSubmit={submitAuth}>
              {authMode === 'register' && (
                <label>Full name<input type="text" value={authName} onChange={(event) => setAuthName(event.target.value)} placeholder="Alex Morgan" required /></label>
              )}
              <label>Email address<input type="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="Enter your email" required /></label>
              <label>Password<input type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder="Enter your password" minLength="6" required /></label>
              {authError && <div className="error-message auth-error">{authError}</div>}
              <button type="submit" className="auth-button" disabled={authLoading}>{authLoading ? 'Please wait...' : authMode === 'login' ? 'Sign in securely' : 'Create account'}</button>
            </form>

            <div className="auth-footer">
              {authMode === 'login' ? (
                <p>New to ResumeAI? <button type="button" className="link-button" onClick={() => { setAuthMode('register'); setAuthError('') }}>Create an account</button></p>
              ) : (
                <p>Already registered? <button type="button" className="link-button" onClick={() => { setAuthMode('login'); setAuthError('') }}>Sign in</button></p>
              )}
            </div>
          </div>
        </section>
      </main>
    )
  }

  return (
    <div className="app-shell">
      <header className="navbar">
        <a className="brand" href="#top" aria-label="ResumeAI home">
          <span className="brand-mark"><FileIcon /></span>
          <span>Resume<span>AI</span></span>
        </a>
        <div className="nav-actions">
          <button className="text-button">How it works</button>
          {isAuthenticated ? (
            <button className="outline-button" onClick={logout}>Sign out</button>
          ) : (
            <button className="outline-button" onClick={() => setAuthOpen(true)}>Sign in</button>
          )}
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow badge">AI-powered career tools</div>
            <h1>Make your resume<br /><em>stand out.</em></h1>
            <p>Get instant, actionable feedback to help your resume pass applicant tracking systems and impress recruiters.</p>
          </div>

          <div className="analyzer-card">
            <div
              className={`drop-zone ${dragging ? 'dragging' : ''} ${file ? 'has-file' : ''}`}
              onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => { event.preventDefault(); setDragging(false); selectFile(event.dataTransfer.files[0]) }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex="0"
              onKeyDown={(event) => event.key === 'Enter' && fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx"
                onChange={(event) => selectFile(event.target.files[0])}
                hidden
              />
              {file ? (
                <>
                  <div className="file-icon"><FileIcon /></div>
                  <div className="file-details"><strong>{file.name}</strong><span>{(file.size / 1024 / 1024).toFixed(2)} MB · Ready to analyze</span></div>
                  <button type="button" className="change-file" onClick={(event) => { event.stopPropagation(); fileInputRef.current?.click() }}>Change</button>
                </>
              ) : (
                <>
                  <div className="upload-icon"><UploadIcon /></div>
                  <h3>Drop your resume here</h3>
                  <p>or <strong>browse files</strong></p>
                  <span>PDF or DOCX · Max 10 MB</span>
                </>
              )}
            </div>

            <label className="job-label" htmlFor="job-description">
              <span>Job description</span>
              <small>Recommended for accurate role matching</small>
            </label>
            <textarea
              id="job-description"
              value={jobDescription}
              onChange={(event) => setJobDescription(event.target.value)}
              placeholder="Paste the job description to identify the role and compare required skills..."
              rows="4"
            />

            {error && <div className="error-message">{error}</div>}

            <button className="analyze-button" onClick={analyze} disabled={loading}>
              {loading ? <><span className="spinner" />Analyzing resume...</> : <>Analyze my resume <span>→</span></>}
            </button>
          </div>
        </section>

        {sampleResult}

        <section className="trust-row">
          <div><strong>AI-powered</strong><span>Detailed insights</span></div>
          <div><strong>Private</strong><span>Files stay secure</span></div>
          <div><strong>Fast</strong><span>Results in seconds</span></div>
        </section>
      </main>

      {authOpen && (
        <div className="auth-modal">
          <div className="auth-card">
            <button className="close-button" onClick={() => setAuthOpen(false)} aria-label="Close login panel" />
            <h2>{authMode === 'login' ? 'Sign in' : 'Create account'}</h2>

            <form onSubmit={submitAuth}>
              {authMode === 'register' && (
                <label>
                  Name
                  <input
                    type="text"
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    required
                  />
                </label>
              )}
              <label>
                Email
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Enter your email"
                  required
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  required
                />
              </label>

              {authError && <div className="error-message auth-error">{authError}</div>}

              <button type="submit" className="auth-button" disabled={authLoading}>
                {authLoading ? 'Loading...' : authMode === 'login' ? 'Sign in' : 'Create account'}
              </button>
            </form>

            <div className="auth-footer">
              {authMode === 'login' ? (
                <>
                  <p>Don't have an account? <button type="button" className="link-button" onClick={() => setAuthMode('register')}>Sign up</button></p>
                  <p>Forgot your password? <button type="button" className="link-button">Reset it</button></p>
                </>
              ) : (
                <p>Already have an account? <button type="button" className="link-button" onClick={() => setAuthMode('login')}>Sign in</button></p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App

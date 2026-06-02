import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../utils/supabase'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'

export default function CreateSession() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { t } = useI18n()
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [chapters, setChapters] = useState('')
  const [visibility, setVisibility] = useState<'public' | 'private'>('public')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  if (!user) {
    return (
      <div className="container" style={{ textAlign: 'center', paddingTop: 60 }}>
        <p style={{ color: 'var(--text-secondary)' }}>{t.createSession.signInRequired}</p>
      </div>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const totalChapters = parseInt(chapters, 10)
    if (isNaN(totalChapters) || totalChapters < 1) {
      setError(t.createSession.invalidChapters)
      setLoading(false)
      return
    }

    const { data, error: insertError } = await supabase
      .from('sessions')
      .insert({
        host_id: user.id,
        book_title: title,
        book_author: author,
        total_chapters: totalChapters,
        visibility,
      })
      .select()
      .single()

    if (insertError) {
      setError(insertError.message)
      setLoading(false)
      return
    }

    // Auto-join host
    await supabase.from('session_members').insert({
      session_id: data.id,
      user_id: user.id,
    })

    setLoading(false)
    navigate(`/session/${data.id}`)
  }

  return (
    <div className="container" style={{ maxWidth: 520 }}>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 24 }}>{t.createSession.title}</h1>

      {error && (
        <div style={{
          background: '#fee2e2',
          color: '#991b1b',
          padding: '10px 14px',
          borderRadius: 10,
          fontSize: 13,
          marginBottom: 16,
        }}>{error}</div>
      )}

      <form onSubmit={handleSubmit} style={{
        background: 'var(--surface)',
        borderRadius: 'var(--radius)',
        padding: 28,
        boxShadow: 'var(--shadow)',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}>
        <div>
          <label style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, display: 'block' }}>{t.createSession.bookTitle}</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder={t.createSession.bookTitlePlaceholder}
            style={inputStyle}
          />
        </div>
        <div>
          <label style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, display: 'block' }}>{t.createSession.author}</label>
          <input
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            required
            placeholder={t.createSession.authorPlaceholder}
            style={inputStyle}
          />
        </div>
        <div>
          <label style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, display: 'block' }}>{t.createSession.totalChapters}</label>
          <input
            type="number"
            min={1}
            value={chapters}
            onChange={(e) => setChapters(e.target.value)}
            required
            placeholder={t.createSession.totalChaptersPlaceholder}
            style={inputStyle}
          />
        </div>
        <div>
          <label style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, display: 'block' }}>{t.createSession.visibility}</label>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={() => setVisibility('public')}
              style={{
                flex: 1,
                padding: '10px',
                borderRadius: 10,
                border: `1.5px solid ${visibility === 'public' ? 'var(--accent)' : 'var(--border)'}`,
                background: visibility === 'public' ? 'var(--accent-light)' : 'var(--bg)',
                color: visibility === 'public' ? 'var(--accent)' : 'var(--text-secondary)',
                fontWeight: 600,
                fontSize: 14,
              }}
            >
              {t.createSession.public}
            </button>
            <button
              type="button"
              onClick={() => setVisibility('private')}
              style={{
                flex: 1,
                padding: '10px',
                borderRadius: 10,
                border: `1.5px solid ${visibility === 'private' ? 'var(--accent)' : 'var(--border)'}`,
                background: visibility === 'private' ? 'var(--accent-light)' : 'var(--bg)',
                color: visibility === 'private' ? 'var(--accent)' : 'var(--text-secondary)',
                fontWeight: 600,
                fontSize: 14,
              }}
            >
              {t.createSession.private}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          style={{
            ...buttonStyle,
            opacity: loading ? 0.7 : 1,
            marginTop: 8,
          }}
        >
          {loading ? t.createSession.creating : t.createSession.createSession}
        </button>
      </form>
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '11px 14px',
  borderRadius: 10,
  border: '1.5px solid var(--border)',
  fontSize: 15,
  outline: 'none',
  background: 'var(--bg)',
}

const buttonStyle: React.CSSProperties = {
  padding: '12px',
  borderRadius: 10,
  background: 'var(--accent)',
  color: '#fff',
  fontWeight: 600,
  fontSize: 15,
}

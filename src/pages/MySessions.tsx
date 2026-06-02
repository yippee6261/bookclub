import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../utils/supabase'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'
import { Session } from '../types'

export default function MySessions() {
  const { user } = useAuth()
  const { t } = useI18n()
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchMySessions() {
      if (!user) {
        setLoading(false)
        return
      }
      const { data } = await supabase
        .from('session_members')
        .select('session_id')
        .eq('user_id', user.id)
      if (!data) { setLoading(false); return }

      const sessionIds = data.map((d) => d.session_id)
      const { data: sessionsData } = await supabase
        .from('sessions')
        .select('*, host:profiles(username)')
        .in('id', sessionIds)
        .order('created_at', { ascending: false })

      if (sessionsData) {
        const enriched = await Promise.all(
          sessionsData.map(async (s: any) => {
            const { count } = await supabase
              .from('session_members')
              .select('*', { count: 'exact', head: true })
              .eq('session_id', s.id)
            return { ...s, host: s.host, member_count: count || 0 }
          })
        )
        setSessions(enriched)
      }
      setLoading(false)
    }
    fetchMySessions()
  }, [user])

  if (!user) {
    return (
      <div className="container" style={{ textAlign: 'center', paddingTop: 60 }}>
        <p style={{ color: 'var(--text-secondary)' }}>{t.mySessions.signInRequired}</p>
      </div>
    )
  }

  if (loading) return <div className="container" style={{ paddingTop: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>{t.mySessions.loading}</div>

  return (
    <div className="container">
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>{t.mySessions.title}</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: 28 }}>{t.mySessions.subtitle}</p>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
        gap: 20,
      }}>
        {sessions.map((session) => (
          <Link to={`/session/${session.id}`} key={session.id} style={{
            background: 'var(--surface)',
            borderRadius: 'var(--radius)',
            padding: 22,
            boxShadow: 'var(--shadow)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span style={{
                fontSize: 11,
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
                color: session.visibility === 'public' ? 'var(--green)' : 'var(--accent)',
                background: session.visibility === 'public' ? 'var(--green-light)' : 'var(--accent-light)',
                padding: '3px 8px',
                borderRadius: 20,
              }}>
                {session.visibility === 'public' ? t.common.public : t.common.private}
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {session.member_count} {session.member_count !== 1 ? t.mySessions.readers : t.mySessions.reader}
              </span>
            </div>
            <h3 style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.25 }}>{session.book_title}</h3>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{t.common.by} {session.book_author}</p>
            <div style={{
              marginTop: 'auto',
              paddingTop: 12,
              borderTop: '1px solid var(--border)',
              fontSize: 13,
              color: 'var(--text-secondary)',
            }}>
              {t.mySessions.hostedBy} {session.host?.username || t.common.unknown} &bull; {session.total_chapters} {t.mySessions.chapters}
            </div>
          </Link>
        ))}
      </div>

      {sessions.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-secondary)' }}>
          <p>{t.mySessions.noSessions}</p>
          <Link to="/" style={{ color: 'var(--accent)', fontWeight: 600, marginTop: 8, display: 'inline-block' }}>
            {t.mySessions.browseSessions}
          </Link>
        </div>
      )}
    </div>
  )
}

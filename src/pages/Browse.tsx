import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../utils/supabase'
import { Session } from '../types'
import { useI18n } from '../i18n'

export default function Browse() {
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const { t } = useI18n()

  useEffect(() => {
    async function fetchSessions() {
      const { data, error } = await supabase
        .from('sessions')
        .select('*, host:profiles(username)')
        .eq('visibility', 'public')
        .order('created_at', { ascending: false })

      if (!error && data) {
        const enriched = await Promise.all(
          data.map(async (s: any) => {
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
    fetchSessions()
  }, [])

  if (loading) return <div className="container" style={{ paddingTop: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>{t.browse.loading}</div>

  return (
    <div className="container">
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>{t.browse.title}</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: 28 }}>{t.browse.subtitle}</p>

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
            transition: 'transform 0.15s',
          }} onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-3px)' }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = 'translateY(0)' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 4,
            }}>
              <span style={{
                fontSize: 11,
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
                color: 'var(--accent)',
                background: 'var(--accent-light)',
                padding: '3px 8px',
                borderRadius: 20,
              }}>
                {session.visibility === 'public' ? t.common.public : t.common.private}
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {session.member_count} {session.member_count !== 1 ? t.browse.readers : t.browse.reader}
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
              {t.browse.hostedBy} {session.host?.username || t.common.unknown} &bull; {session.total_chapters} {t.browse.chapters}
            </div>
          </Link>
        ))}
      </div>

      {sessions.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-secondary)' }}>
          <p>{t.browse.noSessions}</p>
          <Link to="/create" style={{ color: 'var(--accent)', fontWeight: 600, marginTop: 8, display: 'inline-block' }}>
            {t.browse.createSession}
          </Link>
        </div>
      )}
    </div>
  )
}

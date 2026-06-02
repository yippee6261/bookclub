import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth()
  const { lang, setLang, t } = useI18n()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    await signOut()
    navigate('/')
  }

  const toggleLang = () => {
    setLang(lang === 'en' ? 'my' : 'en')
  }

  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      <header style={{
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        boxShadow: 'var(--shadow)',
        position: 'sticky',
        top: 0,
        zIndex: 100,
      }}>
        <div className="container" style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 60,
        }}>
          <Link to="/" style={{
            fontSize: 20,
            fontWeight: 700,
            color: 'var(--accent)',
            letterSpacing: -0.5,
          }}>
            {t.layout.appName}
          </Link>
          <nav style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {user ? (
              <>
                <Link to="/" style={navStyle}>{t.layout.browse}</Link>
                <Link to="/my-sessions" style={navStyle}>{t.layout.mySessions}</Link>
                <Link to="/create" style={{
                  ...navStyle,
                  background: 'var(--accent)',
                  color: '#fff',
                  borderRadius: 20,
                  padding: '6px 14px',
                }}>{t.layout.create}</Link>
                <button onClick={handleSignOut} style={{
                  ...navStyle,
                  background: 'none',
                  color: 'var(--text-secondary)',
                }}>{t.layout.logout}</button>
              </>
            ) : (
              <Link to="/auth" style={{
                ...navStyle,
                background: 'var(--accent)',
                color: '#fff',
                borderRadius: 20,
                padding: '6px 14px',
              }}>{t.layout.signIn}</Link>
            )}
            <button
              onClick={toggleLang}
              style={{
                ...navStyle,
                background: 'var(--accent-light)',
                color: 'var(--accent)',
                borderRadius: 20,
                padding: '6px 14px',
                fontWeight: 600,
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {lang === 'en' ? 'MY' : 'EN'}
            </button>
          </nav>
        </div>
      </header>
      <main style={{ flex: 1, padding: '28px 0' }}>
        {children}
      </main>
      <footer style={{
        borderTop: '1px solid var(--border)',
        padding: '20px 0',
        textAlign: 'center',
        color: 'var(--text-secondary)',
        fontSize: 13,
      }}>
        <div className="container">{t.layout.footer}</div>
      </footer>
    </div>
  )
}

const navStyle: React.CSSProperties = {
  fontSize: 14,
  fontWeight: 500,
  color: 'var(--text)',
  padding: '6px 10px',
}

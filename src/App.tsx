import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import Auth from './pages/Auth'
import Browse from './pages/Browse'
import CreateSession from './pages/CreateSession'
import SessionDetail from './pages/SessionDetail'
import MySessions from './pages/MySessions'
import { useAuth } from './hooks/useAuth'

export default function App() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}>
        Loading...
      </div>
    )
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Browse />} />
        <Route path="/auth" element={!user ? <Auth /> : <Navigate to="/" />} />
        <Route path="/create" element={user ? <CreateSession /> : <Navigate to="/auth" />} />
        <Route path="/my-sessions" element={user ? <MySessions /> : <Navigate to="/auth" />} />
        <Route path="/session/:id" element={<SessionDetail />} />
      </Routes>
    </Layout>
  )
}

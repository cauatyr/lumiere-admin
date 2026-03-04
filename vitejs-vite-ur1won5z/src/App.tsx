import { useAuth } from './hooks/useAuth'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'

export default function App() {
  const { user, profile, loading } = useAuth()

  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100vh', background:'#0d0d0d', color:'#c9a96e', fontFamily:'Georgia,serif', fontSize:12, letterSpacing:'0.2em' }}>
      CARREGANDO...
    </div>
  )

  if (!user || profile?.role !== 'admin') return <Login />

  return <Dashboard />
}
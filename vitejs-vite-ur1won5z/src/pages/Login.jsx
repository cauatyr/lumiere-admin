import { useState } from 'react'
import { signIn } from '../lib/supabase'

const G = '#c9a96e'

export default function Login() {
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { error } = await signIn(email, password)
      if (error) throw error
    } catch (err) {
      setError(err.message === 'Invalid login credentials'
        ? 'Email ou senha incorretos.'
        : err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ minHeight:'100vh', background:'#0d0d0d', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:'Georgia,serif' }}>
      <div style={{ width:360 }}>
        <div style={{ textAlign:'center', marginBottom:40 }}>
          <div style={{ width:48, height:48, borderRadius:'50%', background:`linear-gradient(135deg,${G},#8a6f5e)`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:20, margin:'0 auto 16px' }}>✦</div>
          <div style={{ fontSize:18, letterSpacing:'0.14em', color:G }}>LUMIÈRE</div>
          <div style={{ fontSize:10, color:'#555', letterSpacing:'0.2em', marginTop:2 }}>PAINEL ADMINISTRATIVO</div>
        </div>

        <form onSubmit={handleSubmit} style={{ background:'#111', border:'1px solid #1e1e1e', borderRadius:12, padding:32 }}>
          <div style={{ marginBottom:20 }}>
            <label style={{ display:'block', fontSize:10, color:'#555', letterSpacing:'0.12em', marginBottom:8 }}>EMAIL</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
              style={{ width:'100%', background:'#0d0d0d', border:'1px solid #2a2a2a', borderRadius:8, padding:'10px 14px', color:'#e8ddd0', fontSize:13, outline:'none', boxSizing:'border-box', fontFamily:'inherit' }} />
          </div>

          <div style={{ marginBottom:24 }}>
            <label style={{ display:'block', fontSize:10, color:'#555', letterSpacing:'0.12em', marginBottom:8 }}>SENHA</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required
              style={{ width:'100%', background:'#0d0d0d', border:'1px solid #2a2a2a', borderRadius:8, padding:'10px 14px', color:'#e8ddd0', fontSize:13, outline:'none', boxSizing:'border-box', fontFamily:'inherit' }} />
          </div>

          {error && (
            <div style={{ background:'#2e1a1a', border:'1px solid #ef535033', borderRadius:8, padding:'10px 14px', color:'#ef5350', fontSize:12, marginBottom:20 }}>
              {error}
            </div>
          )}

          <button type="submit" disabled={loading}
            style={{ width:'100%', padding:'12px', background: loading?'#1a1a1a':`linear-gradient(135deg,${G},#a07850)`, border:'none', borderRadius:8, color: loading?'#555':'#0d0d0d', fontSize:12, letterSpacing:'0.12em', cursor: loading?'not-allowed':'pointer', fontFamily:'inherit' }}>
            {loading ? 'ENTRANDO...' : 'ENTRAR'}
          </button>
        </form>
      </div>
    </div>
  )
}
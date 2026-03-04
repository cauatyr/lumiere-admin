import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../hooks/useAuth'
import {
  getAllAppointments, updateAppointmentStatus,
  getServices, upsertService, uploadServiceImage,
  getProfessionals, setProfessionalServices, setProfessionalSchedule,
  getCashFlow, addExpense,
  getSalonSettings, updateSalonSettings,
  supabase,
} from '../lib/supabase'

const G = '#c9a96e'
const NAV = [
  { id:'dashboard',     icon:'◈', label:'Dashboard'     },
  { id:'appointments',  icon:'◷', label:'Agendamentos'  },
  { id:'professionals', icon:'◎', label:'Profissionais' },
  { id:'services',      icon:'✦', label:'Serviços'      },
  { id:'cashflow',      icon:'◉', label:'Caixa'         },
  { id:'settings',      icon:'⚙', label:'Configurações' },
]
const STATUS_MAP = {
  scheduled: { label:'agendado',  bg:'#2e2a1a', color:'#ffb74d' },
  completed: { label:'concluído', bg:'#1a2e1a', color:'#4caf50' },
  cancelled: { label:'cancelado', bg:'#2e1a1a', color:'#ef5350' },
}
const DAYS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']

function Badge({ status }) {
  const m = STATUS_MAP[status] || STATUS_MAP.scheduled
  return (
    <span style={{ background:m.bg, color:m.color, fontSize:10, padding:'3px 10px', borderRadius:20, letterSpacing:'0.06em', whiteSpace:'nowrap' }}>
      {m.label}
    </span>
  )
}

function Input({ label, ...props }) {
  return (
    <div style={{ marginBottom:16 }}>
      {label && <label style={{ display:'block', fontSize:10, color:'#555', letterSpacing:'0.1em', marginBottom:6 }}>{label}</label>}
      <input {...props} style={{ width:'100%', background:'#0d0d0d', border:'1px solid #2a2a2a', borderRadius:8, padding:'9px 12px', color:'#e8ddd0', fontSize:13, outline:'none', boxSizing:'border-box', fontFamily:'Georgia,serif' }} />
    </div>
  )
}

function TextArea({ label, ...props }) {
  return (
    <div style={{ marginBottom:16 }}>
      {label && <label style={{ display:'block', fontSize:10, color:'#555', letterSpacing:'0.1em', marginBottom:6 }}>{label}</label>}
      <textarea {...props} style={{ width:'100%', background:'#0d0d0d', border:'1px solid #2a2a2a', borderRadius:8, padding:'9px 12px', color:'#e8ddd0', fontSize:13, outline:'none', boxSizing:'border-box', fontFamily:'Georgia,serif', resize:'vertical', minHeight:80 }} />
    </div>
  )
}

function Select({ label, children, ...props }) {
  return (
    <div style={{ marginBottom:0 }}>
      {label && <label style={{ display:'block', fontSize:10, color:'#555', letterSpacing:'0.1em', marginBottom:6 }}>{label}</label>}
      <select {...props} style={{ width:'100%', background:'#0d0d0d', border:'1px solid #2a2a2a', borderRadius:8, padding:'9px 12px', color:'#e8ddd0', fontSize:12, outline:'none', boxSizing:'border-box', fontFamily:'Georgia,serif', cursor:'pointer' }}>
        {children}
      </select>
    </div>
  )
}

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768)
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768)
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [])
  return isMobile
}

function ImageUpload({ value, onChange }) {
  const inputRef = useRef()
  const [preview, setPreview] = useState(value || null)
  const [uploading, setUploading] = useState(false)

  const handleFile = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    try {
      const url = await uploadServiceImage(file)
      setPreview(url)
      onChange(url)
    } catch(err) {
      alert('Erro ao fazer upload: ' + err.message)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ display:'block', fontSize:10, color:'#555', letterSpacing:'0.1em', marginBottom:6 }}>FOTO DO SERVIÇO</label>
      <div onClick={() => inputRef.current.click()} style={{ width:'100%', height:120, border:`2px dashed ${preview?G:'#2a2a2a'}`, borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', background:'#0d0d0d', overflow:'hidden' }}>
        {uploading && <span style={{ fontSize:11, color:'#555' }}>Enviando...</span>}
        {!uploading && preview && <img src={preview} alt="" style={{ width:'100%', height:'100%', objectFit:'cover' }} />}
        {!uploading && !preview && <span style={{ fontSize:11, color:'#555' }}>Clique para adicionar foto</span>}
      </div>
      <input ref={inputRef} type="file" accept="image/*" onChange={handleFile} style={{ display:'none' }} />
    </div>
  )
}

export default function Dashboard() {
  const { logout } = useAuth()
  const isMobile = useIsMobile()
  const [tab,           setTab]          = useState('dashboard')
  const [sidebarOpen,   setSidebarOpen]  = useState(true)
  const [appointments,  setAppointments] = useState([])
  const [services,      setServices]     = useState([])
  const [professionals, setProfessionals]= useState([])
  const [cashflow,      setCashflow]     = useState([])
  const [salonSettings, setSalonSettings]= useState(null)
  const [today,         setToday]        = useState(new Date().toISOString().split('T')[0])
  const [filterProf,    setFilterProf]   = useState('')
  const [filterSvc,     setFilterSvc]    = useState('')
  const [loading,       setLoading]      = useState(false)
  const [svcModal,      setSvcModal]     = useState(false)
  const [svcForm,       setSvcForm]      = useState({ name:'', price:'', duration_minutes:'', image_url:'', description:'' })
  const [editSvcModal,  setEditSvcModal] = useState(false)
  const [editSvcForm,   setEditSvcForm]  = useState({ id:'', name:'', price:'', duration_minutes:'', image_url:'', description:'' })
  const [expModal,      setExpModal]     = useState(false)
  const [expForm,       setExpForm]      = useState({ description:'', amount:'' })
  const [profModal,     setProfModal]    = useState(false)
  const [profForm,      setProfForm]     = useState({ name:'', commission_percentage:'' })
  const [editProfModal, setEditProfModal]= useState(false)
  const [editingProf,   setEditingProf]  = useState(null)
  const [editProfForm,  setEditProfForm] = useState({ name:'', commission_percentage:'' })
  const [spcModal,      setSpcModal]     = useState(false)
  const [spcProf,       setSpcProf]      = useState(null)
  const [spcSelected,   setSpcSelected]  = useState([])
  const [lunchModal,    setLunchModal]   = useState(false)
  const [lunchProf,     setLunchProf]    = useState(null)
  const [lunchForm,     setLunchForm]    = useState({ lunch_start:'12:00', lunch_end:'13:00' })
  const [confirmDelete, setConfirmDelete]= useState(null)
  const [settingsForm,  setSettingsForm] = useState(null)
  const [settingsSaving,setSettingsSaving]=useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const [a, s, p, c, ss] = await Promise.all([
        getAllAppointments(today),
        getServices(),
        getProfessionals(),
        getCashFlow(),
        getSalonSettings(),
      ])
      setAppointments(a)
      setServices(s)
      setProfessionals(p)
      setCashflow(c)
      setSalonSettings(ss)
      setSettingsForm({
        open_days: ss.open_days || [1,2,3,4,5,6],
        open_time: ss.open_time?.slice(0,5) || '08:00',
        close_time: ss.close_time?.slice(0,5) || '19:00',
        lunch_start: ss.lunch_start?.slice(0,5) || '12:00',
        lunch_end: ss.lunch_end?.slice(0,5) || '13:00',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [today])

  const changeStatus = async (id, status) => {
    await updateAppointmentStatus(id, status)
    setAppointments(prev => prev.map(a => a.id===id ? {...a, status} : a))
  }

  const saveService = async () => {
    await upsertService({ ...svcForm, price: Number(svcForm.price), duration_minutes: Number(svcForm.duration_minutes), active: true })
    setSvcModal(false)
    setSvcForm({ name:'', price:'', duration_minutes:'', image_url:'', description:'' })
    setServices(await getServices())
  }

  const openEditService = (s) => {
    setEditSvcForm({ id: s.id, name: s.name, price: s.price, duration_minutes: s.duration_minutes, image_url: s.image_url || '', description: s.description || '' })
    setEditSvcModal(true)
  }

  const saveEditService = async () => {
    await upsertService({ id: editSvcForm.id, name: editSvcForm.name, price: Number(editSvcForm.price), duration_minutes: Number(editSvcForm.duration_minutes), image_url: editSvcForm.image_url, description: editSvcForm.description, active: true })
    setEditSvcModal(false)
    setServices(await getServices())
  }

  const saveExpense = async () => {
    await addExpense({ description: expForm.description, amount: Number(expForm.amount) })
    setExpModal(false)
    setExpForm({ description:'', amount:'' })
    setCashflow(await getCashFlow())
  }

  const saveProfessional = async () => {
    await supabase.from('professionals').insert({
      name: profForm.name,
      commission_percentage: Number(profForm.commission_percentage),
      active: true
    })
    setProfModal(false)
    setProfForm({ name:'', commission_percentage:'' })
    setProfessionals(await getProfessionals())
  }

  const openEditProf = (p) => {
    setEditingProf(p)
    setEditProfForm({ name: p.name, commission_percentage: p.commission_percentage })
    setEditProfModal(true)
  }

  const saveEditProf = async () => {
    await supabase.from('professionals').update({
      name: editProfForm.name,
      commission_percentage: Number(editProfForm.commission_percentage)
    }).eq('id', editingProf.id)
    setEditProfModal(false)
    setEditingProf(null)
    setProfessionals(await getProfessionals())
  }

  const deleteProf = async (id) => {
    await supabase.from('professionals').delete().eq('id', id)
    setConfirmDelete(null)
    setProfessionals(await getProfessionals())
  }

  const openEditSpecialties = (prof) => {
    setSpcProf(prof)
    setSpcSelected(prof.professional_services?.map(ps => ps.service_id) || [])
    setSpcModal(true)
  }

  const saveSpecialties = async () => {
    await setProfessionalServices(spcProf.id, spcSelected)
    setSpcModal(false)
    setSpcProf(null)
    setProfessionals(await getProfessionals())
  }

  const toggleSvc = (id) => {
    setSpcSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  const openLunchModal = (prof) => {
    setLunchProf(prof)
    const sched = prof.professional_schedule?.[0]
    setLunchForm({
      lunch_start: sched?.lunch_start?.slice(0,5) || '12:00',
      lunch_end:   sched?.lunch_end?.slice(0,5)   || '13:00',
    })
    setLunchModal(true)
  }

  const saveLunch = async () => {
    await setProfessionalSchedule(lunchProf.id, lunchForm.lunch_start, lunchForm.lunch_end)
    setLunchModal(false)
    setLunchProf(null)
    setProfessionals(await getProfessionals())
  }

  const toggleDay = (day) => {
    setSettingsForm(prev => ({
      ...prev,
      open_days: prev.open_days.includes(day)
        ? prev.open_days.filter(d => d !== day)
        : [...prev.open_days, day].sort()
    }))
  }

  const saveSettings = async () => {
    setSettingsSaving(true)
    try {
      await updateSalonSettings(settingsForm)
      setSalonSettings(settingsForm)
      alert('Configurações salvas!')
    } finally {
      setSettingsSaving(false)
    }
  }

  const filteredAppointments = appointments.filter(a =>
    (!filterProf || a.professional_id === filterProf) &&
    (!filterSvc  || a.service_id      === filterSvc)
  )

  const totalIncome  = cashflow.filter(c => c.type==='income').reduce((s,c)  => s+Number(c.amount), 0)
  const totalExpense = cashflow.filter(c => c.type==='expense').reduce((s,c) => s+Number(c.amount), 0)
  const revenue      = appointments.filter(a => a.status==='completed').reduce((s,a) => s+Number(a.price), 0)
  const confirmed    = appointments.filter(a => a.status==='scheduled').length
  const card         = { background:'#111', border:'1px solid #1e1e1e', borderRadius:12 }

  const actionButton = (label, onClick) => (
    <button onClick={onClick} style={{ padding:'10px 20px', background:`linear-gradient(135deg,${G},#a07850)`, border:'none', borderRadius:8, color:'#0d0d0d', fontSize:11, letterSpacing:'0.08em', cursor:'pointer', fontFamily:'inherit' }}>{label}</button>
  )

  return (
    <div style={{ display:'flex', minHeight:'100vh', background:'#0d0d0d', color:'#e8ddd0', fontFamily:'Georgia,serif' }}>

      {!isMobile && (
        <aside style={{ width:sidebarOpen?240:72, background:'#111', borderRight:'1px solid #222', display:'flex', flexDirection:'column', position:'fixed', inset:'0 auto 0 0', zIndex:100, transition:'width 0.3s', overflow:'hidden' }}>
          <div style={{ display:'flex', alignItems:'center', gap:12, padding:'28px 20px 24px', borderBottom:'1px solid #222', cursor:'pointer' }} onClick={() => setSidebarOpen(!sidebarOpen)}>
            <div style={{ width:36, height:36, borderRadius:'50%', background:`linear-gradient(135deg,${G},#8a6f5e)`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>✦</div>
            {sidebarOpen && <div><div style={{ fontSize:14, letterSpacing:'0.14em', color:G }}>LUMIÈRE</div><div style={{ fontSize:9, color:'#555', letterSpacing:'0.2em' }}>ADMIN</div></div>}
          </div>
          <nav style={{ flex:1, padding:'16px 12px' }}>
            {NAV.map(n => (
              <button key={n.id} onClick={() => setTab(n.id)} style={{ display:'flex', alignItems:'center', gap:14, width:'100%', padding:'10px 12px', marginBottom:4, background:tab===n.id?`linear-gradient(90deg,${G}18,transparent)`:'transparent', border:'none', borderLeft:`2px solid ${tab===n.id?G:'transparent'}`, borderRadius:'0 8px 8px 0', color:tab===n.id?G:'#555', cursor:'pointer', whiteSpace:'nowrap', fontFamily:'inherit' }}>
                <span style={{ fontSize:16, flexShrink:0 }}>{n.icon}</span>
                {sidebarOpen && <span style={{ fontSize:12, letterSpacing:'0.06em' }}>{n.label}</span>}
              </button>
            ))}
          </nav>
          {sidebarOpen && (
            <div style={{ padding:'16px 20px', borderTop:'1px solid #222' }}>
              <button onClick={logout} style={{ width:'100%', padding:'8px', background:'transparent', border:'1px solid #2a2a2a', borderRadius:8, color:'#555', cursor:'pointer', fontSize:11, letterSpacing:'0.08em', fontFamily:'inherit' }}>SAIR</button>
            </div>
          )}
        </aside>
      )}

      <main style={{ flex:1, marginLeft:isMobile?0:(sidebarOpen?240:72), transition:'margin-left 0.3s', display:'flex', flexDirection:'column', paddingBottom:isMobile?72:0 }}>
        <header style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:isMobile?'16px':'20px 32px', borderBottom:'1px solid #1a1a1a', background:'#0d0d0d', position:'sticky', top:0, zIndex:50 }}>
          <div>
            {!isMobile && <div style={{ fontSize:10, color:'#444', letterSpacing:'0.15em', marginBottom:4 }}>{new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}).toUpperCase()}</div>}
            <h1 style={{ fontSize:isMobile?16:20, fontWeight:'normal', margin:0 }}>{NAV.find(n=>n.id===tab)?.label}</h1>
          </div>
          <div style={{ display:'flex', gap:10, alignItems:'center' }}>
            {tab==='appointments' && (
              <input type="date" value={today} onChange={e=>setToday(e.target.value)}
                style={{ background:'#111', border:'1px solid #2a2a2a', borderRadius:8, padding:'7px 12px', color:'#e8ddd0', fontSize:12, fontFamily:'inherit', outline:'none' }} />
            )}
            {tab==='professionals' && actionButton('+ Profissional', () => setProfModal(true))}
            {tab==='services' && actionButton('+ Serviço', () => setSvcModal(true))}
            {tab==='cashflow' && (
              <button onClick={() => setExpModal(true)} style={{ padding:'8px 18px', background:'transparent', border:`1px solid ${G}`, borderRadius:8, color:G, fontSize:11, letterSpacing:'0.08em', cursor:'pointer', fontFamily:'inherit' }}>+ Despesa</button>
            )}
            {isMobile && (
              <button onClick={logout} style={{ padding:'7px 14px', background:'transparent', border:'1px solid #2a2a2a', borderRadius:8, color:'#555', cursor:'pointer', fontSize:11, fontFamily:'inherit' }}>Sair</button>
            )}
          </div>
        </header>

        <div style={{ padding:isMobile?16:32, flex:1 }}>
          {loading && <div style={{ textAlign:'center', color:'#444', padding:60, fontSize:12, letterSpacing:'0.2em' }}>CARREGANDO...</div>}

          {!loading && tab==='dashboard' && (
            <div>
              <div style={{ display:'grid', gridTemplateColumns:isMobile?'repeat(2,1fr)':'repeat(4,1fr)', gap:12, marginBottom:16 }}>
                {[
                  { label:'Agendamentos', value:appointments.length, sub:`${confirmed} aguardando`, icon:'◷', accent:G },
                  { label:'Receita', value:`R$ ${revenue.toFixed(2)}`, sub:'concluídos', icon:'◉', accent:'#4caf50' },
                  { label:'Profissionais', value:professionals.length, sub:'ativas', icon:'◎', accent:'#64b5f6' },
                  { label:'Serviços', value:services.length, sub:'disponíveis', icon:'✦', accent:'#ce93d8' },
                ].map((k,i) => (
                  <div key={i} style={{ ...card, padding:isMobile?'14px':'20px 24px', position:'relative', overflow:'hidden' }}>
                    <div style={{ position:'absolute', top:0, right:0, width:60, height:60, background:`radial-gradient(circle at top right,${k.accent}20,transparent)` }} />
                    <div style={{ fontSize:16, color:k.accent, marginBottom:8 }}>{k.icon}</div>
                    <div style={{ fontSize:isMobile?20:26, marginBottom:4 }}>{k.value}</div>
                    <div style={{ fontSize:9, color:'#555', letterSpacing:'0.06em', marginBottom:2 }}>{k.label.toUpperCase()}</div>
                    <div style={{ fontSize:10, color:'#555' }}>{k.sub}</div>
                  </div>
                ))}
              </div>
              <div style={{ ...card, overflow:'hidden' }}>
                <div style={{ padding:'14px 16px', borderBottom:'1px solid #1a1a1a', display:'flex', justifyContent:'space-between' }}>
                  <span style={{ fontSize:11, color:G, letterSpacing:'0.1em' }}>AGENDAMENTOS DE HOJE</span>
                  <span style={{ fontSize:11, color:'#444' }}>{new Date().toLocaleDateString('pt-BR')}</span>
                </div>
                {appointments.length===0 && <div style={{ padding:32, textAlign:'center', color:'#333', fontSize:12 }}>Nenhum agendamento hoje</div>}
                {appointments.map((a,i) => (
                  <div key={a.id} style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 16px', borderBottom:i<appointments.length-1?'1px solid #161616':'none' }}>
                    <div style={{ width:40, fontSize:11, color:'#666', flexShrink:0 }}>{a.start_time?.slice(0,5)}</div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:12, marginBottom:2, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{a.services?.name}</div>
                      <div style={{ fontSize:11, color:'#555' }}>{a.professionals?.name}</div>
                    </div>
                    <div style={{ fontSize:12, color:'#888', flexShrink:0 }}>R$ {Number(a.price).toFixed(2)}</div>
                    <Badge status={a.status} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && tab==='appointments' && (
            <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
              <div style={{ display:'grid', gridTemplateColumns:isMobile?'1fr':'1fr 1fr', gap:10 }}>
                <Select value={filterProf} onChange={e=>setFilterProf(e.target.value)}>
                  <option value=''>Todas as profissionais</option>
                  {professionals.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
                <Select value={filterSvc} onChange={e=>setFilterSvc(e.target.value)}>
                  <option value=''>Todos os serviços</option>
                  {services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </div>
              {filteredAppointments.length===0 && <div style={{ ...card, padding:32, textAlign:'center', color:'#333', fontSize:12 }}>Nenhum agendamento encontrado</div>}
              {filteredAppointments.map((a) => (
                <div key={a.id} style={{ ...card, padding:16 }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
                    <div>
                      <div style={{ fontSize:13, marginBottom:4 }}>{a.services?.name}</div>
                      <div style={{ fontSize:11, color:'#777' }}>{a.professionals?.name}</div>
                    </div>
                    <Badge status={a.status} />
                  </div>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                    <div style={{ display:'flex', gap:16 }}>
                      <span style={{ fontSize:11, color:'#666' }}>🕐 {a.start_time?.slice(0,5)}</span>
                      <span style={{ fontSize:12, color:'#aaa' }}>R$ {Number(a.price).toFixed(2)}</span>
                    </div>
                    {a.status==='scheduled' && (
                      <div style={{ display:'flex', gap:6 }}>
                        <button onClick={() => changeStatus(a.id,'completed')} style={{ padding:'5px 12px', background:'#1a2e1a', border:'1px solid #4caf5033', borderRadius:6, color:'#4caf50', fontSize:11, cursor:'pointer', fontFamily:'inherit' }}>✓</button>
                        <button onClick={() => changeStatus(a.id,'cancelled')} style={{ padding:'5px 12px', background:'#2e1a1a', border:'1px solid #ef535033', borderRadius:6, color:'#ef5350', fontSize:11, cursor:'pointer', fontFamily:'inherit' }}>✕</button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && tab==='professionals' && (
            <div style={{ display:'grid', gridTemplateColumns:isMobile?'repeat(2,1fr)':'repeat(3,1fr)', gap:12 }}>
              {professionals.length===0 && <div style={{ color:'#333', fontSize:12, padding:32 }}>Nenhuma profissional cadastrada</div>}
              {professionals.map((p,i) => {
                const svcNames = p.professional_services
                  ?.map(ps => services.find(s => s.id === ps.service_id)?.name)
                  .filter(Boolean) || []
                const sched = p.professional_schedule?.[0]
                return (
                  <div key={i} style={{ ...card, padding:isMobile?16:24, textAlign:'center' }}>
                    <div style={{ width:48, height:48, borderRadius:'50%', background:G+'22', border:`2px solid ${G}`, color:G, display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, margin:'0 auto 12px' }}>{p.name[0]}</div>
                    <div style={{ fontSize:13, marginBottom:4 }}>{p.name}</div>
                    <div style={{ fontSize:9, color:'#555', letterSpacing:'0.1em', marginBottom:8 }}>PROFISSIONAL</div>
                    {svcNames.length > 0 && (
                      <div style={{ display:'flex', flexWrap:'wrap', gap:4, justifyContent:'center', marginBottom:8 }}>
                        {svcNames.map((n,j) => (
                          <span key={j} style={{ fontSize:9, padding:'2px 8px', background:G+'18', color:G, borderRadius:20 }}>{n}</span>
                        ))}
                      </div>
                    )}
                    <div style={{ background:'#0d0d0d', borderRadius:8, padding:10, marginBottom:8 }}>
                      <div style={{ fontSize:11, color:'#888', marginBottom:2 }}>Comissão</div>
                      <div style={{ fontSize:18, color:G }}>{p.commission_percentage}%</div>
                    </div>
                    {sched && (
                      <div style={{ background:'#0d0d0d', borderRadius:8, padding:8, marginBottom:8, fontSize:10, color:'#666' }}>
                        🍽 Almoço: {sched.lunch_start?.slice(0,5)} — {sched.lunch_end?.slice(0,5)}
                      </div>
                    )}
                    <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                      <button onClick={() => openEditSpecialties(p)} style={{ width:'100%', padding:'7px', background:'transparent', border:`1px solid ${G}44`, borderRadius:8, color:G, fontSize:10, cursor:'pointer', fontFamily:'inherit', letterSpacing:'0.08em' }}>✦ Especialidades</button>
                      <button onClick={() => openLunchModal(p)} style={{ width:'100%', padding:'7px', background:'transparent', border:'1px solid #64b5f644', borderRadius:8, color:'#64b5f6', fontSize:10, cursor:'pointer', fontFamily:'inherit', letterSpacing:'0.08em' }}>🍽 Almoço</button>
                      <button onClick={() => openEditProf(p)} style={{ width:'100%', padding:'7px', background:`${G}18`, border:`1px solid ${G}44`, borderRadius:8, color:G, fontSize:10, cursor:'pointer', fontFamily:'inherit', letterSpacing:'0.08em' }}>✎ Editar</button>
                      <button onClick={() => setConfirmDelete(p)} style={{ width:'100%', padding:'7px', background:'#2e1a1a', border:'1px solid #ef535033', borderRadius:8, color:'#ef5350', fontSize:10, cursor:'pointer', fontFamily:'inherit', letterSpacing:'0.08em' }}>✕ Excluir</button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {!loading && tab==='services' && (
            <div style={{ display:'grid', gridTemplateColumns:isMobile?'repeat(2,1fr)':'repeat(3,1fr)', gap:12 }}>
              {services.map((s,i) => (
                <div key={i} style={{ ...card, overflow:'hidden' }}>
                  {s.image_url
                    ? <img src={s.image_url} alt={s.name} style={{ width:'100%', height:200, objectFit:'cover' }} />
                    : <div style={{ width:'100%', height:200, background:'#1a1a1a', display:'flex', alignItems:'center', justifyContent:'center', color:'#333', fontSize:24 }}>✦</div>
                  }
                  <div style={{ padding:14 }}>
                    <div style={{ fontSize:13, marginBottom:4 }}>{s.name}</div>
                    {s.description && <div style={{ fontSize:11, color:'#666', marginBottom:6, lineHeight:1.4 }}>{s.description}</div>}
                    <div style={{ fontSize:11, color:'#777', marginBottom:10 }}>{s.duration_minutes} min</div>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                      <div style={{ fontSize:14, color:'#4caf50' }}>R$ {Number(s.price).toFixed(2)}</div>
                      <button onClick={() => openEditService(s)} style={{ padding:'5px 12px', background:'transparent', border:`1px solid ${G}44`, borderRadius:6, color:G, fontSize:11, cursor:'pointer', fontFamily:'inherit' }}>Editar</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && tab==='cashflow' && (
            <div>
              <div style={{ display:'grid', gridTemplateColumns:isMobile?'1fr':'repeat(3,1fr)', gap:12, marginBottom:16 }}>
                {[
                  { label:'Receita Total',  value:`R$ ${totalIncome.toFixed(2)}`,               color:'#4caf50' },
                  { label:'Despesas',       value:`R$ ${totalExpense.toFixed(2)}`,               color:'#ef5350' },
                  { label:'Lucro Líquido',  value:`R$ ${(totalIncome-totalExpense).toFixed(2)}`, color:G },
                ].map((c,i) => (
                  <div key={i} style={{ ...card, padding:16 }}>
                    <div style={{ fontSize:10, color:'#555', letterSpacing:'0.12em', marginBottom:6 }}>{c.label.toUpperCase()}</div>
                    <div style={{ fontSize:22, color:c.color }}>{c.value}</div>
                  </div>
                ))}
              </div>
              <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                {cashflow.map((c,i) => (
                  <div key={i} style={{ ...card, padding:14, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                    <div>
                      <div style={{ fontSize:12, color:'#ccc', marginBottom:4 }}>{c.description||'—'}</div>
                      <div style={{ fontSize:10, color:'#555' }}>{new Date(c.created_at).toLocaleDateString('pt-BR')}</div>
                    </div>
                    <div style={{ textAlign:'right' }}>
                      <div style={{ fontSize:14, color:c.type==='income'?'#4caf50':'#ef5350', marginBottom:4 }}>{c.type==='income'?'+':'-'} R$ {Number(c.amount).toFixed(2)}</div>
                      <span style={{ fontSize:9, padding:'2px 8px', borderRadius:20, background:c.type==='income'?'#1a2e1a':'#2e1a1a', color:c.type==='income'?'#4caf50':'#ef5350' }}>{c.type==='income'?'receita':'despesa'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && tab==='settings' && settingsForm && (
            <div style={{ maxWidth:600 }}>
              <div style={{ ...card, padding:24, marginBottom:16 }}>
                <div style={{ fontSize:12, color:G, letterSpacing:'0.1em', marginBottom:20 }}>DIAS DE FUNCIONAMENTO</div>
                <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:8 }}>
                  {DAYS.map((d,i) => (
                    <div key={i} onClick={() => toggleDay(i)} style={{ width:44, height:44, borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', background: settingsForm.open_days.includes(i)?G:'#0d0d0d', color: settingsForm.open_days.includes(i)?'#0d0d0d':'#555', border:`2px solid ${settingsForm.open_days.includes(i)?G:'#2a2a2a'}`, fontSize:11, fontFamily:'inherit', transition:'all 0.2s' }}>
                      {d}
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ ...card, padding:24, marginBottom:16 }}>
                <div style={{ fontSize:12, color:G, letterSpacing:'0.1em', marginBottom:20 }}>HORÁRIO DE FUNCIONAMENTO</div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
                  <Input label="ABERTURA" type="time" value={settingsForm.open_time} onChange={e=>setSettingsForm({...settingsForm,open_time:e.target.value})} />
                  <Input label="FECHAMENTO" type="time" value={settingsForm.close_time} onChange={e=>setSettingsForm({...settingsForm,close_time:e.target.value})} />
                </div>
              </div>
              <div style={{ ...card, padding:24, marginBottom:24 }}>
                <div style={{ fontSize:12, color:G, letterSpacing:'0.1em', marginBottom:8 }}>ALMOÇO PADRÃO DO SALÃO</div>
                <div style={{ fontSize:11, color:'#555', marginBottom:16 }}>Usado quando a profissional não tem horário individual configurado</div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
                  <Input label="INÍCIO" type="time" value={settingsForm.lunch_start} onChange={e=>setSettingsForm({...settingsForm,lunch_start:e.target.value})} />
                  <Input label="FIM" type="time" value={settingsForm.lunch_end} onChange={e=>setSettingsForm({...settingsForm,lunch_end:e.target.value})} />
                </div>
              </div>
              <button onClick={saveSettings} disabled={settingsSaving} style={{ width:'100%', padding:'12px', background:`linear-gradient(135deg,${G},#a07850)`, border:'none', borderRadius:8, color:'#0d0d0d', fontSize:12, letterSpacing:'0.1em', cursor:'pointer', fontFamily:'inherit' }}>
                {settingsSaving ? 'SALVANDO...' : 'SALVAR CONFIGURAÇÕES'}
              </button>
            </div>
          )}
        </div>
      </main>

      {isMobile && (
        <nav style={{ position:'fixed', bottom:0, left:0, right:0, background:'#111', borderTop:'1px solid #222', display:'flex', zIndex:100 }}>
          {NAV.map(n => (
            <button key={n.id} onClick={() => setTab(n.id)} style={{ flex:1, padding:'10px 0', background:'transparent', border:'none', color:tab===n.id?G:'#444', cursor:'pointer', display:'flex', flexDirection:'column', alignItems:'center', gap:4, fontFamily:'inherit' }}>
              <span style={{ fontSize:18 }}>{n.icon}</span>
              <span style={{ fontSize:8, letterSpacing:'0.06em' }}>{n.label.toUpperCase()}</span>
            </button>
          ))}
        </nav>
      )}

      {lunchModal && (
        <div style={{ position:'fixed', inset:0, background:'#000a', display:'flex', alignItems:'center', justifyContent:'center', zIndex:200, padding:16 }}>
          <div style={{ background:'#111', border:'1px solid #2a2a2a', borderRadius:12, padding:24, width:'100%', maxWidth:360, fontFamily:'Georgia,serif' }}>
            <div style={{ fontSize:14, color:'#64b5f6', letterSpacing:'0.1em', marginBottom:8 }}>HORÁRIO DE ALMOÇO</div>
            <div style={{ fontSize:11, color:'#555', marginBottom:20 }}>{lunchProf?.name}</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
              <Input label="INÍCIO" type="time" value={lunchForm.lunch_start} onChange={e=>setLunchForm({...lunchForm,lunch_start:e.target.value})} />
              <Input label="FIM" type="time" value={lunchForm.lunch_end} onChange={e=>setLunchForm({...lunchForm,lunch_end:e.target.value})} />
            </div>
            <div style={{ display:'flex', gap:10, marginTop:8 }}>
              <button onClick={() => setLunchModal(false)} style={{ flex:1, padding:'10px', background:'transparent', border:'1px solid #2a2a2a', borderRadius:8, color:'#555', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Cancelar</button>
              <button onClick={saveLunch} style={{ flex:1, padding:'10px', background:'#1a2a3a', border:'1px solid #64b5f644', borderRadius:8, color:'#64b5f6', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Salvar</button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div style={{ position:'fixed', inset:0, background:'#000a', display:'flex', alignItems:'center', justifyContent:'center', zIndex:200, padding:16 }}>
          <div style={{ background:'#111', border:'1px solid #2a2a2a', borderRadius:12, padding:24, width:'100%', maxWidth:360, fontFamily:'Georgia,serif' }}>
            <div style={{ fontSize:14, color:'#ef5350', letterSpacing:'0.1em', marginBottom:12 }}>EXCLUIR PROFISSIONAL</div>
            <div style={{ fontSize:13, color:'#888', marginBottom:24 }}>Tem certeza que deseja excluir <span style={{ color:'#e8ddd0' }}>{confirmDelete.name}</span>? Esta ação não pode ser desfeita.</div>
            <div style={{ display:'flex', gap:10 }}>
              <button onClick={() => setConfirmDelete(null)} style={{ flex:1, padding:'10px', background:'transparent', border:'1px solid #2a2a2a', borderRadius:8, color:'#555', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Cancelar</button>
              <button onClick={() => deleteProf(confirmDelete.id)} style={{ flex:1, padding:'10px', background:'#2e1a1a', border:'1px solid #ef535033', borderRadius:8, color:'#ef5350', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Excluir</button>
            </div>
          </div>
        </div>
      )}

      {editProfModal && (
        <div style={{ position:'fixed', inset:0, background:'#000a', display:'flex', alignItems:'center', justifyContent:'center', zIndex:200, padding:16 }}>
          <div style={{ background:'#111', border:'1px solid #2a2a2a', borderRadius:12, padding:24, width:'100%', maxWidth:360, fontFamily:'Georgia,serif' }}>
            <div style={{ fontSize:14, color:G, letterSpacing:'0.1em', marginBottom:24 }}>EDITAR PROFISSIONAL</div>
            <Input label="NOME" value={editProfForm.name} onChange={e=>setEditProfForm({...editProfForm,name:e.target.value})} />
            <Input label="COMISSÃO (%)" type="number" value={editProfForm.commission_percentage} onChange={e=>setEditProfForm({...editProfForm,commission_percentage:e.target.value})} />
            <div style={{ display:'flex', gap:10, marginTop:8 }}>
              <button onClick={() => setEditProfModal(false)} style={{ flex:1, padding:'10px', background:'transparent', border:'1px solid #2a2a2a', borderRadius:8, color:'#555', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Cancelar</button>
              <button onClick={saveEditProf} style={{ flex:1, padding:'10px', background:`linear-gradient(135deg,${G},#a07850)`, border:'none', borderRadius:8, color:'#0d0d0d', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Salvar</button>
            </div>
          </div>
        </div>
      )}

      {spcModal && (
        <div style={{ position:'fixed', inset:0, background:'#000a', display:'flex', alignItems:'center', justifyContent:'center', zIndex:200, padding:16 }}>
          <div style={{ background:'#111', border:'1px solid #2a2a2a', borderRadius:12, padding:24, width:'100%', maxWidth:400, fontFamily:'Georgia,serif' }}>
            <div style={{ fontSize:14, color:G, letterSpacing:'0.1em', marginBottom:8 }}>ESPECIALIDADES</div>
            <div style={{ fontSize:11, color:'#555', marginBottom:20 }}>{spcProf?.name}</div>
            <div style={{ display:'flex', flexDirection:'column', gap:8, maxHeight:300, overflowY:'auto', marginBottom:20 }}>
              {services.map(s => (
                <div key={s.id} onClick={() => toggleSvc(s.id)} style={{ display:'flex', alignItems:'center', gap:12, padding:'10px 14px', background:spcSelected.includes(s.id)?G+'18':'#0d0d0d', border:`1px solid ${spcSelected.includes(s.id)?G+'44':'#2a2a2a'}`, borderRadius:8, cursor:'pointer' }}>
                  <div style={{ width:16, height:16, borderRadius:4, border:`2px solid ${spcSelected.includes(s.id)?G:'#444'}`, background:spcSelected.includes(s.id)?G:'transparent', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                    {spcSelected.includes(s.id) && <span style={{ fontSize:10, color:'#0d0d0d' }}>✓</span>}
                  </div>
                  <span style={{ fontSize:12, color:spcSelected.includes(s.id)?G:'#888' }}>{s.name}</span>
                </div>
              ))}
            </div>
            <div style={{ display:'flex', gap:10 }}>
              <button onClick={() => setSpcModal(false)} style={{ flex:1, padding:'10px', background:'transparent', border:'1px solid #2a2a2a', borderRadius:8, color:'#555', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Cancelar</button>
              <button onClick={saveSpecialties} style={{ flex:1, padding:'10px', background:`linear-gradient(135deg,${G},#a07850)`, border:'none', borderRadius:8, color:'#0d0d0d', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Salvar</button>
            </div>
          </div>
        </div>
      )}

      {svcModal && (
        <div style={{ position:'fixed', inset:0, background:'#000a', display:'flex', alignItems:'center', justifyContent:'center', zIndex:200, padding:16 }}>
          <div style={{ background:'#111', border:'1px solid #2a2a2a', borderRadius:12, padding:24, width:'100%', maxWidth:360, fontFamily:'Georgia,serif', maxHeight:'90vh', overflowY:'auto' }}>
            <div style={{ fontSize:14, color:G, letterSpacing:'0.1em', marginBottom:24 }}>NOVO SERVIÇO</div>
            <ImageUpload value={svcForm.image_url} onChange={url => setSvcForm({...svcForm, image_url: url})} />
            <Input label="NOME" value={svcForm.name} onChange={e=>setSvcForm({...svcForm,name:e.target.value})} />
            <TextArea label="DESCRIÇÃO" value={svcForm.description} onChange={e=>setSvcForm({...svcForm,description:e.target.value})} placeholder="Descreva o serviço..." />
            <Input label="PREÇO (R$)" type="number" value={svcForm.price} onChange={e=>setSvcForm({...svcForm,price:e.target.value})} />
            <Input label="DURAÇÃO (minutos)" type="number" value={svcForm.duration_minutes} onChange={e=>setSvcForm({...svcForm,duration_minutes:e.target.value})} />
            <div style={{ display:'flex', gap:10, marginTop:8 }}>
              <button onClick={() => setSvcModal(false)} style={{ flex:1, padding:'10px', background:'transparent', border:'1px solid #2a2a2a', borderRadius:8, color:'#555', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Cancelar</button>
              <button onClick={saveService} style={{ flex:1, padding:'10px', background:`linear-gradient(135deg,${G},#a07850)`, border:'none', borderRadius:8, color:'#0d0d0d', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Salvar</button>
            </div>
          </div>
        </div>
      )}

      {editSvcModal && (
        <div style={{ position:'fixed', inset:0, background:'#000a', display:'flex', alignItems:'center', justifyContent:'center', zIndex:200, padding:16 }}>
          <div style={{ background:'#111', border:'1px solid #2a2a2a', borderRadius:12, padding:24, width:'100%', maxWidth:360, fontFamily:'Georgia,serif', maxHeight:'90vh', overflowY:'auto' }}>
            <div style={{ fontSize:14, color:G, letterSpacing:'0.1em', marginBottom:24 }}>EDITAR SERVIÇO</div>
            <ImageUpload value={editSvcForm.image_url} onChange={url => setEditSvcForm({...editSvcForm, image_url: url})} />
            <Input label="NOME" value={editSvcForm.name} onChange={e=>setEditSvcForm({...editSvcForm,name:e.target.value})} />
            <TextArea label="DESCRIÇÃO" value={editSvcForm.description} onChange={e=>setEditSvcForm({...editSvcForm,description:e.target.value})} placeholder="Descreva o serviço..." />
            <Input label="PREÇO (R$)" type="number" value={editSvcForm.price} onChange={e=>setEditSvcForm({...editSvcForm,price:e.target.value})} />
            <Input label="DURAÇÃO (minutos)" type="number" value={editSvcForm.duration_minutes} onChange={e=>setEditSvcForm({...editSvcForm,duration_minutes:e.target.value})} />
            <div style={{ display:'flex', gap:10, marginTop:8 }}>
              <button onClick={() => setEditSvcModal(false)} style={{ flex:1, padding:'10px', background:'transparent', border:'1px solid #2a2a2a', borderRadius:8, color:'#555', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Cancelar</button>
              <button onClick={saveEditService} style={{ flex:1, padding:'10px', background:`linear-gradient(135deg,${G},#a07850)`, border:'none', borderRadius:8, color:'#0d0d0d', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Salvar</button>
            </div>
          </div>
        </div>
      )}

      {profModal && (
        <div style={{ position:'fixed', inset:0, background:'#000a', display:'flex', alignItems:'center', justifyContent:'center', zIndex:200, padding:16 }}>
          <div style={{ background:'#111', border:'1px solid #2a2a2a', borderRadius:12, padding:24, width:'100%', maxWidth:360, fontFamily:'Georgia,serif' }}>
            <div style={{ fontSize:14, color:G, letterSpacing:'0.1em', marginBottom:24 }}>NOVA PROFISSIONAL</div>
            <Input label="NOME" value={profForm.name} onChange={e=>setProfForm({...profForm,name:e.target.value})} />
            <Input label="COMISSÃO (%)" type="number" value={profForm.commission_percentage} onChange={e=>setProfForm({...profForm,commission_percentage:e.target.value})} />
            <div style={{ display:'flex', gap:10, marginTop:8 }}>
              <button onClick={() => setProfModal(false)} style={{ flex:1, padding:'10px', background:'transparent', border:'1px solid #2a2a2a', borderRadius:8, color:'#555', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Cancelar</button>
              <button onClick={saveProfessional} style={{ flex:1, padding:'10px', background:`linear-gradient(135deg,${G},#a07850)`, border:'none', borderRadius:8, color:'#0d0d0d', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Salvar</button>
            </div>
          </div>
        </div>
      )}

      {expModal && (
        <div style={{ position:'fixed', inset:0, background:'#000a', display:'flex', alignItems:'center', justifyContent:'center', zIndex:200, padding:16 }}>
          <div style={{ background:'#111', border:'1px solid #2a2a2a', borderRadius:12, padding:24, width:'100%', maxWidth:360, fontFamily:'Georgia,serif' }}>
            <div style={{ fontSize:14, color:'#ef5350', letterSpacing:'0.1em', marginBottom:24 }}>NOVA DESPESA</div>
            <Input label="DESCRIÇÃO" value={expForm.description} onChange={e=>setExpForm({...expForm,description:e.target.value})} />
            <Input label="VALOR (R$)" type="number" value={expForm.amount} onChange={e=>setExpForm({...expForm,amount:e.target.value})} />
            <div style={{ display:'flex', gap:10, marginTop:8 }}>
              <button onClick={() => setExpModal(false)} style={{ flex:1, padding:'10px', background:'transparent', border:'1px solid #2a2a2a', borderRadius:8, color:'#555', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Cancelar</button>
              <button onClick={saveExpense} style={{ flex:1, padding:'10px', background:'#2e1a1a', border:'1px solid #ef535033', borderRadius:8, color:'#ef5350', cursor:'pointer', fontFamily:'inherit', fontSize:12 }}>Salvar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
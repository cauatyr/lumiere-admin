import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)

export const signIn = (email, password) =>
  supabase.auth.signInWithPassword({ email, password })

export const signUp = (email, password) =>
  supabase.auth.signUp({ email, password })

export const signOut = () =>
  supabase.auth.signOut()

export const getProfile = async (userId) => {
  const { data, error } = await supabase
    .from('profiles').select('*').eq('id', userId).single()
  if (error) throw error
  return data
}

export const createProfile = async (userId, role = 'client') => {
  const { data, error } = await supabase
    .from('profiles').insert({ id: userId, role }).select().single()
  if (error) throw error
  return data
}

export const getServices = async () => {
  const { data, error } = await supabase
    .from('services').select('*').eq('active', true).order('name')
  if (error) throw error
  return data
}

export const upsertService = async (service) => {
  const { data, error } = await supabase
    .from('services').upsert(service).select().single()
  if (error) throw error
  return data
}

export const uploadServiceImage = async (file) => {
  const ext = file.name.split('.').pop()
  const fileName = `${Date.now()}.${ext}`
  const { error } = await supabase.storage
    .from('services')
    .upload(fileName, file, { upsert: true })
  if (error) throw error
  const { data } = supabase.storage.from('services').getPublicUrl(fileName)
  return data.publicUrl
}

export const getProfessionals = async () => {
  const { data, error } = await supabase
    .from('professionals')
    .select('*, professional_services(service_id), professional_schedule(lunch_start, lunch_end)')
    .eq('active', true)
    .order('name')
  if (error) throw error
  return data
}

export const getProfessionalsByService = async (serviceId) => {
  const { data, error } = await supabase
    .from('professional_services')
    .select('professionals(*)')
    .eq('service_id', serviceId)
  if (error) throw error
  return data.map(d => d.professionals).filter(Boolean)
}

export const setProfessionalServices = async (professionalId, serviceIds) => {
  await supabase.from('professional_services').delete().eq('professional_id', professionalId)
  if (serviceIds.length === 0) return
  const { error } = await supabase.from('professional_services').insert(
    serviceIds.map(service_id => ({ professional_id: professionalId, service_id }))
  )
  if (error) throw error
}

export const setProfessionalSchedule = async (professionalId, lunchStart, lunchEnd) => {
  const { data: existing } = await supabase
    .from('professional_schedule')
    .select('id')
    .eq('professional_id', professionalId)
    .single()

  if (existing) {
    await supabase.from('professional_schedule')
      .update({ lunch_start: lunchStart, lunch_end: lunchEnd, updated_at: new Date().toISOString() })
      .eq('professional_id', professionalId)
  } else {
    await supabase.from('professional_schedule')
      .insert({ professional_id: professionalId, lunch_start: lunchStart, lunch_end: lunchEnd })
  }
}

export const getSalonSettings = async () => {
  const { data, error } = await supabase
    .from('salon_settings').select('*').single()
  if (error) throw error
  return data
}

export const updateSalonSettings = async (settings) => {
  const { data: existing } = await supabase
    .from('salon_settings').select('id').single()
  if (existing) {
    await supabase.from('salon_settings').update(settings).eq('id', existing.id)
  } else {
    await supabase.from('salon_settings').insert(settings)
  }
}

export const getAllAppointments = async (date) => {
  let q = supabase
    .from('appointments')
    .select('*, professionals(id,name), services(id,name,duration_minutes)')
    .order('start_time')
  if (date) q = q.eq('appointment_date', date)
  const { data, error } = await q
  if (error) throw error
  return data
}

export const getMyAppointments = async () => {
  const { data, error } = await supabase
    .from('appointments')
    .select('*, professionals(id,name), services(id,name,duration_minutes)')
    .order('appointment_date').order('start_time')
  if (error) throw error
  return data
}

export const createAppointment = async ({ serviceId, professionalId, date, startTime, endTime, price }) => {
  const { data: { user } } = await supabase.auth.getUser()
  const { data, error } = await supabase
    .from('appointments')
    .insert({
      client_id: user.id,
      service_id: serviceId,
      professional_id: professionalId,
      appointment_date: date,
      start_time: startTime,
      end_time: endTime,
      price,
      status: 'scheduled',
    }).select().single()
  if (error) throw error
  return data
}

export const updateAppointmentStatus = async (id, status) => {
  const { data, error } = await supabase
    .from('appointments').update({ status }).eq('id', id).select().single()
  if (error) throw error
  return data
}

export const getCashFlow = async ({ from, to } = {}) => {
  let q = supabase.from('cash_flow').select('*').order('created_at', { ascending: false })
  if (from) q = q.gte('created_at', from)
  if (to)   q = q.lte('created_at', to)
  const { data, error } = await q
  if (error) throw error
  return data
}

export const addExpense = async ({ description, amount }) => {
  const { data, error } = await supabase
    .from('cash_flow').insert({ type: 'expense', description, amount }).select().single()
  if (error) throw error
  return data
}
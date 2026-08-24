import { Router } from 'express'
import { admin } from '../lib.js'
import { audit } from '../services/audit.js'

const r = Router()
const roles = new Set(['super_admin', 'management', 'finance', 'project_manager', 'viewer'])

async function ensureInitialAdmin(req) {
  const { count, error } = await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'super_admin').eq('status', 'active')
  if (error) throw error
  if (Number(count || 0) === 0) {
    const { data, error: updateError } = await admin.from('profiles').upsert({ id: req.user.id, full_name: req.user.user_metadata?.full_name || req.user.email, role: 'super_admin', status: 'active' }).select().single()
    if (updateError) throw updateError
    req.profile = data
  }
}

r.get('/me', async (req, res, next) => {
  try {
    await ensureInitialAdmin(req)
    res.json({ user: { id: req.user.id, email: req.user.email }, profile: req.profile })
  } catch (e) { next(e) }
})

r.get('/', async (req, res, next) => {
  try {
    if (req.profile.role !== 'super_admin') return res.status(403).json({ error: 'Only Super Admin can manage users.' })
    const [{ data: listed, error: authError }, { data: profiles, error: profileError }] = await Promise.all([
      admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      admin.from('profiles').select('*').order('created_at', { ascending: true })
    ])
    if (authError) throw authError
    if (profileError) throw profileError
    const byId = new Map((profiles || []).map(p => [p.id, p]))
    res.json((listed?.users || []).map(u => ({ id: u.id, email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, ...byId.get(u.id) })))
  } catch (e) { next(e) }
})

r.post('/', async (req, res, next) => {
  try {
    if (req.profile.role !== 'super_admin') return res.status(403).json({ error: 'Only Super Admin can create users.' })
    const { email, password, full_name, role = 'viewer', status = 'active' } = req.body || {}
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' })
    if (!roles.has(role)) return res.status(400).json({ error: 'Invalid role.' })
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: full_name || email } })
    if (error) throw error
    const { data: profile, error: profileError } = await admin.from('profiles').upsert({ id: data.user.id, full_name: full_name || email, role, status }).select().single()
    if (profileError) throw profileError
    await audit(req, 'create', 'users', data.user.id, null, { email, ...profile })
    res.status(201).json({ id: data.user.id, email: data.user.email, ...profile })
  } catch (e) { next(e) }
})

r.put('/:id', async (req, res, next) => {
  try {
    if (req.profile.role !== 'super_admin') return res.status(403).json({ error: 'Only Super Admin can update users.' })
    const { full_name, role, status, password } = req.body || {}
    if (role && !roles.has(role)) return res.status(400).json({ error: 'Invalid role.' })
    if (req.params.id === req.user.id && (status === 'inactive' || (role && role !== 'super_admin'))) {
      return res.status(409).json({ error: 'You cannot deactivate yourself or remove your own Super Admin role.' })
    }
    const { data: before } = await admin.from('profiles').select('*').eq('id', req.params.id).maybeSingle()
    if (!before) return res.status(404).json({ error: 'User profile not found.' })
    const update = {}
    if (full_name !== undefined) update.full_name = full_name
    if (role !== undefined) update.role = role
    if (status !== undefined) update.status = status
    const { data: profile, error } = await admin.from('profiles').update(update).eq('id', req.params.id).select().single()
    if (error) throw error
    if (password) {
      const { error: authError } = await admin.auth.admin.updateUserById(req.params.id, { password })
      if (authError) throw authError
    }
    await audit(req, 'update', 'users', req.params.id, before, { ...profile, password_changed: Boolean(password) })
    res.json(profile)
  } catch (e) { next(e) }
})

r.delete('/:id', async (req, res, next) => {
  try {
    if (req.profile.role !== 'super_admin') return res.status(403).json({ error: 'Only Super Admin can delete users.' })
    if (req.params.id === req.user.id) return res.status(409).json({ error: 'You cannot delete your own user account.' })
    const { data: before } = await admin.from('profiles').select('*').eq('id', req.params.id).maybeSingle()
    if (!before) return res.status(404).json({ error: 'User profile not found.' })
    if (before.role === 'super_admin') {
      const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'super_admin').eq('status', 'active')
      if (Number(count || 0) <= 1) return res.status(409).json({ error: 'The last active Super Admin cannot be deleted.' })
    }
    const { data: profile, error } = await admin.from('profiles').update({ status: 'inactive' }).eq('id', req.params.id).select().single()
    if (error) throw error
    await audit(req, 'deactivate', 'users', req.params.id, before, profile)
    res.json({ deactivated: true, profile })
  } catch (e) { next(e) }
})

export default r

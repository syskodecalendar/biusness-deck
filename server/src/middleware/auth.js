import { admin } from '../lib.js'

export async function requireAuth(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim()
    if (!token) return res.status(401).json({ error: 'Missing bearer token' })

    // Validate the browser's Supabase access token using the trusted server-side
    // Supabase client. The API no longer depends on a separate server anon key.
    const { data: { user }, error } = await admin.auth.getUser(token)
    if (error || !user) {
      return res.status(401).json({ error: 'Invalid or expired Supabase session' })
    }

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()

    if (profileError) throw profileError

    req.user = user
    req.profile = profile || { id: user.id, role: 'viewer', status: 'active' }

    if (req.profile.status === 'inactive') {
      return res.status(403).json({ error: 'User account is inactive' })
    }

    next()
  } catch (error) {
    next(error)
  }
}

export const allow = (...roles) => (req, res, next) => (
  roles.includes(req.profile?.role)
    ? next()
    : res.status(403).json({ error: 'Insufficient permission' })
)

import { Router } from 'express'
import { admin } from '../lib.js'
import { pageParams, clean } from '../utils/query.js'
import { audit } from '../services/audit.js'

const r = Router()

const defs = {
  clients: { search: ['company_name', 'contact_person', 'email'], order: 'company_name' },
  vendors: { search: ['company_name', 'contact_person', 'email'], order: 'company_name' },
  projects: { search: ['project_name', 'project_code', 'reference_no'], order: 'created_at', select: '*, clients(company_name)' },
  'project-vendors': { table: 'project_vendors', order: 'created_at', select: '*, vendors(company_name), projects(project_name,project_code)' },
  'client-receipts': { table: 'client_receipts', order: 'payment_date', select: '*, projects(project_name,project_code), clients(company_name), client_invoices(invoice_number)' },
  'vendor-payments': { table: 'vendor_payments', order: 'payment_date', select: '*, projects(project_name,project_code), vendors(company_name), vendor_bills(bill_number)' },
  expenses: { order: 'expense_date', select: '*, projects(project_name,project_code)' },
  'client-invoices': { table: 'client_invoices', order: 'invoice_date', select: '*, projects(project_name,project_code), clients(company_name)' },
  'vendor-bills': { table: 'vendor_bills', order: 'bill_date', select: '*, projects(project_name,project_code), vendors(company_name)' }
}

const softDeleteTables = new Set(['client_receipts', 'vendor_payments', 'expenses'])
const updatedAtTables = new Set(['clients', 'vendors', 'projects', 'project_vendors', 'client_invoices', 'vendor_bills'])
const financeTables = new Set(['client_receipts', 'vendor_payments', 'expenses', 'client_invoices', 'vendor_bills'])
const deliveryTables = new Set(['projects', 'project_vendors'])

function canWrite(req, table) {
  const role = req.profile?.role
  if (role === 'super_admin' || role === 'management') return true
  if (role === 'finance') return financeTables.has(table) || table === 'clients' || table === 'vendors'
  if (role === 'project_manager') return deliveryTables.has(table) || table === 'clients' || table === 'vendors'
  return false
}

function guardWrite(req, res, table) {
  if (canWrite(req, table)) return true
  res.status(403).json({ error: 'Your role does not allow changes to this section.' })
  return false
}

function mutationError(res, error) {
  if (error?.code === '23503') {
    return res.status(409).json({ error: 'This record is used by other records. Remove or reassign the linked records first.' })
  }
  if (error?.code === '23505') {
    return res.status(409).json({ error: 'A record with the same unique value already exists.' })
  }
  throw error
}

async function linkedProjectFinancialCount(projectId) {
  const tables = ['client_invoices', 'client_receipts', 'vendor_bills', 'vendor_payments', 'expenses']
  let total = 0
  for (const table of tables) {
    const { count, error } = await admin.from(table).select('id', { count: 'exact', head: true }).eq('project_id', projectId)
    if (error) throw error
    total += Number(count || 0)
  }
  return total
}

for (const [path, d] of Object.entries(defs)) {
  const table = d.table || path
  const base = `/${path}`

  r.get(base, async (req, res, next) => {
    try {
      const { page, limit, from, to } = pageParams(req)
      let q = admin.from(table).select(d.select || '*', { count: 'exact' }).range(from, to).order(d.order || 'created_at', { ascending: false })
      if (softDeleteTables.has(table) && req.query.include_inactive !== 'true') q = q.eq('is_active', true)
      if (req.query.project_id) q = q.eq('project_id', req.query.project_id)
      if (req.query.vendor_id) q = q.eq('vendor_id', req.query.vendor_id)
      if (req.query.client_id) q = q.eq('client_id', req.query.client_id)
      if (req.query.status) q = q.eq(path === 'projects' ? 'project_status' : 'status', req.query.status)
      const { data, error, count } = await q
      if (error) throw error
      res.json({ data, count, page, limit })
    } catch (e) { next(e) }
  })

  r.get(`${base}/:id`, async (req, res, next) => {
    try {
      const { data, error } = await admin.from(table).select(d.select || '*').eq('id', req.params.id).single()
      if (error) throw error
      res.json(data)
    } catch (e) { next(e) }
  })

  r.post(base, async (req, res, next) => {
    try {
      if (!guardWrite(req, res, table)) return
      const payload = clean(req.body)
      const { data, error } = await admin.from(table).insert(payload).select().single()
      if (error) return mutationError(res, error)
      await audit(req, 'create', table, data.id, null, data)
      res.status(201).json(data)
    } catch (e) { next(e) }
  })

  r.put(`${base}/:id`, async (req, res, next) => {
    try {
      if (!guardWrite(req, res, table)) return
      const { data: before } = await admin.from(table).select('*').eq('id', req.params.id).maybeSingle()
      if (!before) return res.status(404).json({ error: 'Record not found' })
      if (before.source === 'zoho') return res.status(409).json({ error: 'Zoho-synced records are read-only in Business Deck. Update them in Zoho Books and sync again.' })
      const updatePayload = clean(req.body)
      if (updatedAtTables.has(table)) updatePayload.updated_at = new Date().toISOString()
      const { data, error } = await admin.from(table).update(updatePayload).eq('id', req.params.id).select().single()
      if (error) return mutationError(res, error)
      await audit(req, 'update', table, data.id, before, data)
      res.json(data)
    } catch (e) { next(e) }
  })

  if (softDeleteTables.has(table)) {
    r.patch(`${base}/:id/active`, async (req, res, next) => {
      try {
        if (!guardWrite(req, res, table)) return
        const { data: before } = await admin.from(table).select('*').eq('id', req.params.id).maybeSingle()
        if (!before) return res.status(404).json({ error: 'Record not found' })
        if (before.source === 'zoho') return res.status(409).json({ error: 'Zoho-synced records cannot be activated/deactivated manually.' })
        const isActive = req.body?.is_active !== false
        const { data, error } = await admin.from(table).update({ is_active: isActive }).eq('id', req.params.id).select().single()
        if (error) throw error
        await audit(req, isActive ? 'restore' : 'deactivate', table, data.id, before, data)
        res.json(data)
      } catch (e) { next(e) }
    })
  }

  r.delete(`${base}/:id`, async (req, res, next) => {
    try {
      if (!guardWrite(req, res, table)) return
      const { data: before } = await admin.from(table).select('*').eq('id', req.params.id).maybeSingle()
      if (!before) return res.status(404).json({ error: 'Record not found' })
      if (before.source === 'zoho') return res.status(409).json({ error: 'Zoho-synced records cannot be deleted in Business Deck. Void/delete them in Zoho Books and sync again.' })

      if (table === 'projects') {
        const linked = await linkedProjectFinancialCount(req.params.id)
        if (linked > 0) return res.status(409).json({ error: 'This project has financial history. Remove/correct its linked finance records before deleting the project.' })
      }

      if (softDeleteTables.has(table) && req.query.hard !== 'true') {
        const { data, error } = await admin.from(table).update({ is_active: false }).eq('id', req.params.id).select().single()
        if (error) throw error
        await audit(req, 'deactivate', table, data.id, before, data)
        return res.json({ deleted: false, deactivated: true, data })
      }

      const { error } = await admin.from(table).delete().eq('id', req.params.id)
      if (error) return mutationError(res, error)
      await audit(req, 'delete', table, req.params.id, before, null)
      res.status(204).end()
    } catch (e) { next(e) }
  })
}

export default r

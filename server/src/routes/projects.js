import { Router } from 'express'
import { admin } from '../lib.js'

const r = Router()
r.get('/:id/summary', async (req, res, next) => {
  try {
    const id = req.params.id
    const [p, f, pv, cr, vp, ex, docs, ci, vb] = await Promise.all([
      admin.from('projects').select('*, clients(*)').eq('id', id).single(),
      admin.from('project_financials').select('*').eq('id', id).single(),
      admin.from('project_vendors').select('*,vendors(*)').eq('project_id', id).order('created_at', { ascending: false }),
      admin.from('client_receipts').select('*,clients(company_name),client_invoices(invoice_number)').eq('project_id', id).eq('is_active', true).order('payment_date', { ascending: false }),
      admin.from('vendor_payments').select('*,vendors(company_name),vendor_bills(bill_number)').eq('project_id', id).eq('is_active', true).order('payment_date', { ascending: false }),
      admin.from('expenses').select('*').eq('project_id', id).eq('is_active', true).order('expense_date', { ascending: false }),
      admin.from('documents').select('*').eq('project_id', id).order('created_at', { ascending: false }),
      admin.from('client_invoices').select('*').eq('project_id', id).order('invoice_date', { ascending: false }),
      admin.from('vendor_bills').select('*,vendors(company_name)').eq('project_id', id).order('bill_date', { ascending: false })
    ])
    if (p.error) throw p.error
    if (f.error) throw f.error
    res.json({
      project: p.data,
      financials: f.data,
      projectVendors: pv.data || [],
      clientReceipts: cr.data || [],
      vendorPayments: vp.data || [],
      expenses: ex.data || [],
      documents: docs.data || [],
      clientInvoices: ci.data || [],
      vendorBills: vb.data || []
    })
  } catch (e) { next(e) }
})
export default r

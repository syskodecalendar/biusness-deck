import { Router } from 'express'
import multer from 'multer'
import crypto from 'crypto'
import { admin } from '../lib.js'
import { config } from '../config.js'
import { audit } from '../services/audit.js'

const r = Router()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 10 } })
const writeRoles = new Set(['super_admin', 'management', 'finance', 'project_manager'])

function guardWrite(req, res) {
  if (writeRoles.has(req.profile?.role)) return true
  res.status(403).json({ error: 'Your role does not allow document changes.' })
  return false
}

r.post('/upload', upload.array('files', 10), async (req, res, next) => {
  try {
    if (!guardWrite(req, res)) return
    if (!req.files?.length) return res.status(400).json({ error: 'No files' })
    const created = []
    for (const f of req.files) {
      const path = `${req.body.project_id || 'general'}/${Date.now()}-${crypto.randomUUID()}-${f.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`
      const { error: upErr } = await admin.storage.from(config.bucket).upload(path, f.buffer, { contentType: f.mimetype })
      if (upErr) throw upErr
      const { data, error } = await admin.from('documents').insert({
        project_id: req.body.project_id || null,
        vendor_id: req.body.vendor_id || null,
        project_vendor_id: req.body.project_vendor_id || null,
        category: req.body.category || 'other',
        file_name: f.originalname,
        storage_path: path,
        mime_type: f.mimetype,
        file_size: f.size,
        uploaded_by: req.profile.id
      }).select().single()
      if (error) throw error
      created.push(data)
      await audit(req, 'upload', 'documents', data.id, null, data)
    }
    res.status(201).json(created)
  } catch (e) { next(e) }
})

r.put('/:id', async (req, res, next) => {
  try {
    if (!guardWrite(req, res)) return
    const { data: before, error: readError } = await admin.from('documents').select('*').eq('id', req.params.id).single()
    if (readError) throw readError
    const payload = {}
    if (req.body.category !== undefined) payload.category = req.body.category
    if (req.body.file_name !== undefined) payload.file_name = req.body.file_name
    const { data, error } = await admin.from('documents').update(payload).eq('id', req.params.id).select().single()
    if (error) throw error
    await audit(req, 'update', 'documents', data.id, before, data)
    res.json(data)
  } catch (e) { next(e) }
})

r.get('/:id/download', async (req, res, next) => {
  try {
    const { data: d, error } = await admin.from('documents').select('*').eq('id', req.params.id).single()
    if (error) throw error
    const { data, error: signedError } = await admin.storage.from(config.bucket).createSignedUrl(d.storage_path, 60)
    if (signedError) throw signedError
    res.json({ url: data.signedUrl })
  } catch (e) { next(e) }
})

r.delete('/:id', async (req, res, next) => {
  try {
    if (!guardWrite(req, res)) return
    const { data: before, error: readError } = await admin.from('documents').select('*').eq('id', req.params.id).single()
    if (readError) throw readError
    const { error: storageError } = await admin.storage.from(config.bucket).remove([before.storage_path])
    if (storageError) throw storageError
    const { error } = await admin.from('documents').delete().eq('id', req.params.id)
    if (error) throw error
    await audit(req, 'delete', 'documents', before.id, before, null)
    res.status(204).end()
  } catch (e) { next(e) }
})

export default r

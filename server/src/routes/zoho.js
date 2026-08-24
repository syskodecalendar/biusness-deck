import {Router} from 'express'; import {config} from '../config.js'; import {admin} from '../lib.js'; import {authUrl,syncAll} from '../services/zoho.js';
const r=Router();
r.get('/status',async(req,res,next)=>{try{const {data}=await admin.from('zoho_connections').select('organization_id,expires_at,updated_at').eq('organization_id',config.zoho.orgId).maybeSingle();const {data:logs}=await admin.from('zoho_sync_logs').select('*').order('created_at',{ascending:false}).limit(20);res.json({connected:!!data,connection:data,logs:logs||[]})}catch(e){next(e)}})
r.get('/auth-url',(req,res)=>res.json({url:authUrl()}));
r.post('/sync',async(req,res,next)=>{try{res.json(await syncAll())}catch(e){next(e)}})
export default r;

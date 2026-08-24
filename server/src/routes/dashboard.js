import {Router} from 'express'; import {admin} from '../lib.js';
const r=Router();
r.get('/',async(req,res,next)=>{try{
  const [{data:rows,error},{count:projectsCount},{count:clientsCount},{count:vendorsCount}]=await Promise.all([
    admin.from('project_financials').select('*').order('project_name'),
    admin.from('projects').select('*',{count:'exact',head:true}),admin.from('clients').select('*',{count:'exact',head:true}),admin.from('vendors').select('*',{count:'exact',head:true})
  ]); if(error) throw error;
  const financialRows=(rows||[]).filter(x=>x.project_status!=='cancelled');
  const sums=financialRows.reduce((a,x)=>{for(const k of ['gross_project_value','received','receivable','vendor_cost','vendor_paid','vendor_payable','other_expenses','projected_margin','realized_margin'])a[k]+=Number(x[k]||0);return a},{gross_project_value:0,received:0,receivable:0,vendor_cost:0,vendor_paid:0,vendor_payable:0,other_expenses:0,projected_margin:0,realized_margin:0});
  res.json({kpis:{total_projects:projectsCount||0,total_clients:clientsCount||0,total_vendors:vendorsCount||0,...sums},projects:rows||[]})
}catch(e){next(e)}}); export default r;

/* Conversion rendez-vous vers facture - ajout isolé. */
(function(){
'use strict';
const css=document.createElement('style');
css.textContent='.btn.event-to-invoice{background:#18794e;color:#fff;border:1px solid #12633e}.btn.event-to-invoice:hover{background:#12633e}';
document.head.appendChild(css);
const original=window.openEvent;
window.openEvent=function(i,...args){
 original(i,...args);
 if(i===null||i===undefined||!db.events[i]||db.events[i].kind==='note')return;
 const actions=document.querySelector('#mb .actions');
 if(!actions)return;
 const button=document.createElement('button');
 button.type='button';button.className='btn event-to-invoice';
 button.textContent='📄 Transformer en facture';
 button.addEventListener('click',()=>window.invoiceFromAppointment(i));
 actions.appendChild(button);
};
window.invoiceFromAppointment=function(i){
 const e=db.events[i];if(!e)return;
 const linked=db.invoices.findIndex(d=>d.sourceAppointmentId&&d.sourceAppointmentId===e.invoiceLinkId);
 if(linked>=0){
  const existing=db.invoices[linked];
  const oldNumber=String(existing.number||'');
  const match=oldNumber.match(/^FAC(?:T)?-(\d{4})-(\d+)$/i);
  if(match&&existing.status==='Brouillon'&&typeof window.billingNextNumber==='function'){
   const equivalent=match[1]+'/'+String(Number(match[2])).padStart(2,'0');
   const occupied=db.invoices.some((d,j)=>j!==linked&&String(d.number||'').trim()===equivalent);
   const next=occupied||Number(match[2])<503&&match[1]==='2026'?window.billingNextNumber('invoices'):equivalent;
   if(confirm('Ce rendez-vous possède déjà un brouillon '+oldNumber+'. Remplacer son numéro par '+next+' ?')){
    existing.number=next;
    try{save();}catch(err){existing.number=oldNumber;alert('Impossible de modifier le numéro.');}
   }
  }
  closeModal();openDocNumber('invoices',linked);return;
 }
 const client=eventClientRecord(e);
 if(!client){alert('Sélectionne une fiche client dans le rendez-vous et enregistre-le avant de créer la facture.');return;}
 const key=e.invoiceLinkId||('rdv-'+Date.now()+'-'+Math.random().toString(36).slice(2));
 const date=today();
 if(typeof window.billingNextNumber!=='function'){alert('Actualise l’application avec Internet avant de créer la facture.');return;}
 const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const type=normalize(e.type);
 const matches=(db.services||[]).filter(s=>type&&normalize(s.name)===type&&s.price!==''&&s.price!=null&&Number.isFinite(Number(s.price))&&Number(s.price)>=0);
 const service=matches.length===1?matches[0]:null;
 const line={description:service?.name||e.type||'Intervention',quantity:1,unitPrice:service?Number(service.price):0,discount:service?Number(service.discount??0):0,vat:service?Number(service.vat??21):21};
 if(!service&&!confirm('Aucun tarif unique trouvé dans Services & tarifs pour « '+(e.type||'Intervention')+' ». Créer la facture et compléter le prix manuellement ?'))return;
 const net=Math.round(line.unitPrice*(1-line.discount/100)*100)/100;
 const tax=Math.round(net*line.vat)/100;
 const doc={number:window.billingNextNumber('invoices'),client:client.name,clientSnapshot:JSON.parse(JSON.stringify(client)),date,dueDate:(()=>{const x=new Date(date+'T12:00:00');x.setDate(x.getDate()+7);return x.toISOString().slice(0,10)})(),status:'Brouillon',subject:e.type||'Intervention',notes:String(e.notes||'').split(/\r?\n/).filter(line=>!/^\s*(?:échéance|date\s+d[’']échéance)\s+(?:de\s+l[’']?)?entretien\s*:/i.test(line)&&!/^\s*chaudière\s*[.!]?\s*$/i.test(line)).join('\n').trim(),lines:[line],subtotal:net,tax,total:Math.round((net+tax)*100)/100,description:line.description,pricesIncludeVat:false,sourceAppointmentId:key};
 const oldLink=e.invoiceLinkId;
 e.invoiceLinkId=key;db.invoices.push(doc);
 try{save()}catch(err){db.invoices.pop();if(oldLink)e.invoiceLinkId=oldLink;else delete e.invoiceLinkId;alert('Impossible de créer le brouillon.');return;}
 closeModal();openDocNumber('invoices',db.invoices.length-1);
};
})();
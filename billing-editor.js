/* Éditeur devis/factures S.D Chauffage. Les anciens documents restent lisibles. */
(function(){
'use strict';
const money=n=>new Intl.NumberFormat('fr-BE',{style:'currency',currency:'EUR'}).format(Number(n)||0);
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
const number=v=>Number(String(v??'').replace(',','.'));
const copy=x=>JSON.parse(JSON.stringify(x));
const statuses=key=>key==='quotes'?['Brouillon','Envoyé','Accepté','Refusé']:['Brouillon','Validée','Envoyée','Payée','Impayée'];
let editor=null;
const newLine=()=>({description:'',quantity:1,unitPrice:0,discount:0,vat:21});
function totals(lines,included){
 let subtotal=0,tax=0;const byRate={};
 const rows=lines.map(l=>{const gross=round(number(l.quantity)*number(l.unitPrice)*(1-number(l.discount)/100));const net=included?round(gross/(1+number(l.vat)/100)):gross;const vat=included?round(gross-net):round(net*number(l.vat)/100);subtotal=round(subtotal+net);tax=round(tax+vat);byRate[l.vat]=round((byRate[l.vat]||0)+vat);return {net,vat,total:round(net+vat)};});
 return {subtotal,tax,total:round(subtotal+tax),byRate,rows};
}
function nextNumber(key){
 const year=new Date().getFullYear();
 if(key==='invoices'){
  const prefix=year+'/';
  const max=[...db.invoices,...(db.deletedItems||[]).filter(x=>x.collection==='invoices').map(x=>x.item)].reduce((m,d)=>{
   const n=String(d.number||'').trim();
   const match=n.match(/^(\d{4})\/(\d+)$/);
   return match&&Number(match[1])===year?Math.max(m,Number(match[2])):m;
  },year===2026?513:0);
  return prefix+String(max+1).padStart(2,'0');
 }
 const prefix=year+'/Q/';
 const max=[...db[key],...(db.deletedItems||[]).filter(x=>x.collection===key).map(x=>x.item)].reduce((m,d)=>{
  const match=String(d.number||'').trim().match(/^(\d{4})\/Q\/(\d+)$/);
  return match&&Number(match[1])===year?Math.max(m,Number(match[2])):m;
 },year===2026?42:0);
 return prefix+String(max+1).padStart(3,'0');
}
window.billingNextNumber=nextNumber;
function summary(d){return Array.isArray(d.lines)&&d.lines.length?d.lines.map(l=>l.description).filter(Boolean).join(' · '):d.description||'';}
const css=document.createElement('style');css.textContent=`.billing-company-details{text-align:left;line-height:1.45;min-width:0}.billing-paper .billing-company-details h3{font-size:15px;margin:0 0 6px}.billing-company-address{margin:0}.billing-document-brand{margin:0 0 24px;break-inside:avoid}.billing-document-logo{display:block;width:250px;max-width:48%;height:auto;object-fit:contain}.billing-custom-header{font-size:32px;font-weight:850;letter-spacing:1px;color:#102b3c;line-height:1.2;padding:8px 0 16px}
.billing-parties{break-inside:avoid}@media print{#billing-print .billing-document-logo{width:65mm;max-width:48%}#billing-print .billing-document-brand{margin-bottom:7mm}}

.modalbox:has(.billing-editor){width:min(1250px,100%);background:#f4f7fb}.billing-toolbar{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px}.billing-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,.8fr);gap:18px}.billing-section{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px;margin-bottom:14px}.billing-section h3{font-size:16px;margin:0 0 12px}.billing-line{padding:12px 0;border-bottom:1px solid var(--line)}.billing-line:last-child{border:0}.billing-line-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.billing-line-grid .field{margin:5px 0}.billing-line textarea{min-height:64px}.billing-line .line-actions{justify-content:space-between;margin-top:8px}.billing-paper{background:white;border:1px solid #dce3eb;padding:28px;color:#17232d;min-height:560px;font-size:12px;overflow-wrap:anywhere}.billing-paper h2{font-size:23px;margin:22px 0 10px}.billing-paper h3{font-size:18px;margin:0 0 8px}.billing-parties{display:grid;grid-template-columns:1fr 1fr;gap:24px}.billing-paper table{width:100%;border-collapse:collapse;margin:22px 0}.billing-paper th,.billing-paper td{border-bottom:1px solid #ddd;padding:9px 5px;text-align:right;vertical-align:top}.billing-paper th:first-child,.billing-paper td:first-child{text-align:left;white-space:pre-wrap;width:45%}.billing-totals{max-width:290px;margin-left:auto}.billing-totals div{display:flex;justify-content:space-between;gap:12px;padding:6px 0}.billing-grand{font-size:18px;font-weight:800;border-top:2px solid #17232d;margin-top:8px}.billing-preview-label{font-size:12px;color:var(--muted);margin:0 0 8px}.billing-notes{white-space:pre-wrap;margin-top:24px}.billing-catalog{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.billing-catalog select{flex:1;min-width:170px;padding:10px;border:1px solid #d3dce1;border-radius:10px}.billing-message{background:#fff5db;border-radius:10px;padding:12px;font-size:13px}.billing-tabs{display:flex;gap:8px;margin-bottom:16px}.billing-paper .muted{color:#71808b}.billing-sheet{max-width:820px;margin:auto}.billing-client-address{white-space:pre-line;font-size:13px;color:var(--muted);margin:8px 0}.billing-editor .field input,.billing-editor .field select{min-height:44px}
@media(max-width:1000px){.billing-layout{grid-template-columns:1fr}.billing-paper{min-height:0}.billing-line-grid{grid-template-columns:1fr 1fr}}
@media(max-width:500px){.billing-paper{padding:16px;font-size:11px}.billing-parties{gap:12px}.billing-paper th,.billing-paper td{padding:6px 2px}.billing-paper h2{font-size:20px}}
@media print{@page{size:A4;margin:0}html,body{margin:0!important;padding:0!important}body>*{display:none!important}#billing-print{display:block!important;font:11pt Arial,sans-serif;color:#000;padding:14mm;box-sizing:border-box;width:100%;-webkit-print-color-adjust:exact;print-color-adjust:exact}#billing-print .billing-paper{border:0;padding:0;min-height:0}#billing-print .billing-paper thead{display:table-header-group}#billing-print tr{break-inside:avoid}#billing-print .billing-totals{break-inside:avoid}#billing-print .billing-paper th,#billing-print .billing-paper td{font-size:10pt}}

.modalbox:has(.billing-cegid){width:min(1380px,100%)}
.billing-workspace{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:24px;align-items:start}
.billing-cegid .billing-paper{padding:36px;min-height:720px;font-size:13px}
.billing-paper-edit{cursor:pointer;border:1px dashed transparent;border-radius:4px;padding:8px;margin:-8px;transition:background .15s}
.billing-paper-edit:hover,.billing-paper-edit:focus-visible{background:#edf2ff;border-color:#526bdb;outline:0}
.billing-parties .billing-paper-edit{min-height:96px;background:#f4f6ff;border-color:#b1bcf0}
.billing-edit-label{display:block;font-size:11px;color:#4d61ac;margin-top:7px}
.billing-add-on-paper{padding:15px;text-align:center;color:#304cb2;background:#f3f5ff;border:1px dashed #b1bcf0;border-radius:5px;margin-top:10px}
.billing-side-status{text-align:center;background:#fff2ce;color:#805c13;font-weight:750;padding:18px;margin-bottom:16px;border-radius:12px}
.billing-side .billing-section{border-radius:9px}.billing-side .billing-section>.btn{display:block;width:100%;margin-top:10px;text-align:left}
.billing-detail{display:flex;flex-direction:column;gap:5px;width:100%;text-align:left;padding:12px 0;border:0;border-bottom:1px solid var(--line);background:transparent;font-size:13px;color:inherit;overflow-wrap:anywhere}
button.billing-detail:hover{color:#304cb2}.billing-detail span{color:var(--muted);font-size:12px}
.billing-side p{font-size:12px;color:var(--muted);line-height:1.5}
.billing-dialog-shade{position:fixed;inset:0;z-index:100;background:#14243c80;display:grid;place-items:center;padding:24px}
.billing-dialog-shade[hidden]{display:none}
.billing-dialog{width:min(1100px,100%);max-height:90vh;max-height:90dvh;overflow:auto;background:white;border-radius:12px;box-shadow:0 24px 90px #0004;padding:0 24px 20px;overscroll-behavior:contain}
.billing-dialog-head{position:sticky;top:0;background:#35444e;color:white;z-index:2;display:flex;justify-content:space-between;align-items:center;gap:16px;margin:0 -24px 24px;padding:14px 24px}
.billing-dialog-head h3{margin:0;font-size:18px;font-weight:650}.billing-dialog-head .btn{color:white;border-color:#ffffff60}
.billing-dialog-foot{position:sticky;bottom:-20px;background:white;text-align:center;padding:18px 0 4px;border-top:1px solid var(--line);margin-top:18px;z-index:1}.billing-dialog-foot .btn{min-width:140px}
.billing-table-scroll{overflow:auto;margin-top:18px}.billing-entry-table{width:100%;min-width:720px;border-collapse:collapse;table-layout:fixed}
.billing-entry-table th{background:#e9edf4;color:#516174;font-size:12px;text-align:left;padding:12px 7px}
.billing-entry-table td{padding:12px 6px;vertical-align:top;border-bottom:1px solid var(--line)}
.billing-entry-table th:first-child{width:43%}.billing-entry-table th:last-child{width:48px}.billing-entry-table th:nth-child(3){width:14%}
.billing-entry-table input,.billing-entry-table select,.billing-entry-table textarea{width:100%;padding:9px 7px;border:1px solid #cfd7e3;background:#f6f8fb;border-radius:5px;min-height:44px;color:var(--text)}
.billing-entry-table textarea{min-height:100px;resize:vertical}.billing-entry-table input:focus,.billing-entry-table textarea:focus{outline:2px solid #94abef;background:white}
.billing-entry-table small{display:block;font-size:11px;margin:5px 0;color:var(--muted)}
.billing-suggestions{margin:5px 0 8px;border:1px solid #b9cbe0;border-radius:9px;background:white;max-height:230px;overflow:auto;box-shadow:0 5px 15px #17232d18}.billing-suggestions[hidden]{display:none}.billing-suggestion{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;min-height:44px;padding:10px;border:0;border-bottom:1px solid #e1e7ed;background:white;text-align:left;color:var(--text);cursor:pointer}.billing-suggestion:last-child{border:0}.billing-suggestion:hover,.billing-suggestion:focus-visible{background:#edf4ff}.billing-suggestion b{font-size:12px;white-space:nowrap;color:#27556f}
.billing-remember{border:0;background:transparent;color:#586e93;font-size:11px;padding:3px 0;cursor:pointer;text-align:left}
.billing-insert{display:block;margin-top:8px;font-size:12px;padding:8px 10px;min-height:36px}
.billing-row-actions{display:grid;gap:6px;justify-items:center}.billing-row-actions .btn{width:36px;height:36px;padding:0;display:grid;place-items:center}.billing-row-actions .btn:disabled{opacity:.35;cursor:default}
.billing-sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}
@media(max-width:900px){.billing-workspace{grid-template-columns:minmax(0,1fr) 230px;gap:14px}.billing-cegid .billing-paper{padding:24px}}
@media(max-width:700px){.billing-workspace{grid-template-columns:1fr}.billing-cegid .billing-paper{padding:20px;min-height:540px}.billing-dialog-shade{padding:8px}.billing-dialog{padding:0 14px 16px;max-height:94dvh}.billing-dialog-head{margin:0 -14px 18px;padding:12px 14px}.billing-dialog-head h3{font-size:15px}}

.billing-payment{margin-top:10px;padding-top:8px;border-top:1px solid #ddd;display:grid;grid-template-columns:minmax(0,1fr) 32mm;gap:10px;align-items:start;break-inside:avoid;page-break-inside:avoid}
.billing-payment-left{min-width:0}.billing-payment-details{font-size:10px;line-height:1.35}.billing-payment-details p{margin:3px 0 0;overflow-wrap:anywhere;line-height:1.4}
.billing-payment-qr{margin:0;text-align:center;width:32mm;max-width:32mm}.billing-payment-qr svg{display:block;width:32mm;height:32mm;background:white}.billing-payment-qr figcaption{font-size:7px;line-height:1.2;margin-top:2px}
.billing-payment:not(:has(.billing-payment-qr)){grid-template-columns:1fr}


.billing-invoice-footer{margin-top:7px;padding:0;border:0;white-space:pre-wrap;font-size:10px;line-height:1.3;break-inside:avoid}
.billing-paper .billing-document-brand{margin-bottom:12px}.billing-paper h2{margin:12px 0 7px}.billing-paper table{margin:12px 0}.billing-paper th,.billing-paper td{padding:5px 4px}.billing-totals div{padding:3px 0}.billing-notes{margin-top:9px}
@media(max-width:450px){.billing-payment{grid-template-columns:minmax(0,1fr) 26mm;gap:7px}.billing-payment-qr,.billing-payment-qr svg{width:26mm}.billing-payment-qr svg{height:26mm}}
`;document.head.appendChild(css);
function companyAddressMarkup(value){const address=String(value??'').replace(/[ \t,;]*1440[ \t]+wauthier[ \t-]*braine\b/gi,'\n1440 Wauthier-Braine');return address.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>'<div>'+esc(line)+'</div>').join('');}
// Une échéance d'entretien appartient au suivi interne, pas au texte d'une facture.
function invoiceNotes(value){
 return String(value||'').split(/\r?\n/).filter(line=>!/^\s*(?:échéance|date\s+d[’']échéance)\s+(?:de\s+l[’']?)?entretien\s*:/i.test(line)&&!/^\s*chaudière\s*[.!]?\s*$/i.test(line)).join('\n').trim();
}
function paper(d,key,editable=false){
 const s=d.companySnapshot||db.settings;const c=d.clientSnapshot||db.clients.find(c=>c.name===d.client)||{name:d.client};
 const lines=d.lines||[];const t=totals(lines,d.pricesIncludeVat);const legacy=!lines.length;const total=legacy?number(d.total):t.total;
 const click=panel=>editable?`class="billing-paper-edit" role="button" tabindex="0" onclick="billingPanel('${panel}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();billingPanel('${panel}')}"`:'';
 return `<article class="billing-paper"><div class="billing-document-brand"><img class="billing-document-logo" src="./sd-chauffage-document-logo.svg?v=2" alt="S.D Chauffage — Mazout et Gaz" width="846" height="365" decoding="sync"></div><div class="billing-parties"><div class="billing-company-details"><h3>${esc(s.company||'S.D Chauffage')}</h3><div class="billing-company-address">${companyAddressMarkup(s.address)}</div><div>${esc(s.phone)}</div><div>${esc(s.email)}</div>${s.vat?`<div>TVA : ${esc(s.vat)}</div>`:''}</div><div ${click('client')}><b>${esc(c.name||'Choisir ou créer un client')}</b>${editable?'<small class="billing-edit-label">Choisir ou modifier le client</small>':''}<div style="white-space:pre-line">${esc(c.address)}</div><div>${esc(c.zip)} ${esc(c.city)}</div>${c.vat?`<div>TVA : ${esc(c.vat)}</div>`:''}</div></div><h2>${key==='quotes'?'DEVIS':'FACTURE'} ${esc(d.number)}</h2><div>Date : ${fmt(d.date)}</div><div>${key==='quotes'?'Valable jusqu’au':'Échéance'} : ${fmt(d.dueDate)}</div>${d.subject?`<p><b>${esc(d.subject)}</b></p>`:''}<div ${click('lines')}><table><thead><tr><th>Description</th><th>Qté</th><th>PU ${d.pricesIncludeVat?'TVAC':'HTVA'}</th><th>TVA</th><th>HTVA</th></tr></thead><tbody>${lines.map((l,i)=>`<tr><td>${esc(l.description)}${number(l.discount)?`<br><small>Remise ${esc(l.discount)} %</small>`:''}</td><td>${esc(l.quantity)}</td><td>${money(l.unitPrice)}</td><td>${esc(l.vat)} %</td><td>${money(t.rows[i].net)}</td></tr>`).join('')||`<tr><td colspan="5">${esc(d.description||'Ajoute une prestation pour commencer.')}</td></tr>`}</tbody></table>${editable?'<div class="billing-add-on-paper">+ Ajouter ou modifier des produits et services</div>':''}</div><div class="billing-totals">${legacy?'':`<div><span>Total HTVA</span><b>${money(t.subtotal)}</b></div>${Object.entries(t.byRate).map(([r,v])=>`<div><span>TVA ${esc(r)} %</span><span>${money(v)}</span></div>`).join('')}`}<div class="billing-grand"><span>Total TVAC</span><span>${money(total)}</span></div></div>${key==='invoices'&&window.SDPayment?window.SDPayment.render(s,db.settings,total,d.number,d.footerText??s.invoiceFooter??db.settings.invoiceFooter??window.SDPayment.defaultFooter??'Merci de votre confiance !'):s.iban?`<p style="margin-top:8px">IBAN : <b>${esc(s.iban)}</b>${s.bic?` · BIC : ${esc(s.bic)}`:''}</p>`:''}${(key==='invoices'?invoiceNotes(d.notes):d.notes)?`<div class="billing-notes">${esc(key==='invoices'?invoiceNotes(d.notes):d.notes)}</div>`:''}${key==='invoices'?(window.SDPayment?'':`<div class="billing-invoice-footer">${esc(d.footerText??s.invoiceFooter??db.settings.invoiceFooter??'Merci de votre confiance !')}</div>`):`<div class="billing-invoice-footer">${esc(d.quoteFooterText??s.quoteFooter??(d.companySnapshot?'Merci de votre confiance !':db.settings.quoteFooter??'Merci de votre confiance !'))}</div>`}</article>`;
}
function dateAfter(date,days){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+days);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
window.openDocNumber=function(key,i=null){
 const old=i===null?null:db[key][i];if(i!==null&&!old)return;
 const d=old?copy(old):{number:nextNumber(key),client:'',date:today(),dueDate:dateAfter(today(),key==='quotes'?30:7),status:'Brouillon',subject:'',notes:'',lines:[newLine()],pricesIncludeVat:false};
 d.dueDate=d.dueDate||dateAfter(d.date||today(),key==='quotes'?30:7);d.notes=d.notes||'';d.subject=d.subject||'';
 editor={key,index:i,doc:d,legacy:!Array.isArray(d.lines)||!d.lines.length,panel:''};
 $('mt').textContent=key==='quotes'?'Créer / modifier un devis':'Créer / modifier une facture';
 renderEditor();$('modal').classList.add('open');
};
// A duplicate is a new, unsaved document, never a copy of the sync identity or payment state.
window.billingDuplicate=function(key,i){
 if(key!=='quotes'&&key!=='invoices')return;
 const original=db[key][i];if(!original)return;
 const date=today();
 const d={number:nextNumber(key),date,dueDate:dateAfter(date,key==='quotes'?30:7),status:'Brouillon',client:original.client||'',subject:original.subject||'',notes:original.notes||''};
 for(const field of ['clientSnapshot','description','lines','pricesIncludeVat','total','subtotal','tax',key==='quotes'?'quoteFooterText':'footerText']){
  if(original[field]!==undefined)d[field]=copy(original[field]);
 }
 editor={key,index:null,doc:d,legacy:!Array.isArray(d.lines)||!d.lines.length,panel:''};
 $('mt').textContent=key==='quotes'?'Dupliquer le devis':'Dupliquer la facture';
 renderEditor();$('modal').classList.add('open');
};
function renderEditor(){
 const {key,doc:d,legacy}=editor;
 const type=key==='quotes'?'devis':'facture';
 const panel=(name,title,body)=>`<section id="bill-panel-${name}" class="billing-dialog-shade" ${editor.panel===name?'':'hidden'}><div class="billing-dialog" role="dialog" aria-modal="true" aria-label="${title}"><div class="billing-dialog-head"><h3>${title}</h3><button type="button" class="btn ghost" onclick="billingPanel('')" aria-label="Fermer ${title}">×</button></div>${body}<div class="billing-dialog-foot"><button type="button" class="btn primary" onclick="billingPanel('')">OK</button></div></div></section>`;
 const clients=`<div class="field">${clientPickerHTML('bill-client',d.client,'billingPickedClient(this)',d.clientSnapshot?._syncId)}</div><div id="bill-address" class="billing-client-address"></div><details><summary style="cursor:pointer">+ Créer un nouveau client</summary><div class="formgrid">${[['name','Nom / prénom ou société *'],['vat','N° de TVA (facultatif)'],['phone','Téléphone'],['email','E-mail'],['address','Adresse'],['zip','Code postal'],['city','Ville']].map(([k,l])=>`<div class="field"><label for="bill-new-${k}">${l}</label><input id="bill-new-${k}" ${k==='email'?'type="email"':k==='phone'?'type="tel"':k==='vat'?'placeholder="BE 0123.456.789" autocapitalize="characters" spellcheck="false"':''}></div>`).join('')}</div><button type="button" class="btn soft" onclick="billingCreateClient()">Enregistrer ce client</button></details>`;
 const lines=legacy?`<div class="billing-message">Ce document a été enregistré avec un montant global.<div class="field"><label for="bill-legacy">Total TVAC (€)</label><input id="bill-legacy" inputmode="decimal" value="${esc(d.total)}" oninput="billingField('total',this.value)"></div><div class="field"><label for="bill-description">Description</label><textarea id="bill-description" oninput="billingField('description',this.value)">${esc(d.description)}</textarea></div><button type="button" class="btn soft" onclick="billingStartLines()">Passer à la saisie par lignes</button></div>`:`<div class="billing-catalog"><select id="bill-service" aria-label="Choisir un produit ou service"><option value="">Mes produits et prestations…</option>${db.services.map((s,i)=>`<option value="${i}">${esc(s.name)} — ${money(s.price)}</option>`).join('')}</select><button type="button" class="btn soft" onclick="billingAddService()">Ajouter</button></div><button type="button" class="btn soft billing-insert" onclick="billingInsertLine(0)">+ Insérer au début</button><div class="billing-table-scroll"><table class="billing-entry-table"><thead><tr><th>Description</th><th>Quantité</th><th>Prix unitaire</th><th>Remise</th><th>TVA</th><th></th></tr></thead><tbody id="bill-lines">${d.lines.map(lineHTML).join('')}</tbody></table></div><div class="actions between" style="margin-top:16px"><button type="button" class="btn soft" onclick="billingAddLine()">+ Ajouter une ligne</button><label>TVA pour toutes les lignes <select aria-label="TVA pour toutes les lignes" onchange="billingAllVat(this.value)"><option value="">Choisir…</option>${[21,6,12,0].map(v=>`<option value="${v}">${v} %</option>`).join('')}</select></label><label><input id="bill-included" type="checkbox" ${d.pricesIncludeVat?'checked':''} onchange="billingField('pricesIncludeVat',this.checked)"> Montants TVA comprise</label></div><div id="bill-totals" class="billing-totals" style="margin-top:16px"></div>`;
 const details=`<div class="formgrid">${[['number','Numéro','text'],['date','Date','date'],['dueDate',key==='quotes'?'Valable jusqu’au':'Échéance','date']].map(([k,l,type])=>`<div class="field"><label for="bill-${k}">${l}</label><input id="bill-${k}" type="${type}" value="${esc(d[k])}" oninput="billingField('${k}',this.value)"></div>`).join('')}<div class="field"><label for="bill-status">Statut</label><select id="bill-status" onchange="billingField('status',this.value)">${statuses(key).map(s=>`<option ${s===d.status?'selected':''}>${s}</option>`).join('')}</select></div></div><div class="field"><label for="bill-subject">Objet / chantier</label><input id="bill-subject" value="${esc(d.subject)}" oninput="billingField('subject',this.value)"></div>`;
 $('mb').innerHTML=`<div class="billing-editor billing-cegid"><div class="billing-toolbar"><button type="button" class="btn ghost" onclick="billingClose()">‹ Retour</button><div class="actions"><button type="button" class="btn primary" onclick="billingSave()">Enregistrer</button><button type="button" class="btn soft" onclick="billingDraftPrint()">Télécharger PDF (sans pied de page)</button></div></div><div class="billing-workspace"><div><p class="billing-preview-label">Clique sur le client ou sur les articles pour compléter ${type==='devis'?'le devis':'la facture'}.</p><div id="bill-preview"></div></div><aside class="billing-side"><div class="billing-side-status" id="bill-side-status"></div><section class="billing-section"><h3>Numéro de ${type}</h3><div class="field"><label for="bill-quick-number">Numéro modifiable directement</label><input id="bill-quick-number" type="text" autocomplete="off" value="${esc(d.number)}" oninput="billingField('number',this.value)"></div><small style="color:var(--muted)">Tu peux écrire ton propre numéro, puis enregistrer. Un numéro déjà utilisé sera refusé.</small></section><section class="billing-section"><h3>Détails</h3><button type="button" class="billing-detail" onclick="billingPanel('client')"><span>Client</span><b id="bill-side-client"></b></button><div class="billing-detail"><span>Total à payer</span><b id="bill-side-total"></b></div><button type="button" class="billing-detail" onclick="billingPanel('details')"><span>${key==='quotes'?'Validité':'Échéance'}</span><b id="bill-side-due"></b></button><div class="billing-detail"><span>IBAN</span><b>${esc((d.companySnapshot||db.settings).iban||'À renseigner dans Administration')}</b></div></section><section class="billing-section"><h3>Compléter le document</h3><button type="button" class="btn soft" onclick="billingPanel('lines')">+ Produits et services</button><button type="button" class="btn ghost" onclick="billingPanel('details')">Dates et numéro</button><button type="button" class="btn ghost" onclick="billingPanel('notes')">Message et conditions</button></section><section class="billing-section"><h3>Document PDF</h3><p>Prévisualise puis imprime ou enregistre le PDF.</p><button type="button" class="btn soft" onclick="billingDraftPrint()">Aperçu / PDF</button></section></aside></div>${panel('client','Choisir ou créer un client',clients)}${panel('lines','Ajouter ou modifier des produits ou services',lines)}${panel('details','Dates et numéro',details)}${panel('notes','Message et conditions',`<div class="field"><label for="bill-notes">Texte affiché sur le document</label><textarea id="bill-notes" oninput="billingField('notes',this.value)">${esc(d.notes)}</textarea></div>`)}</div>`;
 updatePreview();window.buderusMount?.();
}
function lineHTML(l,i){
 const input=(k,label,v)=>`<td><label class="billing-sr" for="bill-line-${i}-${k}">${label} ligne ${i+1}</label><input id="bill-line-${i}-${k}" inputmode="decimal" value="${esc(v)}" oninput="billingLine(${i},'${k}',this.value)"></td>`;
 return `<tr><td><label class="billing-sr" for="bill-line-${i}-description">Description ligne ${i+1}</label><textarea id="bill-line-${i}-description" placeholder="Tape gi pour retrouver Gicleur…" autocomplete="off" oninput="billingLine(${i},'description',this.value);billingSuggest(${i},this.value)" onfocus="billingSuggest(${i},this.value)">${esc(l.description)}</textarea><div id="bill-suggestions-${i}" class="billing-suggestions" hidden></div><small id="bill-line-total-${i}"></small><button type="button" class="billing-remember" onclick="billingRemember(${i})">Sauver dans mes produits et services</button><button type="button" class="btn soft billing-insert" onclick="billingInsertLine(${i+1})">+ Insérer en dessous</button></td>${input('quantity','Quantité',l.quantity)}${input('unitPrice','Prix unitaire en euros',l.unitPrice)}${input('discount','Remise en pour cent',l.discount)}<td><label class="billing-sr" for="bill-line-${i}-vat">TVA ligne ${i+1}</label><select id="bill-line-${i}-vat" onchange="billingLine(${i},'vat',this.value)">${[...new Set([0,6,12,21,number(l.vat)])].sort((a,b)=>a-b).map(v=>`<option value="${v}" ${number(l.vat)===v?'selected':''}>${v} %</option>`).join('')}</select></td><td><div class="billing-row-actions"><button type="button" class="btn ghost" title="Monter la ligne" aria-label="Monter la ligne ${i+1}" ${i===0?'disabled':''} onclick="billingMoveLine(${i},-1)">↑</button><button type="button" class="btn ghost" title="Descendre la ligne" aria-label="Descendre la ligne ${i+1}" ${i===editor.doc.lines.length-1?'disabled':''} onclick="billingMoveLine(${i},1)">↓</button><button type="button" class="btn ghost" title="Supprimer la ligne" aria-label="Supprimer la ligne ${i+1}" onclick="billingRemoveLine(${i})">×</button></div></td></tr>`;
}
window.billingEditNumber=function(){if(!editor)return;billingPanel('details');$('bill-number')?.focus();$('bill-number')?.select();};
window.billingPanel=function(name){
 if(!editor)return;editor.panel=name;
 for(const key of ['client','lines','details','notes']){const node=$('bill-panel-'+key);if(node)node.hidden=key!==name;}
 if(!name){$('bill-preview')?.focus?.();return;}
 const target=$(name==='client'?'bill-client-search':name==='lines'?'bill-line-0-description':name==='details'?'bill-date':'bill-notes');target?.focus?.();
};
window.billingAllVat=function(value){const vat=Number(value);if(value===''||![0,6,12,21].includes(vat)||!editor||editor.legacy)return;editor.doc.lines.forEach(l=>l.vat=vat);renderEditor();};
window.billingClientSearch=function(value){$('bill-client-search').value=value;clientPickerSearch('bill-client',true);};
window.billingPickedClient=function(input){if(!editor)return;const client=db.clients[Number(input.dataset.clientIndex)];editor.doc.client=input.value;editor.doc.clientSnapshot=client&&client.name===input.value?copy(client):undefined;updatePreview();};
window.billingClose=function(){if(confirm('Fermer ce document sans enregistrer les modifications ?')){editor=null;closeModal();}};
function updatePreview(){
 if(!editor||!$('bill-preview'))return;const {doc:d,key,legacy}=editor;const quickNumber=$('bill-quick-number');if(quickNumber&&document.activeElement!==quickNumber)quickNumber.value=d.number||'';const detailNumber=$('bill-number');if(detailNumber&&document.activeElement!==detailNumber)detailNumber.value=d.number||'';
 const c=d.clientSnapshot?.name===d.client?d.clientSnapshot:db.clients.find(c=>c.name===d.client);$('bill-address').textContent=c?[c.address,[c.zip,c.city].filter(Boolean).join(' '),c.vat?'TVA : '+c.vat:''].filter(Boolean).join('\n'):'';
 if(!legacy){const t=totals(d.lines,d.pricesIncludeVat);$('bill-totals').innerHTML=`<div><span>Total HTVA</span><b>${money(t.subtotal)}</b></div><div><span>TVA</span><b>${money(t.tax)}</b></div><div class="billing-grand"><span>Total TVAC</span><span>${money(t.total)}</span></div>`;t.rows.forEach((r,i)=>{$('bill-line-total-'+i).textContent='Montant HTVA : '+money(r.net);});}
 // Les coordonnées actuelles sont utilisées pour un nouveau document, puis figées à l’enregistrement.
 const preview={...d,clientSnapshot:d.clientSnapshot?.name===d.client?d.clientSnapshot:undefined};
 $('bill-preview').innerHTML=paper(preview,key,true);
 $('bill-side-client').textContent=d.client||'Choisir un client';
 $('bill-side-total').textContent=money(legacy?number(d.total):totals(d.lines,d.pricesIncludeVat).total);
 $('bill-side-due').textContent=fmt(d.dueDate);
 $('bill-side-status').textContent=d.status==='Brouillon'?'En création · Brouillon':d.status;
}
window.billingField=(k,v)=>{editor.doc[k]=v;if(k==='client')delete editor.doc.clientSnapshot;updatePreview();};
window.billingLine=(i,k,v)=>{editor.doc.lines[i][k]=v;updatePreview();};
// Recherche instantanée dans les produits et services enregistrés.
function billingMatches(query){
 const q=String(query||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr');
 if(q.length<2)return [];
 const normalized=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr');
 return db.services.map((service,index)=>({service,index,key:normalized(service.name)}))
  .filter(x=>x.key.includes(q))
  .sort((a,b)=>(b.key.startsWith(q)?1:0)-(a.key.startsWith(q)?1:0))
  .slice(0,8);
}
window.billingSuggest=function(i,value){
 if(!editor||editor.legacy)return;
 const target=$('bill-suggestions-'+i);if(!target)return;
 const results=billingMatches(value);
 if(!results.length){target.hidden=true;target.replaceChildren();return;}
 target.innerHTML=results.map(({service,index})=>`<button type="button" class="billing-suggestion" onclick="billingChooseSuggestion(${i},${index})"><span>${esc(service.name)}</span><b>${money(service.price)} HTVA</b></button>`).join('');
 target.hidden=false;
};
window.billingChooseSuggestion=function(i,index){
 if(!editor||editor.legacy||!editor.doc.lines[i])return;
 const service=db.services[index];if(!service)return;
 const vat=number(service.vat??21);
 const price=number(service.price);
 const line=editor.doc.lines[i];
 line.description=service.name;
 line.unitPrice=editor.doc.pricesIncludeVat?round(price*(1+vat/100)):price;
 line.vat=vat;
 line.discount=number(service.discount??0);
 const description=$('bill-line-'+i+'-description');
 if(description)description.value=line.description;
 for(const [field,value] of [['unitPrice',line.unitPrice],['vat',line.vat],['discount',line.discount]]){
  const el=$('bill-line-'+i+'-'+field);if(el)el.value=String(value);
 }
 const menu=$('bill-suggestions-'+i);if(menu){menu.hidden=true;menu.replaceChildren();}
 updatePreview();
};


window.billingInsertLine=function(index){
 if(!editor||editor.legacy)return;
 const lines=editor.doc.lines;
 if(!Number.isInteger(index)||index<0||index>lines.length)return;
 const vat=lines[index-1]?.vat??lines[index]?.vat??21;
 lines.splice(index,0,{...newLine(),vat});
 editor.panel='lines';renderEditor();$('bill-line-'+index+'-description')?.focus?.();
};
window.billingAddLine=()=>{if(editor&&!editor.legacy)billingInsertLine(editor.doc.lines.length);};
window.billingMoveLine=function(index,direction){
 if(!editor||editor.legacy||!Number.isInteger(index)||![-1,1].includes(direction))return;
 const lines=editor.doc.lines,target=index+direction;
 if(index<0||index>=lines.length||target<0||target>=lines.length)return;
 [lines[index],lines[target]]=[lines[target],lines[index]];
 editor.panel='lines';renderEditor();$('bill-line-'+target+'-description')?.focus?.();
};
window.billingRemoveLine=i=>{editor.doc.lines.splice(i,1);renderEditor();};
window.billingStartLines=()=>{if(!confirm('Le montant global sera remplacé par le total des lignes. Continuer ?'))return;editor.doc.lines=[{...newLine(),description:editor.doc.description||''}];editor.legacy=false;renderEditor();};
function validLine(l){return l.description.trim()&&[l.quantity,l.unitPrice,l.discount,l.vat].every(v=>String(v).trim()!==''&&Number.isFinite(number(v)))&&number(l.quantity)>0&&number(l.unitPrice)>=0&&number(l.discount)>=0&&number(l.discount)<=100&&number(l.vat)>=0&&number(l.vat)<=100;}
window.billingRemember=i=>{const l=editor.doc.lines[i];if(!validLine(l))return alert('Renseigne une description et des montants valides pour cette prestation.');const name=l.description.trim();const service={name,price:editor.doc.pricesIncludeVat?round(number(l.unitPrice)/(1+number(l.vat)/100)):number(l.unitPrice),vat:number(l.vat),discount:number(l.discount)};const existing=db.services.findIndex(s=>s.name===name);if(existing>=0){if(!confirm('Remplacer la prestation existante ?'))return;db.services[existing]={...db.services[existing],...service};}else db.services.push(service);save();renderEditor();alert('Prestation enregistrée.');};
window.billingAddService=()=>{const value=$('bill-service').value;if(value==='')return;const s=db.services[Number(value)];if(!s)return;const l={...newLine(),description:s.name,unitPrice:editor.doc.pricesIncludeVat?round(number(s.price)*(1+number(s.vat??21)/100)):number(s.price),vat:s.vat??21,discount:s.discount??0};const lines=editor.doc.lines;if(lines.length===1&&!lines[0].description&&number(lines[0].unitPrice)===0)lines[0]=l;else lines.push(l);renderEditor();};
window.billingAddProduct=function(a){
 if(!editor||editor.legacy||!a||typeof a.name!=='string'||typeof a.reference!=='string'||!Number.isFinite(a.price)||a.price<=0||![0,6,12,21].includes(a.vat))return false;
 const l={...newLine(),description:a.name+'\nBuderus · Réf. '+a.reference,unitPrice:editor.doc.pricesIncludeVat?round(a.price*(1+a.vat/100)):a.price,vat:a.vat,reference:a.reference,brand:'Buderus',cataloguePrice:a.price,tariffDate:a.tariffDate,priceSource:a.source};
 const lines=editor.doc.lines;if(lines.length===1&&!lines[0].description&&number(lines[0].unitPrice)===0)lines[0]=l;else lines.push(l);
 renderEditor();return true;
};
window.billingCreateClient=()=>{const c={};for(const k of ['name','vat','phone','email','address','zip','city'])c[k]=$('bill-new-'+k).value.trim();if(!c.name)return alert('Le nom du client est obligatoire.');if(!$('bill-new-email').checkValidity())return $('bill-new-email').reportValidity();if(db.clients.some(x=>x.name.toLocaleLowerCase()===c.name.toLocaleLowerCase()))return alert('Un client porte déjà ce nom. Sélectionne-le dans la liste.');db.clients.push({...c,last:'',notes:''});save();editor.doc.client=c.name;delete editor.doc.clientSnapshot;renderEditor();};
function prepared(){const {key,index,doc:d,legacy}=editor;const result=copy(d);result.number=result.number.trim();if(!result.number||!result.client||!result.date||!result.dueDate){alert('Renseigne le client, le numéro, la date et l’échéance.');return null;}if(result.dueDate<result.date){alert('L’échéance doit être égale ou postérieure à la date du document.');return null;}if(db[key].some((x,i)=>i!==index&&x.number===result.number)){alert('Ce numéro existe déjà. Choisis un numéro unique.');return null;}if(!legacy){if(!result.lines.length||!result.lines.every(validLine)){alert('Chaque ligne doit avoir une description, une quantité positive, un prix valide, une remise entre 0 et 100 % et une TVA valide.');return null;}result.lines=result.lines.map(l=>({...l,description:l.description.trim(),quantity:number(l.quantity),unitPrice:number(l.unitPrice),discount:number(l.discount),vat:number(l.vat)}));const t=totals(result.lines,result.pricesIncludeVat);result.total=t.total;result.subtotal=t.subtotal;result.tax=t.tax;result.description=summary(result);}else{if(!Number.isFinite(number(result.total))||number(result.total)<0){alert('Renseigne un total valide.');return null;}result.total=round(number(result.total));}result.clientSnapshot=result.clientSnapshot||copy(db.clients.find(c=>c.name===result.client)||{name:result.client});result.companySnapshot=result.companySnapshot||copy(db.settings);if(key==='invoices')result.footerText=result.footerText??result.companySnapshot.invoiceFooter??db.settings.invoiceFooter??window.SDPayment?.defaultFooter??'Merci de votre confiance !';if(key==='quotes')result.quoteFooterText=result.quoteFooterText??result.companySnapshot.quoteFooter??(d.companySnapshot?'Merci de votre confiance !':db.settings.quoteFooter??'Merci de votre confiance !');return result;}
window.billingSave=()=>{const d=prepared();if(!d)return;const {key,index}=editor;const before=copy(db[key]);if(key==='invoices'){const old=index===null?null:db[key][index];if(d.status==='Payée'&&old?.status!=='Payée'){d.paidDate=window.SDFollowup.day();d.prePaymentStatus=old?.status||'';}else if(d.status!=='Payée'&&old?.status==='Payée'){d.paidDate='';d.prePaymentStatus='';}}if(index===null)db[key].push(d);else db[key][index]=d;try{save();}catch(e){db[key]=before;alert('Enregistrement impossible. Le document reste ouvert pour réessayer.');return;}editor=null;closeModal();render();};
async function printDocument(d,key,share=false){
 // Safari sur iPad ajoute l'URL GitHub et la date à l'impression HTML.
 // Générer un PDF autonome évite ces mentions automatiques.
 if(typeof window.html2pdf!=='function'){
  alert('Le générateur PDF n’est pas chargé. Ouvre l’application avec Internet une fois et actualise-la, puis réessaie.');
  return;
 }
 let container=$('billing-pdf-export');
 if(!container){
  container=document.createElement('div');
  container.id='billing-pdf-export';
  container.style.cssText='position:fixed;left:0;top:0;transform:translateX(-200vw);width:700px;background:#fff;z-index:-1;pointer-events:none;';
  document.body.appendChild(container);
 }
 container.innerHTML=paper(d,key);
 const sheet=container.querySelector('.billing-paper');
 sheet.style.cssText='width:700px;max-width:700px;min-height:0;padding:25px;border:0;box-sizing:border-box;background:#fff;color:#17232d;font-size:12px;overflow:hidden;';
 // Contraindre explicitement le tableau à la largeur réelle de la feuille A4.
 const table=sheet.querySelector('table');
 if(table){table.style.width='100%';table.style.tableLayout='fixed';table.querySelectorAll('th,td').forEach(cell=>{cell.style.overflowWrap='anywhere';cell.style.wordBreak='normal';});};
 const filename=(key==='quotes'?'Devis-':'Facture-')+String(d.number||'document').replace(/[^a-zA-Z0-9_-]/g,'-')+'.pdf';
 try{
  await Promise.all(Array.from(sheet.querySelectorAll('img')).map(async img=>{
   if(img.decode)await img.decode();else await new Promise((resolve,reject)=>{if(img.complete)return img.naturalWidth?resolve():reject(Error('Logo indisponible'));img.onload=resolve;img.onerror=reject;});
   // Convertir le logo SVG (qui contient une photo JPEG intégrée) en image PNG.
   // html2canvas sur iPad peut tronquer ce SVG lors de la création du PDF.
   if(img.classList.contains('billing-document-logo')){
    const canvas=document.createElement('canvas');canvas.width=846;canvas.height=365;
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas indisponible');
    ctx.drawImage(img,0,0,846,365);
    img.src=canvas.toDataURL('image/png');
    await img.decode();
    img.style.cssText='display:block;width:250px;max-width:48%;height:auto;object-fit:contain;';
   }
  }));
  const worker=html2pdf().set({
   margin:[10,10,10,10],
   filename,
   image:{type:'jpeg',quality:0.97},
   html2canvas:{scale:2,backgroundColor:'#ffffff',useCORS:true,scrollX:0,scrollY:0,logging:false},
   jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},
   pagebreak:{mode:['css','legacy'],avoid:['tr','.billing-totals','.billing-payment','.billing-invoice-footer','.billing-parties']}
  }).from(sheet);
  await worker.save();
  return true;
 }catch(error){
  console.error('Échec de création du PDF',error);
  alert('Impossible de créer le PDF. Vérifie que le logo est disponible et que l’iPad dispose d’assez de mémoire.');
 }finally{container.replaceChildren();}
}
function validateExportedInvoice(d){
 const target=db.invoices.find(x=>d._syncId?x._syncId===d._syncId:x.number===d.number);
 if(!target||target.status!=='Brouillon')return true;
 const before=copy(db);target.status='Validée';
 try{save();return true;}catch(e){db=before;alert('PDF créé, mais statut non enregistré. Réessaie après connexion.');return false;}
}
window.billingEmail=async function(i){
 const d=db.invoices[i];if(!d)return;
 const snapshot=d.clientSnapshot||{};
 const norm=v=>String(v||'').trim().toLocaleLowerCase('fr');
 const matches=db.clients.filter(c=>norm(c.name)===norm(d.client));
 const client=(snapshot._syncId&&db.clients.find(c=>c._syncId===snapshot._syncId))||(matches.length===1?matches[0]:null);
 let email=String(client?.email||snapshot.email||'').trim();
 const valid=v=>/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v);
 if(!valid(email)){email=prompt('Adresse e-mail du client '+d.client+' :',email);if(email===null)return;email=email.trim();if(!valid(email))return alert('Adresse e-mail invalide.');}
 if(!confirm('Préparer la facture '+d.number+' pour '+email+' ?'))return;
 if(!await printDocument(d,'invoices'))return;
 validateExportedInvoice(d);render();
 const subject='Votre facture '+d.number+' — S.D Chauffage';
 const body='Bonjour,\n\nVeuillez trouver votre facture en pièce jointe.\n\nMerci pour votre confiance.\nS.D Chauffage';
 const link='mailto:'+encodeURIComponent(email).replace(/%40/g,'@')+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
 $('mt').textContent='Envoyer la facture par e-mail';
 $('mb').innerHTML='';
 const area=document.createElement('div');area.className='card';
 const msg=document.createElement('p');msg.textContent='PDF téléchargé. Clique sur le bouton ci-dessous pour ouvrir un e-mail avec le destinataire déjà rempli, puis joins le PDF.';
 const open=document.createElement('a');open.className='btn primary';open.href=link;open.textContent='Ouvrir Mail — '+email;
 area.append(msg,open);$('mb').appendChild(area);$('modal').classList.add('open');
};
window.billingPeppol=function(){alert('Peppol non configuré : aucun envoi effectué.');};
window.billingDraftPrint=async()=>{const d=prepared();if(!d)return;const current=editor;if(await printDocument(d,current.key)&&editor===current&&current.key==='invoices'&&d.status==='Brouillon'){current.doc.status='Validée';billingSave();}};
window.billingPrint=async(key,i)=>{const d=db[key][i];if(!d)return;if(await printDocument(d,key)&&key==='invoices'){validateExportedInvoice(d);render();if($('modal').classList.contains('open')){const j=db[key].findIndex(x=>d._syncId?x._syncId===d._syncId:x.number===d.number);if(j>=0)billingView(key,j);}}};
window.billingRenameInvoice=function(index){
 const invoice=db.invoices[index];if(!invoice)return;
 const previous=String(invoice.number||'');
 const proposed=prompt('Nouveau numéro de facture :',previous);
 if(proposed===null)return;
 const next=proposed.trim();
 if(!next){alert('Le numéro ne peut pas être vide.');return;}
 if(next===previous)return;
 if(db.invoices.some((x,i)=>i!==index&&String(x.number||'').trim().toLocaleLowerCase('fr')===next.toLocaleLowerCase('fr'))){alert('Ce numéro est déjà utilisé par une autre facture.');return;}
 if(!confirm('Remplacer le numéro '+previous+' par '+next+' ?'))return;
 const before=copy(invoice);
 invoice.number=next;
 try{save();}catch(err){db.invoices[index]=before;alert('Impossible d’enregistrer le nouveau numéro.');return;}
 closeModal();
 if(page!=='invoices')go('invoices');else render();
};
window.billingView=(key,i)=>{const d=db[key][i];if(!d)return;$('mt').textContent=(key==='quotes'?'Devis ':'Facture ')+d.number;$('mb').innerHTML=`<div class="billing-sheet"><div class="actions" style="margin-bottom:16px"><button class="btn primary" onclick="openDocNumber('${key}',${i})">Modifier</button><button class="btn soft" onclick="billingDuplicate('${key}',${i})">Dupliquer</button>${key==='invoices'?window.SDFollowup.buttons(d,i,true)+`<button class="btn ghost" onclick="billingRenameInvoice(${i})">Changer le n°</button>`:''}<button class="btn soft" onclick="billingPrint('${key}',${i})">Télécharger PDF (sans pied de page)</button>${key==='invoices'?`<button class="btn soft" onclick="billingEmail(${i})">Envoyer par e-mail</button><button class="btn soft" onclick="billingPeppol()">Envoyer via Peppol</button>`:''}<button class="btn danger" onclick="remove('${key}',${i})">Supprimer</button>${key==='quotes'?`<button class="btn soft" onclick="billingConvert(${i})">Créer une facture</button>`:''}</div>${key==='invoices'?`<div class="card" style="margin-bottom:12px">${badge(d,key)}${window.SDFollowup.statusInfo(d)}</div>`:''}${paper(d,key)}</div>`;$('modal').classList.add('open');};
window.billingConvert=i=>{const quote=db.quotes[i];if(!quote)return;const existing=db.invoices.findIndex(d=>d.sourceQuote===quote.number);if(existing>=0){billingView('invoices',existing);return;}openDocNumber('invoices');const date=today();editor.doc={...copy(quote),number:nextNumber('invoices'),date,dueDate:dateAfter(date,7),status:'Brouillon',sourceQuote:quote.number};editor.legacy=!Array.isArray(quote.lines)||!quote.lines.length;renderEditor();};
const listState={quotes:{query:'',status:'',from:'',to:'',sort:'date',direction:-1,page:0},invoices:{query:'',status:'',from:'',to:'',sort:'date',direction:-1,page:0}};
function displayStatus(d,key){
 if(key==='invoices'&&window.SDFollowup.overdue(d))return 'Échéance passée';
 return d.status||'Brouillon';
}
function statusClass(status){return ({'Brouillon':'draft','Validée':'sent','Envoyée':'sent','Envoyé':'sent','Payée':'paid','Accepté':'paid','Refusé':'refused','Impayée':'unpaid','Échéance passée':'overdue'})[status]||'draft';}
function badge(d,key){const status=displayStatus(d,key);return `<span class="billing-status ${statusClass(status)}">${esc(status)}</span>`;}
const listStyle=document.createElement('style');listStyle.textContent=`
.billing-register{padding:0;overflow:hidden}.billing-register-top{padding:20px}.billing-register-title{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.billing-register-title h2{font-size:24px;margin:0}.billing-filters{display:flex;gap:12px;flex-wrap:wrap;align-items:end;margin-top:18px}.billing-filters .field{margin:0;flex:1;min-width:145px}.billing-filters .billing-search{flex:2;min-width:220px}.billing-list-table{width:100%;border-collapse:collapse;min-width:720px}.billing-list-table thead{background:#dfe7f0}.billing-list-table th{padding:15px;text-align:left;color:#4d6175;font-size:12px}.billing-list-table th button{border:0;padding:0;background:transparent;color:inherit;font-weight:750;cursor:pointer;text-align:left}.billing-list-table tbody tr:nth-child(even){background:#f0f5fb}.billing-list-table tbody tr:hover{background:#e6eff9}.billing-list-table td{padding:16px 15px;border-bottom:1px solid #e5ecf3;font-size:14px;color:#445c72}.billing-list-table .billing-number{color:#193d60;background:transparent;border:0;font-weight:750;padding:0;text-align:left;text-decoration:underline;text-underline-offset:3px}.billing-list-table .billing-amount{text-align:right;white-space:nowrap;font-weight:700}.billing-list-table .billing-date{white-space:nowrap} .billing-list-table .billing-actions{min-width:220px}.billing-list-table .billing-actions .btn{margin-bottom:4px}.billing-status{display:inline-block;min-width:110px;padding:7px 11px;border-radius:7px;text-align:center;font-size:11px;font-weight:800;text-transform:uppercase;white-space:nowrap}.billing-status.draft{background:#e7e9ee;color:#5b6372}.billing-status.sent{background:#d7ebff;color:#1865a6}.billing-status.paid{background:#e0f0db;color:#3d6f32}.billing-status.refused{background:#fbe0e0;color:#a43d3d}.billing-status.unpaid{background:#fff0d0;color:#8a5d12}.billing-status.overdue{background:#456a88;color:white}.billing-list-footer{padding:16px 20px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.billing-overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:16px}.billing-overview .card{padding:16px}.billing-overview small{display:block;color:var(--muted);margin-bottom:8px}.billing-overview strong{font-size:23px}.billing-count{font-size:13px;color:var(--muted)}
@media(max-width:600px){.billing-overview{grid-template-columns:1fr}.billing-overview .card{display:flex;justify-content:space-between;align-items:center}.billing-overview small{margin:0}.billing-overview strong{font-size:20px}.billing-register-top{padding:16px}.billing-filters .field{min-width:130px}.billing-filters .billing-search{flex-basis:100%}}
`;document.head.appendChild(listStyle);
window.docPage=function(key,title){
 const state=listState[key];const all=db[key];const total=all.reduce((s,d)=>s+(number(d.total)||0),0);
 const finished=all.filter(d=>d.status===(key==='quotes'?'Accepté':'Payée')).reduce((s,d)=>s+(number(d.total)||0),0);
 const waiting=all.filter(d=>key==='quotes'?['Brouillon','Envoyé'].includes(d.status):['Validée','Envoyée','Impayée','Échéance passée'].includes(d.status)).reduce((s,d)=>s+(number(d.total)||0),0);
 const filterStatuses=key==='quotes'?statuses(key):[...statuses(key),'Échéance passée','À relancer'];
 const sortLabel=(field,label)=>`<button type="button" onclick="billingListSort('${key}','${field}')">${label} ${state.sort===field?(state.direction===1?'↑':'↓'):'↕'}</button>`;
 $('content').innerHTML=`<div class="billing-tabs"><button class="btn ${key==='quotes'?'primary':'soft'}" onclick="go('quotes')">Devis</button><button class="btn ${key==='invoices'?'primary':'soft'}" onclick="go('invoices')">Factures</button></div><div class="billing-overview"><div class="card"><small>${key==='quotes'?'Total des devis':'Total des factures'}</small><strong>${money(total)}</strong></div><div class="card"><small>${key==='quotes'?'Devis acceptés':'Factures payées'}</small><strong>${money(finished)}</strong></div><div class="card"><small>${key==='quotes'?'Devis en attente':'À encaisser, hors brouillons'}</small><strong>${money(waiting)}</strong></div></div><div class="card billing-register"><div class="billing-register-top"><div class="billing-register-title"><h2>${title}</h2><button class="btn primary" onclick="openDocNumber('${key}')">+ ${key==='quotes'?'Nouveau devis':'Nouvelle facture'}</button></div><div class="billing-filters"><div class="field billing-search"><label for="billing-search">Rechercher</label><input id="billing-search" type="search" placeholder="Numéro, client, objet…" value="${esc(state.query)}" oninput="billingListFilter('${key}','query',this.value)"></div><div class="field"><label for="billing-status-filter">Statut</label><select id="billing-status-filter" onchange="billingListFilter('${key}','status',this.value)"><option value="">Tous les statuts</option>${filterStatuses.map(s=>`<option value="${s}" ${state.status===s?'selected':''}>${s}</option>`).join('')}</select></div><div class="field"><label for="billing-from">Du</label><input id="billing-from" type="date" value="${esc(state.from)}" onchange="billingListFilter('${key}','from',this.value)"></div><div class="field"><label for="billing-to">Au</label><input id="billing-to" type="date" value="${esc(state.to)}" onchange="billingListFilter('${key}','to',this.value)"></div><button class="btn ghost" onclick="billingListReset('${key}')">Effacer les filtres</button></div></div><div class="tablewrap"><table class="billing-list-table"><thead><tr><th>${sortLabel('number',key==='quotes'?'Devis':'Facture')}</th><th>${sortLabel('date','Date')}</th><th>${sortLabel('client','Client')}</th><th style="text-align:right">${sortLabel('total','Montant TVAC')}</th><th>${sortLabel('status','Statut')}</th><th>Actions</th></tr></thead><tbody id="billing-register-rows"></tbody></table></div><div class="billing-list-footer"><span id="billing-register-count" class="billing-count"></span><b id="billing-register-total"></b><div class="actions"><button id="billing-prev" class="btn soft" onclick="billingListPage('${key}',-1)">‹ Précédent</button><span id="billing-page" class="billing-count"></span><button id="billing-next" class="btn soft" onclick="billingListPage('${key}',1)">Suivant ›</button></div></div></div>`;
 renderListRows(key);
};
function filteredRows(key){const s=listState[key];const q=s.query.trim().toLocaleLowerCase('fr');return db[key].map((d,i)=>({d,i})).filter(({d})=>(!q||[d.number,d.client,d.subject,summary(d)].join(' ').toLocaleLowerCase('fr').includes(q))&&(!s.status||(s.status==='À relancer'?key==='invoices'&&window.SDFollowup.needsReminder(d):displayStatus(d,key)===s.status))&&(!s.from||d.date>=s.from)&&(!s.to||d.date<=s.to)).sort((a,b)=>{let result;if(s.sort==='total')result=(number(a.d.total)||0)-(number(b.d.total)||0);else{const av=s.sort==='status'?displayStatus(a.d,key):String(a.d[s.sort]||'');const bv=s.sort==='status'?displayStatus(b.d,key):String(b.d[s.sort]||'');result=av.localeCompare(bv,'fr',{numeric:true,sensitivity:'base'});}return s.direction*(result||String(a.d.number||'').localeCompare(String(b.d.number||''),'fr',{numeric:true}));});}
function renderListRows(key){const state=listState[key];const rows=filteredRows(key);const pages=Math.max(1,Math.ceil(rows.length/25));state.page=Math.max(0,Math.min(state.page,pages-1));const shown=rows.slice(state.page*25,state.page*25+25);
 $('billing-register-rows').innerHTML=shown.map(({d,i})=>`<tr><td><button class="billing-number" onclick="billingView('${key}',${i})">${esc(d.number)}</button>${d.subject?`<div style="font-size:11px;margin-top:4px">${esc(d.subject)}</div>`:''}</td><td class="billing-date">${fmt(d.date)}</td><td>${esc(d.client)}</td><td class="billing-amount">${money(d.total)}</td><td>${badge(d,key)}${key==='invoices'?window.SDFollowup.statusInfo(d):''}</td><td class="billing-actions">${key==='invoices'?window.SDFollowup.buttons(d,i):''} <button class="btn soft" onclick="billingView('${key}',${i})">Ouvrir</button> <button class="btn soft" onclick="billingDuplicate('${key}',${i})">Dupliquer</button> ${key==='invoices'? `<button class="btn ghost" onclick="billingRenameInvoice(${i})">Changer le n°</button> `:''}<button class="btn ghost" onclick="billingPrint('${key}',${i})">PDF</button></td></tr>`).join('')||'<tr><td colspan="6" class="empty">Aucun document ne correspond à ces filtres.</td></tr>';
 $('billing-register-count').textContent=rows.length+' document'+(rows.length>1?'s':'')+' sur '+db[key].length;
 $('billing-register-total').textContent='Total des résultats : '+money(rows.reduce((sum,{d})=>sum+(number(d.total)||0),0));
 $('billing-page').textContent=(state.page+1)+' / '+pages;$('billing-prev').disabled=state.page===0;$('billing-next').disabled=state.page>=pages-1;
}
window.billingListFilter=(key,field,value)=>{listState[key][field]=value;listState[key].page=0;renderListRows(key);};
window.billingListSort=(key,field)=>{const state=listState[key];state.direction=state.sort===field?-state.direction:field==='date'?-1:1;state.sort=field;state.page=0;docPage(key,key==='quotes'?'Devis':'Factures');};
window.billingListPage=(key,step)=>{listState[key].page+=step;renderListRows(key);};
window.billingListReset=key=>{Object.assign(listState[key],{query:'',status:'',from:'',to:'',page:0});docPage(key,key==='quotes'?'Devis':'Factures');};

// Coordonnées de paiement et texte commun au bas des factures.
const oldSettings=window.settings;
window.settings=function(){oldSettings();const card=document.createElement('div');card.className='section card';card.innerHTML=`<h2>Paiement et bas des factures</h2><div class="formgrid"><div class="field"><label for="billing-payment-name">Nom du bénéficiaire du compte</label><input id="billing-payment-name" maxlength="70" value="${esc(db.settings.paymentName||db.settings.company)}"></div><div class="field"><label for="billing-iban">IBAN</label><input id="billing-iban" value="${esc(db.settings.iban)}" autocapitalize="characters"></div><div class="field"><label for="billing-bic">BIC (facultatif pour un compte belge)</label><input id="billing-bic" value="${esc(db.settings.bic)}" autocapitalize="characters"></div></div><label><input id="billing-payment-qr" type="checkbox" ${db.settings.paymentQr!==false?'checked':''}> Ajouter un QR code de paiement aux factures</label><p style="font-size:12px;color:var(--muted)">Le QR prépare un virement avec l’IBAN, le montant et la référence de la facture dans les applications bancaires compatibles. Il ne confirme pas la réception du paiement.</p><div class="field"><label for="billing-invoice-footer">Texte commun au bas des factures</label><textarea id="billing-invoice-footer" style="min-height:160px">${esc(db.settings.invoiceFooter??window.SDPayment?.defaultFooter??'Merci de votre confiance !')}</textarea></div><p style="font-size:12px;color:var(--muted)">Tu peux coller ici ton texte de Cegid. Le texte est conservé avec chaque facture à son enregistrement.</p><button class="btn primary" onclick="billingSaveBank()">Enregistrer le paiement et le texte</button>`;$('content').appendChild(card);
const quoteCard=document.createElement('div');quoteCard.className='section card';quoteCard.innerHTML=`<h2>Texte de fin des devis</h2><div class="field"><label for="billing-quote-footer">Texte commun au bas des devis</label><textarea id="billing-quote-footer" style="min-height:160px">${esc(db.settings.quoteFooter??'Merci de votre confiance !')}</textarea></div><p style="font-size:12px;color:var(--muted)">Colle ici ton texte de fin ou tes conditions pour les nouveaux devis. Les retours à la ligne sont conservés à l’aperçu et à l’impression PDF. Chaque devis enregistré conserve son texte.</p><button class="btn primary" onclick="billingSaveQuoteFooter()">Enregistrer le texte des devis</button>`;$('content').appendChild(quoteCard);};
window.billingSaveQuoteFooter=function(){const before=db.settings;db.settings={...before,quoteFooter:$('billing-quote-footer').value.trim()};try{save();}catch(error){db.settings=before;alert('Le texte n’a pas pu être enregistré. Réessaie.');return;}alert('Texte de fin des devis enregistré.');};
window.billingSaveBank=()=>{
 const iban=$('billing-iban').value.replace(/\s/g,'').toUpperCase(),bic=$('billing-bic').value.replace(/\s/g,'').toUpperCase(),paymentName=$('billing-payment-name').value.trim(),paymentQr=$('billing-payment-qr').checked;
 if(iban&&window.SDPayment){try{window.SDPayment.payload({iban,bic,name:paymentName,amount:1,reference:'Test'});}catch(e){alert(e.message);return;}}
 db.settings={...db.settings,iban,bic,paymentName,paymentQr,invoiceFooter:$('billing-invoice-footer').value.trim()};save();alert(paymentQr&&!iban?'Texte enregistré. Renseigne ton IBAN pour afficher le QR de paiement.':'Paiement et texte des factures enregistrés.');
};
window.saveSettings=function(){db.settings={...db.settings,company:$('sn').value,phone:$('sp').value,email:$('se').value,vat:$('sv').value,address:$('sa').value,user:$('su').value};save();alert('Paramètres enregistrés.');render();};
// Exposition limitée au calcul pur pour les vérifications de calcul.
window.billingCalculate=totals;
})();

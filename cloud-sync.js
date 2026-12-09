/* Synchronisation du compte partagé, avec copie locale et fusion à trois versions. */
(function(){
'use strict';
const CONFIG=window.SD_CLOUD;
const OFFLINE='sdchauffage-offline-verified-v1';
const SESSION='sdchauffage-cloud-session-v1',META='sdchauffage-cloud-base-v1',BACKUP='sdchauffage-before-cloud-v1';
const collections=['deletedItems','deletedEvents','clients','events','jobs','maint','quotes','invoices','docs','reminders','services','inventory'];
const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().filter(k=>x[k]!==undefined).map(k=>[k,canonical(x[k])])):x;
const stable=x=>JSON.stringify(canonical(x));
const same=(a,b)=>stable(a)===stable(b);
function fingerprint(s){let a=2166136261,b=5381;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b,33)^s.charCodeAt(i);}return (a>>>0).toString(16)+(b>>>0).toString(16)+'-'+s.length;}
function naturalKey(k,x){if(k==='clients'||k==='services')return String(x.name||'').trim().toLocaleLowerCase('fr');if(k==='quotes'||k==='invoices')return String(x.number||'').trim();const body={...x};delete body._syncId;return stable(body);}
function normalise(input,legacy=false){const out={...clone(blank),...clone(input||{})};out.settings={...clone(blank.settings),...out.settings};for(const k of collections){out[k]=(Array.isArray(out[k])?out[k]:[]).map(x=>({...x,_syncId:x._syncId||(legacy?'legacy-'+k+'-'+fingerprint(naturalKey(k,x)):crypto.randomUUID())}));}return out;}
function mergeValue(base,local,remote,path,conflicts){if(same(local,remote))return clone(local);if(same(local,base))return clone(remote);if(same(remote,base))return clone(local);if(local&&remote&&!Array.isArray(local)&&!Array.isArray(remote)&&typeof local==='object'&&typeof remote==='object'&&(base===undefined||base&&typeof base==='object'&&!Array.isArray(base))){const result=Object.create(null);for(const k of new Set([...Object.keys(base||{}),...Object.keys(local),...Object.keys(remote)])){const v=mergeValue(base?.[k],local[k],remote[k],[...path,k],conflicts);if(v!==undefined)result[k]=v;}return result;}conflicts.push({path,base:clone(base),local:clone(local),remote:clone(remote)});return clone(local);}
function mergeData(base,local,remote){const result=Object.create(null),conflicts=[];for(const k of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])){if(collections.includes(k)){const map=v=>new Map((v||[]).map(x=>[x._syncId,x]));const b=map(base[k]),l=map(local[k]),r=map(remote[k]);result[k]=[];for(const id of new Set([...l.keys(),...r.keys(),...b.keys()])){const item=mergeValue(b.get(id),l.get(id),r.get(id),[k,id],conflicts);if(item!==undefined)result[k].push(item);}}else result[k]=mergeValue(base[k],local[k],remote[k],[k],conflicts);}return {data:result,conflicts};}
window.SDCloudCore={normalise,mergeData,same};
if(!CONFIG)return;
let session=null,base=normalise(blank,true),busy=false,timer=null,refreshing=null,conflict=null,lastDisk=null;
let lastMessage='Connexion requise',lastError=false,verified=false,opening=false,resumeModal=false,authEpoch=0;
function storedSession(){try{return JSON.parse(localStorage.getItem(SESSION)||sessionStorage.getItem(SESSION))||null;}catch{return null;}}
function forgetSession(){session=null;verified=false;sessionStorage.removeItem(SESSION);localStorage.removeItem(SESSION);localStorage.removeItem(OFFLINE);}
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback;}catch{return fallback;}}
function status(message,error=false){lastMessage=message;lastError=error;const el=$('cloud-status');if(el){el.textContent=message;el.style.color=error?'#ad4141':'#526f84';}if($('cloud-resolve'))$('cloud-resolve').hidden=!conflict;}
function editing(){return $('modal').classList.contains('open')||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);}
function persist(){localStorage.setItem(KEY,JSON.stringify(db));lastDisk=clone(db);}
function storeBase(data){base=clone(data);localStorage.setItem(META,JSON.stringify({data:base,user:session?.user?.id}));}
function queue(){clearTimeout(timer);timer=setTimeout(()=>synchronise(),500);}
function saveLocal(){if(!verified)throw new Error('Reconnecte-toi avant d’enregistrer.');db=normalise(db);persist();status('Modifications enregistrées ici · synchronisation en attente');queue();}
save=saveLocal;
async function request(path,options={},auth=true){const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),15000);try{const response=await fetch(CONFIG.url+path,{...options,signal:controller.signal,headers:{apikey:CONFIG.key,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+session.access_token}:{}),...options.headers}});const body=await response.json().catch(()=>({}));if(!response.ok){const error=new Error(response.status===401||response.status===403?'Connexion requise ou accès refusé.':body.msg||body.message||'Connexion au serveur impossible.');error.status=response.status;throw error;}return body;}finally{clearTimeout(timeout);}}
function setSession(s){session={...s,expires_at:s.expires_at||Math.floor(Date.now()/1000)+(s.expires_in||3600)};localStorage.setItem(SESSION,JSON.stringify(session));sessionStorage.removeItem(SESSION);}
async function validSession(){if(!session)throw new Error('Connexion requise.');if(session.expires_at>Date.now()/1000+60)return;const epoch=authEpoch;if(!refreshing)refreshing=request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})},false).then(s=>{if(epoch!==authEpoch)throw new Error('Session verrouillée');setSession(s);}).finally(()=>refreshing=null);await refreshing;}
async function verifyAccess(epoch){await validSession();const user=await request('/auth/v1/user');if(epoch!==authEpoch)return false;if(!user.id||user.id!==session.user?.id)throw new Error('Session invalide.');const rows=await request('/rest/v1/app_data?id=eq.1&select=revision');if(epoch!==authEpoch)return false;if(!rows.length)throw new Error('Ce compte n’a pas accès à l’espace partagé.');verified=true;localStorage.setItem(OFFLINE,JSON.stringify({user:user.id,at:Date.now()}));return true;}
function openVerifiedApp(){const previous=read(META,null);base=previous?.user===session.user.id?normalise(previous.data,true):normalise(blank,true);sessionStorage.sd2='1';start();if(resumeModal){$('modal').classList.add('open');resumeModal=false;}}

function cleanRemote(data){return normalise(data&&Object.keys(data).length?data:blank,true);}
function duplicateDocument(data){for(const key of ['quotes','invoices']){const seen=new Set();for(const d of data[key]){const n=String(d.number||'').trim();if(seen.has(n))return `${key==='quotes'?'Devis':'Facture'} ${n} : numéro en double. Modifie le numéro d’un des deux documents.`;seen.add(n);}}return '';}
function applyData(data){const changed=!same(db,data);db=normalise(data);persist();if(changed&&$('app').style.display!=='none'){const y=window.scrollY;render();window.scrollTo(0,y);}}
async function synchronise(force=false){if(busy||!session||!verified||conflict)return;if(editing()&&!force){status('Mise à jour après fermeture du formulaire');return;}busy=true;status('Synchronisation…');try{await validSession();for(let attempt=0;attempt<4;attempt++){
 const rows=await request('/rest/v1/app_data?id=eq.1&select=data,revision,updated_at');if(!verified||!session)return;if(!rows.length){const denied=new Error('Ce compte n’a plus accès à l’espace partagé.');denied.status=403;throw denied;}const row=rows[0],remote=cleanRemote(row.data);if(editing()){status('Mise à jour après fermeture du formulaire');return;}
 // Rattacher les anciennes copies locales à un enregistrement déjà partagé.
 for(const k of collections){if((base[k]||[]).length)continue;for(const item of db[k]||[]){if(!String(item._syncId).startsWith('legacy-'))continue;const matches=remote[k].filter(r=>naturalKey(k,r)===naturalKey(k,item));if(matches.length===1)item._syncId=matches[0]._syncId;}}
 const local=normalise(db),merged=mergeData(base,local,remote);if(merged.conflicts.length){conflict={...merged,remote,local};status('Deux modifications à comparer · clique sur Résoudre',true);return;}
 const duplicate=duplicateDocument(merged.data);if(duplicate){storeBase(remote);applyData(merged.data);status(duplicate,true);return;}
 if(same(merged.data,remote)){storeBase(remote);applyData(remote);status('Synchronisé à '+new Date().toLocaleTimeString('fr-BE',{hour:'2-digit',minute:'2-digit',second:'2-digit'}));return;}
 const reply=await request('/rest/v1/rpc/sd_save_state',{method:'POST',body:JSON.stringify({expected_revision:row.revision,payload:merged.data})});if(!verified||!session)return;if(!reply.ok)continue;
 const accepted=cleanRemote(reply.state.data);if(editing()){status('Enregistré en ligne · actualisation après fermeture du formulaire');return;}
 const rebased=mergeData(local,normalise(db),accepted);if(rebased.conflicts.length){conflict={...rebased,remote:accepted,local:normalise(db)};status('Deux modifications à comparer · clique sur Résoudre',true);return;}
 storeBase(accepted);applyData(rebased.data);if(!same(rebased.data,accepted)){status('Modifications récentes en attente');queue();}else status('Synchronisé à '+new Date().toLocaleTimeString('fr-BE',{hour:'2-digit',minute:'2-digit',second:'2-digit'}));return;
 }status('Espace modifié sur un autre appareil · nouvelle tentative en cours');queue();
 }catch(error){status(navigator.onLine?'Synchronisation en attente : '+error.message:'Hors connexion · modifications conservées ici',true);if(error.status===400||error.status===401||error.status===403){forgetSession();showLogin('Reconnecte-toi pour reprendre la synchronisation.');}}finally{busy=false;}}
function showLogin(message='',preserveForm=false){if(preserveForm&&$('modal').classList.contains('open'))resumeModal=true;$('modal').classList.remove('open');sessionStorage.removeItem('sd2');$('app').style.display='none';$('login').style.display='grid';$('lp').value='';if($('cloud-login-message'))$('cloud-login-message').textContent=message;}
window.login=async function(){if(opening)return;const email=$('lu').value.trim(),password=$('lp').value;if(!email||!password){$('cloud-login-message').textContent='Indique l’e-mail et le mot de passe du compte de l’app.';return;}opening=true;const epoch=++authEpoch;$('cloud-login-message').textContent='Vérification de la connexion…';try{const s=await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})},false);if(epoch!==authEpoch)return;setSession(s);$('lp').value='';if(!await verifyAccess(epoch))return;openVerifiedApp();await synchronise();}catch(e){if(epoch===authEpoch){forgetSession();showLogin(e.status===400?'E-mail ou mot de passe incorrect.':e.message,true);}}finally{opening=false;}};
function lockApp(message,preserveForm=true,broadcast=false){const token=session?.access_token;authEpoch++;forgetSession();clearTimeout(timer);showLogin(message,preserveForm);if(broadcast)localStorage.setItem('sdchauffage-lock-event',String(Date.now()));if(token)fetch(CONFIG.url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:CONFIG.key,Authorization:'Bearer '+token}}).catch(()=>{});}
window.cloudLock=()=>lockApp('Application verrouillée. Reconnecte-toi pour continuer.');
window.logout=function(){if(!same(normalise(db),base)&&!confirm('Des modifications attendent encore la synchronisation. Elles resteront sur cet appareil. Se déconnecter ?'))return;lockApp('Déconnexion effectuée.',false,true);};

window.cloudBackup=function(){if(!verified)return alert('Connecte-toi pour télécharger une sauvegarde.');const payload={exportedAt:new Date().toISOString(),data:db,beforeCloud:read(BACKUP,null),photos:read('sdchauffage-photos-v1',null)};const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='SD-Chauffage-sauvegarde-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
function readable(v){return v===undefined?'Supprimé':typeof v==='object'?JSON.stringify(v,null,2):String(v);}
window.cloudShowConflicts=function(){if(!conflict)return;const names={clients:'Client',events:'Rendez-vous',jobs:'Intervention',maint:'Entretien',quotes:'Devis',invoices:'Facture',settings:'Paramètres',inventory:'Matériel'};$('mt').textContent='Comparer les modifications';$('mb').innerHTML=`<p>Le même élément a été modifié sur deux appareils. Choisis la valeur à garder pour chaque différence.</p>${conflict.conflicts.map((c,i)=>`<section class="card" style="margin:12px 0"><b>${esc(names[c.path[0]]||c.path[0])} · ${esc(c.path.at(-1))}</b><div class="formgrid"><div><p>Cet appareil</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(readable(c.local))}</pre></div><div><p>Espace partagé</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(readable(c.remote))}</pre></div></div><div class="field"><label for="cloud-choice-${i}">Valeur à garder</label><select id="cloud-choice-${i}"><option value="">Choisir…</option><option value="local">Cet appareil</option><option value="remote">Espace partagé</option></select></div></section>`).join('')}<button class="btn primary" onclick="cloudResolve()">Enregistrer mes choix</button>`;$('modal').classList.add('open');};
function setPath(data,path,value){let target=data;for(let i=0;i<path.length-1;i++){const key=path[i];target=Array.isArray(target)?target.find(x=>x._syncId===key):target[key];}const last=path.at(-1);if(Array.isArray(target)){const i=target.findIndex(x=>x._syncId===last);if(value===undefined){if(i>=0)target.splice(i,1);}else if(i>=0)target[i]=clone(value);else target.push(clone(value));}else if(value===undefined)delete target[last];else target[last]=clone(value);}
window.cloudResolve=function(){if(!conflict)return;if(!same(db,conflict.local)){conflict=null;closeModal();status('Les données ont évolué · nouvelle comparaison');queue();return;}const data=clone(conflict.data);for(let i=0;i<conflict.conflicts.length;i++){const choice=$('cloud-choice-'+i).value;if(!choice)return alert('Choisis la valeur à garder pour chaque différence.');setPath(data,conflict.conflicts[i].path,conflict.conflicts[i][choice]);}storeBase(conflict.remote);conflict=null;closeModal();applyData(data);status('Choix conservés · synchronisation en attente');queue();};
window.cloudSyncNow=()=>synchronise();
window.demoData=()=>alert('Le compte partagé conserve vos données réelles. Le chargement de données de test est désactivé.');
window.resetAll=()=>alert('La réinitialisation globale est désactivée sur le compte partagé pour conserver vos données.');
const style=document.createElement('style');style.textContent='.cloud-strip{padding:10px 14px;background:#eef5fb;border:1px solid #dce7f1;border-radius:12px;margin-bottom:15px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:12px}.cloud-strip #cloud-status{flex:1;min-width:170px}.cloud-strip button{font-size:12px}.cloud-login-note{font-size:12px;color:#6b7b88;margin-top:14px}';document.head.appendChild(style);
const oldDrawNav=window.drawNav;window.drawNav=function(){oldDrawNav();let strip=$('cloud-strip');if(!strip){strip=document.createElement('div');strip.id='cloud-strip';strip.className='cloud-strip';strip.innerHTML='<span id="cloud-status" role="status" aria-live="polite"></span><button id="cloud-resolve" class="btn gold" hidden onclick="cloudShowConflicts()">Résoudre</button><button class="btn soft" onclick="cloudSyncNow()">Actualiser</button><button class="btn ghost" onclick="cloudLock()">Verrouiller</button><button class="btn ghost" onclick="cloudBackup()">Sauvegarde</button>';document.querySelector('.top').after(strip);}status(lastMessage,lastError);};
try{if(!localStorage.getItem(BACKUP))localStorage.setItem(BACKUP,JSON.stringify(db));db=normalise(db,true);persist();}catch(e){showLogin('Impossible de sauvegarder les données sur cet appareil. Libère de l’espace avant de continuer.');return;}
const info=document.createElement('div');info.className='cloud-login-note';info.innerHTML='<div id="cloud-login-message" role="status" aria-live="polite"></div><p>Utilisez le même compte de l’app sur vos deux appareils.</p>';document.querySelector('.loginbox').appendChild(info);
$('lu').value='';$('lu').type='email';$('lu').placeholder='E-mail du compte de l’app';$('lp').value='';document.querySelector('.login .hint').textContent='Version 1.0 · Données partagées';
// Connexion conservée sur cet appareil, avec vérification au démarrage.
session=storedSession();if(session)setSession(session);
showLogin(session?'Vérification de ta session…':'');
if(session){
 const epoch=++authEpoch;
 // Accès hors ligne uniquement pour un compte précédemment vérifié en ligne sur cet appareil.
 // Le délai de 30 jours ne remplace pas une connexion : une vérification réussie le renouvelle.
 const offlineAllowed=()=>{try{
  const proof=JSON.parse(localStorage.getItem(OFFLINE)||'null');
  const saved=JSON.parse(localStorage.getItem(META)||'null');
  return proof?.user===session?.user?.id&&saved?.user===session?.user?.id&&
   Number.isFinite(proof.at)&&Date.now()>=proof.at&&Date.now()-proof.at<30*24*60*60*1000;
 }catch{return false;}};
 const openOffline=()=>{verified=true;openVerifiedApp();status('Hors connexion · données conservées ici · synchronisation au retour du réseau');};
 if(!navigator.onLine&&offlineAllowed())openOffline();
 else verifyAccess(epoch).then(ok=>{if(ok){openVerifiedApp();synchronise();}})
 .catch(error=>{if(epoch!==authEpoch)return;
  // Une erreur réseau (y compris un faux état « en ligne ») ne déconnecte pas le compte.
  // Un accès refusé / une session invalide ne donne jamais accès au cache hors ligne.
  if(!error?.status&&offlineAllowed())openOffline();
  else if(error?.status===401||error?.status===403){forgetSession();showLogin('Session expirée ou accès refusé. Reconnecte-toi en ligne.');}
  else showLogin('Connexion requise. Connecte-toi à Internet une fois pour activer le mode hors ligne.');
 });
}

setInterval(()=>{if(document.visibilityState!=='hidden'&&navigator.onLine)synchronise();},15000);
window.addEventListener('online',()=>synchronise());window.addEventListener('offline',()=>{if(verified)status('Hors connexion · modifications conservées ici · synchronisation au retour du réseau');});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&navigator.onLine)synchronise();});
window.addEventListener('storage',event=>{if(event.key==='sdchauffage-lock-event'&&verified)lockApp('Session fermée dans un autre onglet.');if(verified&&event.key===KEY&&event.newValue){try{const other=normalise(JSON.parse(event.newValue),true);const merged=mergeData(lastDisk||base,db,other);if(!merged.conflicts.length&&!editing()){db=merged.data;lastDisk=clone(other);render();queue();}else status('Autre onglet modifié · ferme le formulaire puis actualise',true);}catch{}}});
})();

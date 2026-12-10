/* Núcleo ADM — registro de atividade (log) + painel de administração.
   Grava em Firestore: coleção "logs" (somente criação; leitura só do administrador).
   O app funciona normalmente mesmo que este arquivo falhe: tudo aqui é protegido por try/catch. */
(function(){
'use strict';
var ADMINS=['secmobilidadeurbana@gmail.com'];
var TZ='America/Sao_Paulo';
var RULES_URL='https://console.firebase.google.com/project/cameras-arraial/firestore/databases/-default-/rules';
var RULE_SNIPPET="    match /logs/{id} {\n      allow read: if request.auth != null\n        && request.auth.token.email.lower() == 'secmobilidadeurbana@gmail.com';\n      allow create: if request.auth != null\n        && request.resource.data.u == request.auth.token.email.lower();\n      allow update, delete: if false;\n    }";
var PRES_SNIPPET="    match /presence/{id} {\n      allow read: if request.auth != null\n        && request.auth.token.email.lower() == 'secmobilidadeurbana@gmail.com';\n      allow create, update: if request.auth != null\n        && request.resource.data.u == request.auth.token.email.lower();\n      allow delete: if request.auth != null;\n    }";
var CATS={
  sessao:{n:'Sessão',c:'#22D3EE',i:'⏻'},
  nav:{n:'Navegação',c:'#A78BFA',i:'◈'},
  cameras:{n:'Câmeras',c:'#34D399',i:'◉'},
  status:{n:'Status',c:'#F5B84B',i:'⚡'},
  oc:{n:'Ocorrências',c:'#FB7185',i:'⚠'},
  sol:{n:'Solicitações',c:'#F472B6',i:'✦'},
  doc:{n:'Documentos',c:'#38BDF8',i:'❖'},
  ui:{n:'Cliques',c:'#8FA0B8',i:'◌'},
  acesso:{n:'Acessos',c:'#FACC15',i:'⚿'},
  sys:{n:'Sistema',c:'#94A3B8',i:'⚙'}
};
var CAT_ORDER=['sessao','nav','cameras','status','oc','sol','doc','acesso','ui','sys'];
var RULES_FULL=["rules_version = '2';","service cloud.firestore {","  match /databases/{database}/documents {","    function me() { return request.auth.token.email.lower(); }","    function nivelDe() {","      return exists(/databases/$(database)/documents/acessos/$(me()))","        ? get(/databases/$(database)/documents/acessos/$(me())).data.nivel : 'ver';","    }","    function isEditor() {","      return request.auth != null","        && (me() in [","          'secmobilidadeurbana@gmail.com',","          'secmobilidadeurbana2026@gmail.com',","          'sem-uso@exemplo.invalid'","        ] || nivelDe() in ['editar', 'total']);","    }","    function isAdm() {","      return request.auth != null","        && (me() == 'secmobilidadeurbana@gmail.com' || nivelDe() == 'total');","    }","    match /cameras/{id} {","      allow read: if request.auth != null;","      allow write: if isEditor();","    }","    match /config/{id} {","      allow read: if request.auth != null;","      allow write: if isEditor();","    }","    match /acessos/{em} {","      allow read: if request.auth != null && (isAdm() || em == me());","      allow create, update: if isAdm() && request.resource.data.nivel in ['ver', 'editar', 'total'];","      allow delete: if isAdm() && em != 'secmobilidadeurbana@gmail.com';","    }","    match /presence/{id} {","      allow read: if isAdm();","      allow create, update: if request.auth != null","        && request.resource.data.u == me();","      allow delete: if request.auth != null;","    }","    match /logs/{id} {","      allow read: if isAdm();","      allow create: if request.auth != null","        && request.resource.data.u == me();","      allow update, delete: if false;","    }","  }","}"].join('\n');
var NIVEIS=[['ver','Só visualiza','vê câmeras e mapa; relatórios e documentos só se você liberar'],['editar','Edita','altera câmeras, ocorrências e solicitações'],['total','Total (ADM)','edita + engrenagem, registro e acessos']];
var VIEWS={painel:'Painel',mapa:'Mapa',zona:'Zonas',ocorr:'Ocorrências'};
function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function safe(fn){return function(){try{return fn.apply(this,arguments)}catch(e){try{console.warn('[adm]',e)}catch(x){}}}}

/* ================= dispositivo / versão ================= */
var VER='';try{if(window.caches)caches.keys().then(function(k){var v=k.filter(function(x){return /^cam-v\d+/.test(x)})[0];if(v)VER=v}).catch(function(){})}catch(e){}
function dev(){var u=navigator.userAgent||'',os='Outro',br='Navegador';
  if(/iPhone/.test(u))os='iPhone';else if(/iPad/.test(u))os='iPad';else if(/Android/.test(u))os='Android';else if(/Windows/.test(u))os='Windows';else if(/Mac OS X/.test(u))os='Mac';else if(/Linux/.test(u))os='Linux';
  if(/Edg\//.test(u))br='Edge';else if(/OPR\/|Opera/.test(u))br='Opera';else if(/Chrome|CriOS/.test(u))br='Chrome';else if(/Firefox|FxiOS/.test(u))br='Firefox';else if(/Safari/.test(u))br='Safari';
  var pwa=false;try{pwa=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}catch(e){}
  return os+' · '+br+(pwa?' (app instalado)':'')}
var SID=Math.random().toString(36).slice(2,8);
function view(){var h=(location.hash||'').replace('#','');return VIEWS[h]?h:'painel'}

/* ================= registrador ================= */
var Q=[],last={k:'',t:0},ST={denied:false,sent:0};
function clean(v,d){d=d||0;if(v==null)return v;var t=typeof v;
  if(t==='string')return v.indexOf('data:')===0?'[imagem]':v.slice(0,300);
  if(t==='number'||t==='boolean')return v;
  if(d>=3)return String(v).slice(0,80);
  if(Array.isArray(v))return v.slice(0,25).map(function(x){return clean(x,d+1)});
  if(t==='object'){var o={},n=0;for(var k in v){if(!Object.prototype.hasOwnProperty.call(v,k))continue;if(v[k]===undefined)continue;if(n++>=25)break;o[k]=clean(v[k],d+1)}return o}
  return String(v).slice(0,80)}
function ready(){try{return typeof auth!=='undefined'&&auth&&auth.currentUser&&typeof db!=='undefined'&&db}catch(e){return false}}
function send(e){
  try{e.u=(auth.currentUser.email||'').toLowerCase();e.tt=firebase.firestore.FieldValue.serverTimestamp();
    return db.collection('logs').add(e).then(function(){ST.sent++;ST.denied=false}).catch(function(err){if(err&&err.code==='permission-denied'){ST.denied=true;if(P.open)render()}})}
  catch(x){return Promise.resolve()}}
function log(c,a,m,d){
  if(A&&A.pause)return Promise.resolve();
  try{var key=c+'|'+a+'|'+m,now=Date.now();if(last.k===key&&now-last.t<700)return Promise.resolve();last={k:key,t:now};
    var e={ts:now,c:c,a:a,m:String(m).slice(0,400),d:clean(d||{}),v:VER,dev:dev(),s:SID,p:view()};
    if(!ready()){Q.push(e);if(Q.length>40)Q.shift();return Promise.resolve()}
    return send(e)}catch(x){return Promise.resolve()}}
function flush(){while(Q.length&&ready())send(Q.shift())}

/* ================= presença (quem está com o app aberto agora) ================= */
var PR={rows:[],unsub:null,denied:false,sig:'',hb:0};
var PRES_MS=180000;
function myEmail(){try{return (auth.currentUser.email||'').toLowerCase()}catch(e){return ''}}
function beat(){if(!ready())return;try{db.collection('presence').doc(SID).set({u:myEmail(),s:SID,dev:dev(),p:view(),v:VER,ts:Date.now(),t:firebase.firestore.FieldValue.serverTimestamp()}).then(null,function(e){if(e&&e.code==='permission-denied')PR.denied=true})}catch(e){}}
function unbeat(){try{if(ready())db.collection('presence').doc(SID).delete().then(null,function(){})}catch(e){}}
function startBeat(){clearInterval(PR.hb);beat();PR.hb=setInterval(beat,40000)}
function stopBeat(){clearInterval(PR.hb);PR.hb=0}
function onlineNow(){var cut=Date.now()-PRES_MS;return PR.rows.filter(function(r){return r.at>=cut}).sort(function(a,b){return b.at-a.at})}
function onlineSig(){return onlineNow().map(function(r){return r.id+'|'+r.p}).join(',')+(PR.denied?'!':'')}
function presChanged(){if(!P.open)return;var sg=onlineSig();if(sg!==PR.sig){PR.sig=sg;rsoft()}}
function subscribePres(){if(PR.unsub){try{PR.unsub()}catch(e){}PR.unsub=null}if(!ready())return;
  try{PR.unsub=db.collection('presence').onSnapshot(function(sn){PR.denied=false;var old=Date.now()-36e5;
    PR.rows=sn.docs.map(function(d){var x=d.data();x.id=d.id;var t=x.t&&x.t.toDate?x.t.toDate().getTime():0;x.at=t||x.ts||0;if(x.at&&x.at<old&&d.id!==SID){try{d.ref.delete()}catch(e){}}return x});presChanged()},
    function(err){if(err&&err.code==='permission-denied')PR.denied=true;PR.rows=[];PR.sig='';if(P.open)render()})}catch(e){}}

/* ================= formatação ================= */
function fdt(ms){if(ms==null||ms==='')return '—';return new Date(ms).toLocaleString('pt-BR',{timeZone:TZ,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})}
function ftime(ms){return new Date(ms).toLocaleTimeString('pt-BR',{timeZone:TZ,hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})}
function loc(ms){return new Date(ms-3*36e5)} /* UTC-3 fixo (Brasília) */
function dayKey(ms){var l=loc(ms);return l.getUTCFullYear()+'-'+String(l.getUTCMonth()+1).padStart(2,'0')+'-'+String(l.getUTCDate()).padStart(2,'0')}
function rel(ms){var s=Math.max(0,Math.round((Date.now()-ms)/1000));if(s<8)return 'agora';if(s<60)return 'há '+s+' s';var m=Math.floor(s/60);if(m<60)return 'há '+m+' min';var h=Math.floor(m/60);if(h<24)return 'há '+h+' h';var d=Math.floor(h/24);return 'há '+d+(d>1?' dias':' dia')}
function dayLabel(k){var t=dayKey(Date.now()),y=dayKey(Date.now()-864e5);if(k===t)return 'Hoje';if(k===y)return 'Ontem';var p=k.split('-');var dt=new Date(Date.UTC(+p[0],+p[1]-1,+p[2],12));return dt.toLocaleDateString('pt-BR',{timeZone:'UTC',weekday:'long',day:'2-digit',month:'long',year:'numeric'})}
function hue(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))%360;return h}
function who(u){return (u||'?').split('@')[0]}
function initials(u){var n=who(u).replace(/[^a-zA-Z0-9]/g,'');return (n.slice(0,2)||'?').toUpperCase()}
function avatar(u,big){return '<span class="adm-av'+(big?' big':'')+'" style="--h:'+hue(u||'')+'">'+esc(initials(u))+'</span>'}

/* ================= diffs de dados ================= */
function short(v){if(v==null||v==='')return '—';if(typeof v==='object'){try{return JSON.stringify(v).slice(0,120)}catch(e){return '[obj]'}}var s=String(v);return s.length>90?s.slice(0,90)+'…':s}
function tsField(k){return /^(ini|fim|det|resolvidoEm|criado|concluidaEm|data)$/.test(k)}
function fval(k,v){if(v==null||v==='')return '—';if(tsField(k)&&typeof v==='number')return fdt(v);return short(v)}
function pt(id){try{return typeof pad==='function'?pad(id):String(id)}catch(e){return String(id)}}
function cname(id){try{var c=byId(id);return c?cn(c):''}catch(e){return ''}}
function camTxt(id){return id==null?'':(' · ponto '+pt(id)+(cname(id)?' ('+cname(id)+')':''))}
function mapBy(a){var m={};(a||[]).forEach(function(x){if(x&&x.id!=null)m[x.id]=x});return m}
function diffObj(a,b,skip){var out={};var keys={};Object.keys(a||{}).forEach(function(k){keys[k]=1});Object.keys(b||{}).forEach(function(k){keys[k]=1});
  Object.keys(keys).forEach(function(k){if(skip&&skip.indexOf(k)>=0)return;var x=JSON.stringify(a&&a[k]),y=JSON.stringify(b&&b[k]);if(x!==y)out[k]=[a&&a[k],b&&b[k]]});return out}
var OCL_LABEL={nivel:'nível',obs:'observações',status:'status',fim:'fim da queda',resolvidoEm:'resolução',os:'Ordem de Serviço',cam:'ponto',res:'solução',por:'registrada por',ini:'início',det:'detectada em'};
var SOL_LABEL={tipo:'tipo',prio:'prioridade',prazo:'prazo',cam:'ponto',local:'local',desc:'descrição',status:'status',concluidaEm:'conclusão',lat:'latitude',lon:'longitude'};
function detFrom(df,label){var d={};Object.keys(df).forEach(function(k){d[(label[k]||k)]={antes:fval(k,df[k][0]),depois:fval(k,df[k][1])}});return d}
function lineFrom(df,label){return Object.keys(df).slice(0,6).map(function(k){return (label[k]||k)+' '+(typeof df[k][0]==='object'&&df[k][0]!==null||typeof df[k][1]==='object'&&df[k][1]!==null?'alterado':'“'+fval(k,df[k][0])+'” → “'+fval(k,df[k][1])+'”')}).join('; ')}

var A={};
A.diffOc=safe(function(bf,af){var B=mapBy(bf),F=mapBy(af),add=[],del=[];
  Object.keys(F).forEach(function(id){if(!B[id])add.push(F[id])});Object.keys(B).forEach(function(id){if(!F[id])del.push(B[id])});
  if(add.length>3)log('oc','gerar','Gerou '+add.length+' ocorrências de uma vez',{numeros:add.map(function(o){return o.numero})});
  else add.forEach(function(o){log('oc','gerar','Ocorrência '+o.numero+' gerada'+camTxt(o.cam),{numero:o.numero,ponto:pt(o.cam),nivel:o.nivel,registradaPor:o.por||''})});
  if(del.length>3)log('oc','excluir','Excluiu '+del.length+' ocorrências de uma vez',{numeros:del.map(function(o){return o.numero})});
  else del.forEach(function(o){log('oc','excluir','Excluiu a ocorrência '+o.numero+camTxt(o.cam),{numero:o.numero,ponto:pt(o.cam),status:o.status||''})});
  Object.keys(F).forEach(function(id){var b=B[id],f=F[id];if(!b)return;var df=diffObj(b,f,['id','numero']);var ks=Object.keys(df);if(!ks.length)return;
    if(df.os&&!(b.os&&b.os.num)&&f.os&&f.os.num){log('oc','os','Emitiu a Ordem de Serviço '+f.os.num+' para a ocorrência '+f.numero+camTxt(f.cam),{os:f.os.num,ocorrencia:f.numero,empresa:f.os.empresa||''});delete df.os;ks=Object.keys(df);if(!ks.length)return}
    if((df.resolvidoEm||df.status)&&f.status==='Encerrada'&&b.status!=='Encerrada'){log('oc','resolver','Resolveu a ocorrência '+f.numero+camTxt(f.cam),detFrom(df,OCL_LABEL));return}
    log('oc','editar','Alterou a ocorrência '+f.numero+camTxt(f.cam)+': '+lineFrom(df,OCL_LABEL),detFrom(df,OCL_LABEL))})});
A.diffSol=safe(function(bf,af){var B=mapBy(bf),F=mapBy(af);
  Object.keys(F).forEach(function(id){var f=F[id],b=B[id];
    if(!b){log('sol','criar','Criou a solicitação '+f.numero+' · '+(f.tipo||'')+camTxt(f.cam)+' · prioridade '+(f.prio||'Normal'),{numero:f.numero,tipo:f.tipo,prioridade:f.prio,prazo:f.prazo||'',local:f.local||'',descricao:f.desc||''});return}
    var df=diffObj(b,f,['id','numero']);if(!Object.keys(df).length)return;
    if(df.status&&f.status==='Concluída'){log('sol','concluir','Marcou a solicitação '+f.numero+' como concluída',detFrom(df,SOL_LABEL));return}
    log('sol','editar','Alterou a solicitação '+f.numero+': '+lineFrom(df,SOL_LABEL),detFrom(df,SOL_LABEL))});
  Object.keys(B).forEach(function(id){if(!F[id])log('sol','excluir','Excluiu a solicitação '+B[id].numero+' · '+(B[id].tipo||''),{numero:B[id].numero,tipo:B[id].tipo})})});
var PREV=null;
function camSnap(){try{return cams.map(function(c){return {id:c.id,nome:c.name,tipo:(typeof TYPES!=='undefined'&&TYPES[c.t]?TYPES[c.t][0]:c.t),lat:c.lat,lon:c.lon,nota:c.nota||'',motivo:c.motivo||'',causa:c.mcat||'',codigo:c.cod||''}})}catch(e){return null}}
function camDiff(){var now=camSnap();if(!now)return;if(!PREV){PREV=now;return}
  var B=mapBy(PREV),F=mapBy(now);
  Object.keys(F).forEach(function(id){var f=F[id],b=B[id];
    if(!b){log('cameras','criar','Cadastrou o ponto '+pt(f.id)+' · '+f.nome,{ponto:pt(f.id),nome:f.nome,tipo:f.tipo,lat:f.lat,lon:f.lon});return}
    var df=diffObj(b,f,['id']);var ks=Object.keys(df);if(!ks.length)return;
    var L={nome:'nome',tipo:'tipo',lat:'latitude',lon:'longitude',nota:'observação do poste',motivo:'motivo offline',causa:'causa offline',codigo:'código'};
    var d={};ks.forEach(function(k){d[L[k]||k]={antes:short(df[k][0]),depois:short(df[k][1])}});
    log('cameras','editar','Editou o ponto '+pt(f.id)+' · '+f.nome+': '+ks.slice(0,5).map(function(k){return (L[k]||k)+' “'+short(df[k][0])+'” → “'+short(df[k][1])+'”'}).join('; '),d)});
  Object.keys(B).forEach(function(id){if(!F[id])log('cameras','excluir','Excluiu o ponto '+pt(B[id].id)+' · '+B[id].nome,{ponto:pt(B[id].id),nome:B[id].nome})});
  PREV=now}
A.log=log;window.ADM=A;

/* ================= ganchos no app ================= */
function wrap(name,after){var f=window[name];if(typeof f!=='function'||f.__adm)return;
  var w=function(){var args=arguments,r=f.apply(this,args);try{after(args,r)}catch(e){}return r};w.__adm=1;window[name]=w}
function wrapAsync(name,after){var f=window[name];if(typeof f!=='function'||f.__adm)return;
  var w=function(){var args=arguments,r=f.apply(this,args);try{if(r&&r.then)r.then(function(x){try{after(args,x)}catch(e){}},function(e){try{log('doc','erro','Falha ao gerar documento ('+name+'): '+(e&&e.message||e),{})}catch(x){}})}catch(e){}return r};w.__adm=1;window[name]=w}
var DOCN={oc:'Ocorrência',os:'Ordem de Serviço',sol:'Solicitação'};
function kb(x){return x&&x.length?Math.round(x.length/1024):0}
function installHooks(){
  wrap('loadList',function(){camDiffPrime()});
  wrap('saveList',function(){camDiff()});
  wrap('setStatus',function(a){var c=a[0];if(!c)return;log('status','camera','Marcou '+pt(c.id)+' · '+cname(c.id)+' como '+(c.on?'ONLINE':'OFFLINE'),{ponto:pt(c.id),nome:cname(c.id),novo:c.on?'online':'offline'})});
  wrap('select',function(a){var c=a[0];if(c&&c.id!=null)log('nav','ponto','Abriu o ponto '+pt(c.id)+' · '+cname(c.id),{ponto:pt(c.id)})});
  var NAMES=VIEWS,lastV=view(),og=window.go;
  if(typeof og==='function'&&!og.__adm){var g=function(v){var r=og.apply(this,arguments);try{var n=VIEWS[v]?v:'painel';if(n!==lastV){log('nav','tela','Abriu a tela “'+NAMES[n]+'”',{de:NAMES[lastV],para:NAMES[n]});lastV=n;beat()}}catch(e){}return r};g.__adm=1;window.go=g}
  wrapAsync('gerarRelatorioPDF',function(a,r){log('doc','relatorio','Gerou o relatório mensal em PDF',{formato:'pdf',pontos:(a[0]||[]).length,fotos:(a[6]||[]).length,tamanhoKB:kb(r)})});
  wrapAsync('gerarRelatorioDOCX',function(a,r){log('doc','relatorio','Gerou o relatório mensal em Word',{formato:'docx',pontos:(a[0]||[]).length,fotos:(a[6]||[]).length,tamanhoKB:kb(r)})});
  wrapAsync('gerarDocOcorrencia',function(a,r){var d=a[1]||{};log('doc','gerar','Gerou '+(DOCN[a[0]]||'documento')+' '+(d.numero||'')+' em PDF',{tipo:DOCN[a[0]]||a[0],numero:d.numero||'',formato:'pdf',tamanhoKB:kb(r)})});
  wrapAsync('gerarDocOcorrenciaDOCX',function(a,r){var d=a[1]||{};log('doc','gerar','Gerou '+(DOCN[a[0]]||'documento')+' '+(d.numero||'')+' em Word',{tipo:DOCN[a[0]]||a[0],numero:d.numero||'',formato:'docx',tamanhoKB:kb(r)})});
}
function camDiffPrime(){PREV=camSnap()}

/* sessão / rede / erros / cliques */
var explicit=false,errN=0;
function checkAdm(u){var em=(u.email||'').toLowerCase();if(ADMINS.indexOf(em)>=0)return Promise.resolve(true);
  try{return db.collection('acessos').doc(em).get().then(function(d){return !!(d.exists&&d.data().nivel==='total')},function(){return false})}catch(e){return Promise.resolve(false)}}
function installSession(){
  if(typeof auth==='undefined'||!auth)return;
  var lf=$('lf');if(lf)lf.addEventListener('submit',function(){explicit=true},true);
  var out=$('out');if(out)out.addEventListener('click',function(e){if(!ready())return;e.stopImmediatePropagation();e.preventDefault();var done=false,go=function(){if(done)return;done=true;try{auth.signOut()}catch(x){}};
    var p=log('sessao','sair','Saiu do app (logout)',{});unbeat();stopBeat();setTimeout(go,1500);Promise.resolve(p).then(go,go)},true);
  auth.onAuthStateChanged(function(u){
    if(u)checkAdm(u).then(gearShow);else gearShow(false);
    if(!u){try{sessionStorage.removeItem('adm_s')}catch(e){}stopBeat();if(P.open)closeP();return}
    flush();startBeat();var first=true;try{first=!sessionStorage.getItem('adm_s');sessionStorage.setItem('adm_s','1')}catch(e){}
    if(first)log('sessao',explicit?'login':'abrir',explicit?'Fez login no app':'Abriu o app (sessão ativa)',{dispositivo:dev(),tela:VIEWS[view()],versao:VER});
    explicit=false});
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')beat()});
  addEventListener('pagehide',function(){unbeat()});
  addEventListener('offline',function(){log('sys','rede','Perdeu a conexão com a internet',{})});
  addEventListener('online',function(){log('sys','rede','Conexão com a internet restabelecida',{})});
  addEventListener('error',function(e){if(errN++>=5)return;var m=(e&&e.message)||'';if(!m||/ResizeObserver/.test(m))return;log('sys','erro','Erro no app: '+m.slice(0,160),{arquivo:String(e.filename||'').split('/').pop(),linha:e.lineno||0})});
  addEventListener('unhandledrejection',function(e){if(errN++>=5)return;var r=e&&e.reason,m=(r&&r.message)||String(r||'');if(!m||/permission-denied|ResizeObserver|AbortError/.test(m))return;log('sys','erro','Falha não tratada: '+m.slice(0,160),{})});
  document.addEventListener('click',function(e){
    try{var el=e.target&&e.target.closest&&e.target.closest('button,summary,a[href],[role=tab],[data-go]');if(!el||el.closest('#adm')||el.closest('#login')||el.closest('.leaflet-control')||el.id==='adm-btn'||el.id==='out')return;
      var t=(el.getAttribute('aria-label')||el.title||el.textContent||'').replace(/\s+/g,' ').trim();if(!t)return;
      log('ui','clique','Clicou em “'+t.slice(0,70)+'”',{tela:VIEWS[view()],botao:el.id||undefined})}catch(x){}},true);
}

/* ================= painel ================= */
var P={open:false,tab:'feed',period:'24h',user:'',cats:{},q:'',limit:1000,rows:[],unsub:null,err:null,loaded:false,fresh:{},exp:{},shown:120,anim:true,states:null,tickT:0,statesAt:0};
CAT_ORDER.forEach(function(k){P.cats[k]=(k!=='ui')});
var PERIODS=[['1h','1 h',36e5],['24h','24 h',864e5],['7d','7 dias',7*864e5],['30d','30 dias',30*864e5],['all','Tudo',0]];
function css(){if($('adm-css'))return;var s=document.createElement('style');s.id='adm-css';s.textContent=
'.adm-gear{width:36px;height:36px;border-radius:50%;border:1px solid rgba(34,211,238,.45);background:rgba(11,18,32,.7);display:inline-grid;place-items:center;padding:0;color:var(--cy,#22D3EE);box-shadow:0 0 0 0 rgba(34,211,238,.4);animation:admpulse 3.2s ease-out infinite;vertical-align:middle}'
+'.adm-gear[hidden]{display:none}.adm-gear svg{width:20px;height:20px;transition:transform .8s cubic-bezier(.2,.8,.2,1)}.adm-gear:hover svg{transform:rotate(180deg)}'
+'@keyframes admpulse{0%{box-shadow:0 0 0 0 rgba(34,211,238,.35)}70%,100%{box-shadow:0 0 0 12px rgba(34,211,238,0)}}'
+'#adm{position:fixed;inset:0;z-index:2500;background:#050914;color:#E6EDF7;display:flex;flex-direction:column;opacity:0;transform:scale(1.015);transition:opacity .35s,transform .35s;font-family:Inter,system-ui,sans-serif;overflow:hidden}'
+'#adm.on{opacity:1;transform:none}#adm[hidden]{display:none}'
+'.adm-bg{position:absolute;inset:0;pointer-events:none;overflow:hidden}'
+'.adm-grid{position:absolute;left:-50%;right:-50%;bottom:-10%;height:80%;background-image:linear-gradient(rgba(34,211,238,.13) 1px,transparent 1px),linear-gradient(90deg,rgba(34,211,238,.13) 1px,transparent 1px);background-size:56px 56px;transform:perspective(500px) rotateX(62deg);transform-origin:50% 100%;animation:admgrid 7s linear infinite;-webkit-mask-image:linear-gradient(to top,#000 10%,transparent 85%);mask-image:linear-gradient(to top,#000 10%,transparent 85%);opacity:.55}'
+'@keyframes admgrid{to{background-position:0 56px}}'
+'.adm-orb{position:absolute;border-radius:50%;filter:blur(70px);opacity:.35;animation:admfloat 14s ease-in-out infinite alternate}.adm-orb.a{width:380px;height:380px;background:#22D3EE;top:-120px;right:-80px}.adm-orb.b{width:340px;height:340px;background:#A78BFA;top:30%;left:-140px;animation-delay:-5s}.adm-orb.c{width:300px;height:300px;background:#F472B6;bottom:-120px;right:20%;opacity:.18;animation-delay:-9s}'
+'@keyframes admfloat{to{transform:translate(40px,30px) scale(1.15)}}'
+'.adm-scan{position:absolute;left:0;right:0;height:140px;background:linear-gradient(to bottom,transparent,rgba(34,211,238,.07),transparent);animation:admscan 7s linear infinite}@keyframes admscan{from{top:-140px}to{top:100%}}'
+'.adm-hd{position:relative;z-index:2;display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:max(14px,env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) 12px max(16px,env(safe-area-inset-left,0px));border-bottom:1px solid rgba(34,211,238,.18);background:linear-gradient(to bottom,rgba(8,14,28,.92),rgba(8,14,28,.6));backdrop-filter:blur(10px)}'
+'.adm-ti{display:flex;align-items:center;gap:12px;min-width:0}.adm-ti svg{width:34px;height:34px;color:#22D3EE;flex:none;animation:admspin 18s linear infinite;filter:drop-shadow(0 0 8px rgba(34,211,238,.6))}@keyframes admspin{to{transform:rotate(360deg)}}'
+'.adm-ti h2{margin:0;font:700 19px/1.1 "Chakra Petch",Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;background:linear-gradient(90deg,#22D3EE,#A78BFA);-webkit-background-clip:text;background-clip:text;color:transparent}.adm-ti small{display:block;color:#8FA0B8;font-size:11.5px;letter-spacing:.06em;margin-top:3px}'
+'.adm-live{display:inline-flex;align-items:center;gap:7px;font:600 11px "Chakra Petch",Inter,sans-serif;letter-spacing:.16em;color:#34D399;padding:5px 11px;border:1px solid rgba(52,211,153,.4);border-radius:999px;background:rgba(52,211,153,.08)}.adm-live i{width:8px;height:8px;border-radius:50%;background:#34D399;box-shadow:0 0 10px #34D399;animation:admblink 1.4s ease-in-out infinite}@keyframes admblink{50%{opacity:.25}}'
+'.adm-live.off{color:#FB7185;border-color:rgba(251,113,133,.4);background:rgba(251,113,133,.08)}.adm-live.off i{background:#FB7185;box-shadow:0 0 10px #FB7185;animation:none}'
+'.adm-sp{flex:1}.adm-b{border:1px solid rgba(34,211,238,.35);background:rgba(15,26,46,.8);color:#E6EDF7;border-radius:12px;padding:9px 14px;font:600 13px Inter,sans-serif;cursor:pointer;transition:.2s}.adm-b:hover{border-color:#22D3EE;box-shadow:0 0 16px rgba(34,211,238,.25);transform:translateY(-1px)}.adm-b.x{width:40px;padding:9px 0;text-align:center;font-size:16px}'
+'.adm-body{position:relative;z-index:1;flex:1;overflow-y:auto;overflow-x:hidden;padding:16px max(16px,env(safe-area-inset-right,0px)) max(28px,env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px));-webkit-overflow-scrolling:touch;scroll-behavior:smooth}'
+'.adm-wrap{max-width:1180px;margin:0 auto;display:grid;gap:16px}'
+'.adm-seg{position:relative;display:inline-grid;grid-auto-flow:column;grid-auto-columns:1fr;border:1px solid rgba(34,211,238,.25);border-radius:14px;background:rgba(11,18,32,.75);padding:4px;--n:4;--i:0;max-width:100%}.adm-seg::before{content:"";position:absolute;top:4px;bottom:4px;left:4px;width:calc((100% - 8px)/var(--n));border-radius:10px;background:linear-gradient(135deg,rgba(34,211,238,.28),rgba(167,139,250,.28));border:1px solid rgba(34,211,238,.5);box-shadow:0 0 18px rgba(34,211,238,.2);transform:translateX(calc(100%*var(--i)));transition:transform .35s cubic-bezier(.3,1.2,.4,1)}'
+'.adm-seg button{position:relative;z-index:1;background:none;border:0;color:#8FA0B8;padding:9px 14px;font:600 12px "Chakra Petch",Inter,sans-serif;letter-spacing:.1em;text-transform:uppercase;cursor:pointer;white-space:nowrap;transition:color .2s}.adm-seg button[aria-pressed=true]{color:#E6F9FF}'
+'.adm-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.adm-k{position:relative;overflow:hidden;border:1px solid rgba(34,211,238,.2);border-radius:16px;padding:14px 16px;background:linear-gradient(160deg,rgba(15,26,46,.9),rgba(9,15,29,.9));min-width:0}.adm-k::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 40%,rgba(255,255,255,.06) 50%,transparent 60%);transform:translateX(-120%);animation:admshine 6s ease-in-out infinite}@keyframes admshine{60%,100%{transform:translateX(120%)}}'
+'.adm-k b{display:block;font:700 30px/1.1 "Chakra Petch",Inter,sans-serif;color:var(--c,#22D3EE);text-shadow:0 0 18px color-mix(in srgb,var(--c,#22D3EE) 50%,transparent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.adm-k span{display:block;margin-top:6px;font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:#8FA0B8}.adm-k svg{position:absolute;right:8px;bottom:6px;width:90px;height:34px;opacity:.7}'
+'.adm-bar{display:grid;gap:10px}.adm-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}'
+'.adm-in{flex:1 1 220px;min-width:0;background:rgba(11,18,32,.85);border:1px solid rgba(34,211,238,.25);border-radius:12px;color:#E6EDF7;padding:10px 14px;font:14px Inter,sans-serif;outline:0;transition:.2s}.adm-in:focus{border-color:#22D3EE;box-shadow:0 0 0 3px rgba(34,211,238,.15)}'
+'select.adm-in{flex:0 1 220px;appearance:none;-webkit-appearance:none;cursor:pointer}'
+'.adm-chips{display:flex;gap:7px;flex-wrap:wrap}.adm-chip{display:inline-flex;align-items:center;gap:7px;border:1px solid color-mix(in srgb,var(--c) 45%,transparent);border-radius:999px;background:transparent;color:#8FA0B8;padding:6px 12px;font:600 12px Inter,sans-serif;cursor:pointer;transition:.2s;opacity:.55}.adm-chip[aria-pressed=true]{opacity:1;color:#fff;background:color-mix(in srgb,var(--c) 18%,transparent);box-shadow:0 0 14px color-mix(in srgb,var(--c) 28%,transparent)}.adm-chip em{font-style:normal;font-size:11px;opacity:.75}'
+'.adm-day{position:sticky;top:-16px;z-index:3;margin:10px 0 2px;padding:7px 0;font:600 11px "Chakra Petch",Inter,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#22D3EE;background:linear-gradient(to bottom,#050914 70%,transparent)}.adm-day::after{content:"";display:inline-block;vertical-align:middle;margin-left:12px;width:60px;height:1px;background:linear-gradient(90deg,#22D3EE,transparent)}'
+'.adm-feed{display:grid;gap:8px}.ai{position:relative;display:grid;grid-template-columns:38px 1fr;gap:12px;padding:12px 14px 12px 16px;border:1px solid rgba(143,160,184,.16);border-left:3px solid var(--c);border-radius:14px;background:linear-gradient(100deg,color-mix(in srgb,var(--c) 7%,#0B1220),rgba(9,15,29,.92));cursor:pointer;transition:transform .2s,border-color .2s,box-shadow .2s;min-width:0}.ai:hover{transform:translateX(3px);border-color:color-mix(in srgb,var(--c) 55%,transparent);box-shadow:0 6px 24px rgba(0,0,0,.35)}'
+'.ai-ic{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-size:17px;color:var(--c);background:color-mix(in srgb,var(--c) 14%,transparent);border:1px solid color-mix(in srgb,var(--c) 40%,transparent)}.ai-main{min-width:0}'
+'.ai-top{display:flex;gap:9px;align-items:center;flex-wrap:wrap;font-size:12px;color:#8FA0B8}.ai-top time{margin-left:auto;font:500 12px "Chakra Petch",Inter,sans-serif;letter-spacing:.06em;color:#B8C6DB}.ai-cat{font:600 10px "Chakra Petch",Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--c)}.ai-who{display:inline-flex;align-items:center;gap:7px;color:#E6EDF7;font-weight:600;min-width:0}'
+'.ai-msg{margin-top:5px;font-size:14px;line-height:1.45;color:#E6EDF7;overflow-wrap:anywhere}.ai-meta{margin-top:4px;font-size:11.5px;color:#6F819B}'
+'.ai-det{display:grid;grid-template-rows:0fr;transition:grid-template-rows .3s}.ai.open .ai-det{grid-template-rows:1fr}.ai-det>div{overflow:hidden}.ai-dt{margin-top:10px;border-top:1px dashed rgba(143,160,184,.25);padding-top:10px;display:grid;gap:6px;font-size:12.5px}.ai-dr{display:grid;grid-template-columns:minmax(90px,150px) 1fr;gap:10px}.ai-dr b{color:#8FA0B8;font-weight:500}.ai-dr code{font:12px ui-monospace,Menlo,Consolas,monospace;overflow-wrap:anywhere;color:#CFE3F5}.d-old{color:#FB7185;text-decoration:line-through;text-decoration-color:rgba(251,113,133,.5)}.d-new{color:#34D399}'
+'.adm-av{--h:200;display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;font:700 10px "Chakra Petch",Inter,sans-serif;color:#04101c;background:linear-gradient(135deg,hsl(var(--h),80%,62%),hsl(calc(var(--h) + 50),75%,55%));flex:none}.adm-av.big{width:46px;height:46px;font-size:16px}'
+'.ai.in,.adm-card.in,.adm-k.in{animation:admin .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--d,0)*38ms)}@keyframes admin{from{opacity:0;transform:translateY(14px) scale(.98)}}'
+'.ai.new{animation:admnew 2.4s ease-out both}@keyframes admnew{0%{opacity:0;transform:translateX(-26px);box-shadow:0 0 0 0 var(--c)}12%{opacity:1;transform:none;box-shadow:0 0 30px 2px var(--c);background-color:color-mix(in srgb,var(--c) 22%,#0B1220)}100%{box-shadow:0 0 0 0 transparent}}'
+'.adm-more{justify-self:center;margin-top:6px}.adm-empty{text-align:center;padding:48px 16px;color:#6F819B}.adm-empty big{display:block;font-size:44px;margin-bottom:8px;filter:grayscale(.4)}'
+'.adm-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:14px}.adm-card{border:1px solid rgba(34,211,238,.18);border-radius:18px;padding:16px;background:linear-gradient(160deg,rgba(15,26,46,.88),rgba(8,13,26,.92));min-width:0}.adm-card h3{margin:0 0 12px;font:600 12px "Chakra Petch",Inter,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#8FA0B8}'
+'.adm-us{cursor:pointer;display:grid;gap:12px;transition:.25s}.adm-us:hover{transform:translateY(-3px);border-color:rgba(34,211,238,.6);box-shadow:0 10px 30px rgba(0,0,0,.4),0 0 24px rgba(34,211,238,.12)}.adm-us .h{display:flex;gap:12px;align-items:center;min-width:0}.adm-us .h div{min-width:0}.adm-us .h b{display:block;font-size:15px;overflow:hidden;text-overflow:ellipsis}.adm-us .h small{color:#8FA0B8;font-size:12px}'
+'.adm-mini{display:grid;gap:6px}.adm-mi{display:grid;grid-template-columns:92px 1fr 34px;gap:8px;align-items:center;font-size:11.5px;color:#8FA0B8}.adm-mi i{display:block;height:6px;border-radius:99px;background:rgba(143,160,184,.15);overflow:hidden}.adm-mi i s{display:block;height:100%;width:var(--w);border-radius:99px;background:var(--c);transform-origin:left;animation:admgrow .9s cubic-bezier(.2,.8,.2,1) both}.adm-mi span{text-align:right;color:#CFE3F5}@keyframes admgrow{from{transform:scaleX(0)}}'
+'.adm-chart{width:100%;height:auto;display:block;overflow:visible}.adm-chart text{fill:#6F819B;font:10px "Chakra Petch",Inter,sans-serif}.adm-bar{transform-origin:50% 100%;transform-box:fill-box;animation:admbar .8s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--d,0)*22ms)}@keyframes admbar{from{transform:scaleY(0)}}'
+'.adm-donut circle{fill:none;stroke-width:15;transform:rotate(-90deg);transform-origin:50% 50%;animation:admdonut 1.1s cubic-bezier(.2,.8,.2,1) both}@keyframes admdonut{from{stroke-dasharray:0 999!important}}'
+'.adm-ins{display:block;font-size:13.5px;color:#B8C6DB}.adm-ins b{color:#22D3EE;font-family:"Chakra Petch",Inter,sans-serif}'
+'.adm-heat{display:grid;grid-template-columns:34px repeat(24,1fr);gap:3px;font-size:9.5px;color:#6F819B}.adm-heat i{display:block;aspect-ratio:1;border-radius:4px;background:rgba(34,211,238,var(--a,.04));transition:.2s;animation:admfade .6s both;animation-delay:calc(var(--d,0)*6ms)}.adm-heat i:hover{outline:1px solid #22D3EE}.adm-heat span{display:flex;align-items:center}@keyframes admfade{from{opacity:0;transform:scale(.4)}}'
+'.adm-warn{border:1px solid rgba(245,184,75,.5);background:linear-gradient(135deg,rgba(245,184,75,.1),rgba(251,113,133,.06));border-radius:18px;padding:18px;display:grid;gap:12px}.adm-warn h3{margin:0;font:700 15px "Chakra Petch",Inter,sans-serif;letter-spacing:.06em;color:#F5B84B}.adm-warn ol{margin:0;padding-left:20px;display:grid;gap:6px;font-size:13.5px;color:#D5DFEE}.adm-warn pre{margin:0;padding:12px;border-radius:12px;background:#04080f;border:1px solid rgba(143,160,184,.25);color:#CFE3F5;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;overflow:auto;white-space:pre}'
+'.adm-st{display:flex;align-items:center;gap:12px;padding:11px 0;border-top:1px solid rgba(143,160,184,.14);font-size:13px}.adm-st:first-of-type{border-top:0}.adm-st i{width:9px;height:9px;border-radius:50%;flex:none;background:var(--c);box-shadow:0 0 10px var(--c)}.adm-st div{flex:1;min-width:0;overflow-wrap:anywhere}.adm-st small{color:#6F819B;display:block}.adm-st time{color:#B8C6DB;font:500 12px "Chakra Petch",Inter,sans-serif;white-space:nowrap}'
+'.adm-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#34D399;box-shadow:0 0 10px #34D399;margin-right:10px;animation:admblink 1.4s ease-in-out infinite}.adm-on{border-color:rgba(52,211,153,.35)}.adm-onl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px}.adm-ou{display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:14px;border:1px solid rgba(52,211,153,.25);background:rgba(52,211,153,.06);min-width:0}.adm-ou b{display:block;font-size:14px;overflow-wrap:anywhere}.adm-ou em{font-style:normal;color:#8FA0B8;font-weight:400;font-size:12px}.adm-ou small{display:block;color:#8FA0B8;font-size:11.5px;margin-top:2px}'
+'.adm-fg{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px;margin-bottom:12px}.adm-fg label{display:grid;gap:6px;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;color:#8FA0B8;min-width:0}.adm-fg .adm-in{flex:none;width:100%;box-sizing:border-box;text-transform:none;letter-spacing:0}.adm-pw{display:flex;gap:6px;min-width:0}.adm-pw .adm-in{flex:1 1 0}'
+'.adm-niv{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px;margin-bottom:14px}.adm-nv{text-align:left;border:1px solid rgba(143,160,184,.25);border-radius:14px;background:rgba(11,18,32,.7);color:#B8C6DB;padding:11px 13px;cursor:pointer;font:inherit;transition:.2s;display:grid;gap:3px}.adm-nv b{font:600 13px "Chakra Petch",Inter,sans-serif;letter-spacing:.06em}.adm-nv small{color:#6F819B;font-size:11.5px}.adm-nv[aria-pressed=true]{border-color:#22D3EE;background:linear-gradient(135deg,rgba(34,211,238,.16),rgba(167,139,250,.14));color:#fff;box-shadow:0 0 18px rgba(34,211,238,.18)}'
+'.adm-b.pri{background:linear-gradient(135deg,#0E7490,#6D28D9);border-color:#22D3EE}.adm-b.dng{border-color:#FB7185;color:#FB7185}.adm-b[disabled]{opacity:.5;cursor:wait}.adm-hint{font-size:12px;color:#6F819B}.adm-msg{margin-top:12px;padding:10px 12px;border-radius:12px;font-size:13px}.adm-msg.err{background:rgba(251,113,133,.1);border:1px solid rgba(251,113,133,.4);color:#FDA4AF}.adm-msg.info{background:rgba(34,211,238,.08);border:1px solid rgba(34,211,238,.3);color:#A5F3FC}'
+'.adm-ok{margin-top:12px;padding:12px;border-radius:14px;border:1px solid rgba(52,211,153,.4);background:rgba(52,211,153,.07);display:grid;gap:10px;font-size:13px;color:#A7F3D0}.adm-ok pre{margin:0;padding:10px;border-radius:10px;background:#04080f;color:#E6EDF7;font:12.5px/1.6 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}.adm-ok .adm-b{justify-self:start}'
+'.adm-chk{display:inline-flex;gap:8px;align-items:center;font-size:12.5px;color:#B8C6DB;cursor:pointer;margin:0 0 12px}.adm-chk input{accent-color:#22D3EE;width:16px;height:16px}.adm-rl{margin:0;white-space:nowrap}'
+'.adm-acl{display:grid;gap:8px}.adm-ar{display:flex;gap:12px;align-items:center;padding:10px 12px;border:1px solid rgba(143,160,184,.16);border-radius:14px;background:rgba(9,15,29,.7);flex-wrap:wrap}.adm-ai{flex:1 1 200px;min-width:0}.adm-ai b{display:block;font-size:14px;overflow-wrap:anywhere}.adm-ai small{color:#8FA0B8;font-size:11.5px}.adm-sel{flex:0 0 150px!important;padding:8px 10px!important;font-size:13px!important}.adm-tag{font:600 11px "Chakra Petch",Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#22D3EE;border:1px solid rgba(34,211,238,.4);border-radius:999px;padding:5px 12px}'
+'@media(max-width:760px){.adm-kpis{grid-template-columns:repeat(2,1fr)}.adm-k b{font-size:25px}.adm-ti h2{font-size:16px}.ai-dr{grid-template-columns:1fr;gap:2px}.adm-seg button{padding:9px 10px;font-size:11px}.adm-mi{grid-template-columns:78px 1fr 30px}}'
+'@media(prefers-reduced-motion:reduce){#adm *,.adm-gear{animation:none!important;transition:none!important}}';
document.head.appendChild(s)}

var GEAR='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>';
function gearShow(adm){var b=$('adm-btn');if(!b){if(!adm)return;var hr=document.querySelector('.hd-r');if(!hr)return;css();b=document.createElement('button');b.id='adm-btn';b.className='adm-gear';b.type='button';b.title='Painel de administração';b.setAttribute('aria-label','Painel de administração');b.innerHTML=GEAR;var snd=$('snd');hr.insertBefore(b,snd||hr.firstChild);b.onclick=openP}
  b.hidden=!adm}

function build(){if($('adm'))return;css();var d=document.createElement('div');d.id='adm';d.hidden=true;d.setAttribute('role','dialog');d.setAttribute('aria-label','Núcleo de administração');
  d.innerHTML='<div class="adm-bg"><div class="adm-orb a"></div><div class="adm-orb b"></div><div class="adm-orb c"></div><div class="adm-grid"></div><div class="adm-scan"></div></div>'
  +'<div class="adm-hd"><div class="adm-ti">'+GEAR+'<div><h2>Núcleo ADM</h2><small>Registro de atividade · tempo real</small></div></div><span class="adm-live" id="adm-live"><i></i><span>AO VIVO</span></span><span class="adm-sp"></span><button class="adm-b" id="adm-csv" type="button">⬇ Exportar CSV</button><button class="adm-b x" id="adm-x" type="button" aria-label="Fechar">✕</button></div>'
  +'<div class="adm-body" id="adm-body"><div class="adm-wrap" id="adm-wrap"></div></div>';
  document.body.appendChild(d);$('adm-x').onclick=closeP;$('adm-csv').onclick=exportCsv;
  addEventListener('keydown',function(e){if(e.key==='Escape'&&P.open)closeP()})}

function openP(){build();var el=$('adm');el.hidden=false;P.open=true;P.anim=true;document.body.style.overflow='hidden';requestAnimationFrame(function(){el.classList.add('on')});try{log('sys','admin','Abriu o painel de administração',{})}catch(e){}
  subscribe();subscribePres();subscribeAc();render();clearInterval(P.tickT);P.tickT=setInterval(tick,15000)}
function closeP(){var el=$('adm');if(!el)return;el.classList.remove('on');P.open=false;document.body.style.overflow='';clearInterval(P.tickT);if(P.unsub){try{P.unsub()}catch(e){}P.unsub=null}if(PR.unsub){try{PR.unsub()}catch(e){}PR.unsub=null}if(AC.unsub){try{AC.unsub()}catch(e){}AC.unsub=null}PR.sig='';P.loaded=false;P.fresh={};setTimeout(function(){if(!P.open)el.hidden=true},350)}
function tick(){if(!P.open)return;document.querySelectorAll('[data-rel]').forEach(function(n){n.textContent=rel(+n.dataset.rel)});var lv=$('adm-live');if(lv)lv.classList.toggle('off',!navigator.onLine);presChanged()}

function subscribe(){if(!ready()){P.err={code:'sem-login'};return}
  if(P.unsub){try{P.unsub()}catch(e){}P.unsub=null}
  try{P.unsub=db.collection('logs').orderBy('ts','desc').limit(P.limit).onSnapshot(function(snap){
    var first=!P.loaded;P.loaded=true;P.err=null;
    if(!first){snap.docChanges().forEach(function(ch){if(ch.type==='added'){P.fresh[ch.doc.id]=1;(function(id){setTimeout(function(){delete P.fresh[id]},2600)})(ch.doc.id)}})}
    P.rows=snap.docs.map(function(x){var o=x.data();o.id=x.id;return o});rsoft()},
    function(err){P.err=err;P.loaded=true;rsoft()})}catch(e){P.err=e;render()}}

function periodMs(){var p=PERIODS.filter(function(x){return x[0]===P.period})[0];return p?p[2]:0}
function filtered(){var ms=periodMs(),cut=ms?Date.now()-ms:0,q=P.q.trim().toLowerCase();
  return P.rows.filter(function(r){if(cut&&r.ts<cut)return false;if(P.user&&r.u!==P.user)return false;if(!P.cats[r.c])return false;
    if(q){var hay=((r.m||'')+' '+(r.u||'')+' '+((CATS[r.c]||{}).n||'')+' '+(r.dev||'')+' '+JSON.stringify(r.d||{})).toLowerCase();if(hay.indexOf(q)<0)return false}return true})}
function periodRows(){var ms=periodMs(),cut=ms?Date.now()-ms:0;return P.rows.filter(function(r){return !cut||r.ts>=cut})}

function spark(rows){var N=24,now=Date.now(),b=new Array(N).fill(0),span=periodMs()||7*864e5,step=span/N,t0=now-span;
  rows.forEach(function(r){var i=Math.floor((r.ts-t0)/step);if(i>=0&&i<N)b[i]++});var mx=Math.max.apply(null,b.concat([1])),w=90,h=34;
  var pts=b.map(function(v,i){return (i*(w/(N-1))).toFixed(1)+','+(h-2-(v/mx)*(h-6)).toFixed(1)}).join(' ');
  return '<svg viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none"><polyline points="'+pts+'" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>'}
function countUp(el,to){var from=+el.dataset.v||0;el.dataset.v=to;if(!P.anim||from===to||matchMedia('(prefers-reduced-motion:reduce)').matches){el.textContent=to.toLocaleString('pt-BR');return}
  var t0=performance.now(),dur=700;(function f(t){var k=Math.min(1,(t-t0)/dur),e=1-Math.pow(1-k,3);el.textContent=Math.round(from+(to-from)*e).toLocaleString('pt-BR');if(k<1)requestAnimationFrame(f)})(t0)}

function setupCard(){return '<div class="adm-warn"><h3>⚠ Falta liberar o registro no Firestore</h3><div style="font-size:13.5px;color:#D5DFEE">O app já está registrando tudo, mas o banco de dados ainda não aceita gravar nem ler a coleção <b>logs</b>. É um passo único:</div><ol><li>Abra as <b>Regras</b> do Firestore (botão abaixo) na conta dona do projeto.</li><li>Dentro de <code>match /databases/{database}/documents { … }</code>, depois dos blocos que já existem, <b>cole</b> o trecho abaixo. Não apague nada do que já está lá.</li><li>Clique em <b>Publicar</b> e volte aqui. Esta tela se atualiza sozinha.</li></ol><pre id="adm-rule">'+esc(RULE_SNIPPET)+'</pre><div class="adm-row"><button class="adm-b" id="adm-copy" type="button">Copiar trecho</button><a class="adm-b" href="'+RULES_URL+'" target="_blank" rel="noopener" style="text-decoration:none">Abrir regras do Firestore ↗</a></div></div>'}

function rsoft(){var a=document.activeElement;if(P.tab==='access'&&a&&a.closest&&a.closest('#adm-wrap')&&/INPUT|SELECT|TEXTAREA/.test(a.tagName))return;render()}
function render(){var wrap=$('adm-wrap');if(!wrap)return;var body=$('adm-body'),st=body?body.scrollTop:0;
  var rows=filtered(),prow=periodRows(),html='';
  var users={};P.rows.forEach(function(r){users[r.u]=1});
  var seg=function(items,key,val){var idx=Math.max(0,items.map(function(x){return x[0]}).indexOf(val));return '<div class="adm-seg" style="--n:'+items.length+';--i:'+idx+'" data-seg="'+key+'">'+items.map(function(x){return '<button type="button" data-v="'+x[0]+'" aria-pressed="'+(x[0]===val)+'">'+esc(x[1])+'</button>'}).join('')+'</div>'};
  var denied=ST.denied||(P.err&&P.err.code==='permission-denied');
  if(denied)html+=setupCard();
  else if(P.err&&P.err.code!=='sem-login')html+='<div class="adm-warn"><h3>Não foi possível ler o registro</h3><div style="font-size:13.5px">'+esc(P.err.message||P.err.code||'erro')+'</div></div>';
  var nUsers=Object.keys(prow.reduce(function(a,r){a[r.u]=1;return a},{})).length,nData=prow.filter(function(r){return ['cameras','status','oc','sol'].indexOf(r.c)>=0}).length,lastTs=P.rows.length?P.rows[0].ts:0;
  var onl=onlineNow(),nOn=Object.keys(onl.reduce(function(a,x){a[x.u]=1;return a},{})).length;var kp=[['Eventos no período',prow.length,'#22D3EE'],['Online agora',nOn,'#34D399'],['Alterações de dados',nData,'#F5B84B']];
  html+='<div class="adm-kpis">'+kp.map(function(k,i){return '<div class="adm-k'+(P.anim?' in':'')+'" style="--c:'+k[2]+';--d:'+i+'"><b data-cu="'+k[1]+'" data-v="'+(P.anim?0:k[1])+'">'+k[1].toLocaleString('pt-BR')+'</b><span>'+k[0]+'</span>'+(i===0?spark(prow):'')+'</div>'}).join('')
    +'<div class="adm-k'+(P.anim?' in':'')+'" style="--c:#34D399;--d:3"><b data-rel="'+lastTs+'">'+(lastTs?rel(lastTs):'—')+'</b><span>Último evento</span></div></div>';
  html+=onlineHtml(onl);
  html+='<div class="adm-row">'+seg([['feed','Atividade'],['users','Pessoas'],['access','Acessos'],['stats','Visão geral'],['state','Estado']],'tab',P.tab)+'<span class="adm-sp"></span>'+seg(PERIODS.map(function(p){return [p[0],p[1]]}),'period',P.period)+'</div>';
  if(P.tab==='feed')html+=feedHtml(rows,prow,users);else if(P.tab==='users')html+=usersHtml(prow);else if(P.tab==='access')html+=accessHtml();else if(P.tab==='stats')html+=statsHtml(prow);else html+=stateHtml();
  wrap.innerHTML=html;
  wrap.querySelectorAll('[data-cu]').forEach(function(n){countUp(n,+n.dataset.cu)});
  bind(wrap);if(body)body.scrollTop=st;P.anim=false;
  if(P.tab==='state')loadStates();
  var lv=$('adm-live');if(lv)lv.classList.toggle('off',!navigator.onLine)}

function onlineHtml(onl){
  if(PR.denied)return '<div class="adm-warn"><h3>⚠ Falta liberar “quem está online”</h3><div style="font-size:13.5px;color:#D5DFEE">Cole este bloco nas regras do Firestore, logo antes do bloco <b>/logs</b> (não apague nada) e clique em <b>Publicar</b>:</div><pre id="adm-rule2">'+esc(PRES_SNIPPET)+'</pre><div class="adm-row"><button class="adm-b" id="adm-copy2" type="button">Copiar trecho</button><a class="adm-b" href="'+RULES_URL+'" target="_blank" rel="noopener" style="text-decoration:none">Abrir regras do Firestore ↗</a></div></div>';
  var by={};onl.forEach(function(r){(by[r.u]=by[r.u]||[]).push(r)});var us=Object.keys(by);
  var h='<div class="adm-card adm-on'+(P.anim?' in':'')+'"><h3><i class="adm-dot"></i>Online agora · '+us.length+(us.length===1?' pessoa':' pessoas')+'</h3>';
  if(!us.length)return h+'<div style="color:#6F819B;font-size:13px">Ninguém com o app aberto neste momento.</div></div>';
  h+='<div class="adm-onl">'+us.map(function(u){var ss=by[u];return '<div class="adm-ou">'+avatar(u,true)+'<div style="min-width:0"><b>'+esc(u)+(u===myEmail()?' <em>(você)</em>':'')+'</b>'+ss.map(function(x){return '<small>'+esc(x.dev||'')+' · tela '+esc(VIEWS[x.p]||x.p||'—')+' · <span data-rel="'+x.at+'">'+rel(x.at)+'</span></small>'}).join('')+'</div></div>'}).join('')+'</div></div>';return h}
function feedHtml(rows,prow,users){var h='';
  var cnt={};prow.forEach(function(r){cnt[r.c]=(cnt[r.c]||0)+1});
  h+='<div class="adm-bar"><div class="adm-row"><input class="adm-in" id="adm-q" type="search" placeholder="Buscar: pessoa, ponto, ocorrência, ação…" value="'+esc(P.q)+'" autocomplete="off"><select class="adm-in" id="adm-u"><option value="">Todas as pessoas</option>'+Object.keys(users).sort().map(function(u){return '<option value="'+esc(u)+'"'+(u===P.user?' selected':'')+'>'+esc(u)+'</option>'}).join('')+'</select></div>'
   +'<div class="adm-chips">'+CAT_ORDER.map(function(k){var c=CATS[k];return '<button type="button" class="adm-chip" data-cat="'+k+'" aria-pressed="'+!!P.cats[k]+'" style="--c:'+c.c+'">'+c.i+' '+c.n+' <em>'+(cnt[k]||0)+'</em></button>'}).join('')+'</div></div>';
  if(!rows.length){h+='<div class="adm-empty"><big>'+(P.loaded?'🛰️':'⏳')+'</big>'+(P.loaded?(P.rows.length?'Nenhum evento com esses filtros.':'Nenhum evento registrado ainda. As próximas ações das pessoas aparecem aqui em tempo real.'):'Carregando o registro…')+'</div>';return h}
  h+='<div class="adm-feed">';var lastD='',n=0;
  rows.slice(0,P.shown).forEach(function(r,i){var dk=dayKey(r.ts);if(dk!==lastD){h+='<div class="adm-day">'+esc(dayLabel(dk))+'</div>';lastD=dk}
    var c=CATS[r.c]||CATS.sys,open=P.exp[r.id],isNew=P.fresh[r.id];
    h+='<div class="ai'+(isNew?' new':(P.anim&&i<14?' in':''))+(open?' open':'')+'" data-id="'+esc(r.id)+'" style="--c:'+c.c+';--d:'+i+'"><div class="ai-ic">'+c.i+'</div><div class="ai-main"><div class="ai-top"><span class="ai-who">'+avatar(r.u)+esc(who(r.u))+'</span><span class="ai-cat">'+c.n+'</span><time title="'+esc(fdt(r.ts))+'">'+ftime(r.ts)+'</time></div><div class="ai-msg">'+esc(r.m)+'</div><div class="ai-meta">'+esc([r.dev,r.p?'tela '+(VIEWS[r.p]||r.p):'',r.v].filter(Boolean).join(' · '))+'</div><div class="ai-det"><div>'+detHtml(r)+'</div></div></div></div>'});
  h+='</div>';if(rows.length>P.shown)h+='<button class="adm-b adm-more" id="adm-more" type="button">Mostrar mais ('+(rows.length-P.shown)+')</button>';
  else if(P.rows.length>=P.limit&&P.limit<5000)h+='<button class="adm-b adm-more" id="adm-more2" type="button">Carregar registros mais antigos</button>';
  return h}
function detHtml(r){var d=r.d||{},ks=Object.keys(d),rowsH=[];
  rowsH.push('<div class="ai-dr"><b>Data e hora</b><code>'+esc(fdt(r.ts))+'</code></div>');rowsH.push('<div class="ai-dr"><b>Pessoa</b><code>'+esc(r.u)+'</code></div>');
  if(r.dev)rowsH.push('<div class="ai-dr"><b>Dispositivo</b><code>'+esc(r.dev)+'</code></div>');
  ks.forEach(function(k){var v=d[k];if(v&&typeof v==='object'&&('antes' in v||'depois' in v))rowsH.push('<div class="ai-dr"><b>'+esc(k)+'</b><code><span class="d-old">'+esc(v.antes)+'</span> → <span class="d-new">'+esc(v.depois)+'</span></code></div>');
    else rowsH.push('<div class="ai-dr"><b>'+esc(k)+'</b><code>'+esc(typeof v==='object'?JSON.stringify(v):v)+'</code></div>')});
  return '<div class="ai-dt">'+rowsH.join('')+'</div>'}

function usersHtml(prow){var g={};prow.forEach(function(r){var o=g[r.u]||(g[r.u]={u:r.u,n:0,first:r.ts,last:r.ts,devs:{},cats:{}});o.n++;if(r.ts<o.first)o.first=r.ts;if(r.ts>o.last)o.last=r.ts;if(r.dev)o.devs[r.dev]=1;o.cats[r.c]=(o.cats[r.c]||0)+1});
  var list=Object.keys(g).map(function(k){return g[k]}).sort(function(a,b){return b.last-a.last});
  if(!list.length)return '<div class="adm-empty"><big>👤</big>Nenhuma atividade no período.</div>';
  return '<div class="adm-grid2">'+list.map(function(o,i){var mx=Math.max.apply(null,Object.keys(o.cats).map(function(k){return o.cats[k]}));
    var bars=CAT_ORDER.filter(function(k){return o.cats[k]}).sort(function(a,b){return o.cats[b]-o.cats[a]}).slice(0,5).map(function(k){return '<div class="adm-mi"><span style="text-align:left">'+CATS[k].n+'</span><i><s style="--w:'+Math.round(o.cats[k]/mx*100)+'%;--c:'+CATS[k].c+'"></s></i><span>'+o.cats[k]+'</span></div>'}).join('');
    var on=Date.now()-o.last<5*60e3;
    return '<div class="adm-card adm-us'+(P.anim?' in':'')+'" data-user="'+esc(o.u)+'" style="--d:'+i+'"><div class="h">'+avatar(o.u,true)+'<div><b>'+esc(who(o.u))+'</b><small>'+esc(o.u)+'</small></div><span style="margin-left:auto;font-size:11px;color:'+(on?'#34D399':'#6F819B')+'">'+(on?'● ativo agora':'visto '+rel(o.last))+'</span></div>'
     +'<div style="display:flex;gap:18px;flex-wrap:wrap;font-size:12.5px;color:#B8C6DB"><span><b style="color:#22D3EE;font:700 20px \'Chakra Petch\',Inter,sans-serif">'+o.n+'</b> eventos</span><span>1º registro<br><b>'+esc(fdt(o.first).slice(0,10))+'</b></span><span>Último<br><b>'+esc(fdt(o.last))+'</b></span></div>'
     +'<div class="adm-mini">'+bars+'</div><div style="font-size:11.5px;color:#6F819B;overflow-wrap:anywhere">'+esc(Object.keys(o.devs).join('  ·  '))+'</div></div>'}).join('')+'</div>'}

function statsHtml(prow){if(!prow.length)return '<div class="adm-empty"><big>📊</big>Sem dados no período.</div>';
  var hours=new Array(24).fill(0),days={},cat={},usr={},heat=[];for(var i=0;i<7;i++)heat.push(new Array(24).fill(0));
  prow.forEach(function(r){var l=loc(r.ts),h=l.getUTCHours();hours[h]++;heat[l.getUTCDay()][h]++;var dk=dayKey(r.ts);days[dk]=(days[dk]||0)+1;cat[r.c]=(cat[r.c]||0)+1;usr[r.u]=(usr[r.u]||0)+1});
  var mxH=Math.max.apply(null,hours),peak=hours.indexOf(mxH);
  var W=520,H=150,bw=W/24;var barsH=hours.map(function(v,i){var hh=Math.max(2,v/mxH*(H-24));return '<rect class="adm-bar" style="--d:'+i+'" x="'+(i*bw+3).toFixed(1)+'" y="'+(H-14-hh).toFixed(1)+'" width="'+(bw-6).toFixed(1)+'" height="'+hh.toFixed(1)+'" rx="3" fill="url(#gH)"><title>'+i+'h · '+v+' eventos</title></rect>'+(i%3===0?'<text x="'+(i*bw+bw/2).toFixed(1)+'" y="'+(H-2)+'" text-anchor="middle">'+i+'h</text>':'')}).join('');
  var dk=[];for(var d=13;d>=0;d--)dk.push(dayKey(Date.now()-d*864e5));var dv=dk.map(function(k){return days[k]||0}),mxD=Math.max.apply(null,dv.concat([1])),bw2=W/14;
  var barsD=dv.map(function(v,i){var hh=Math.max(2,v/mxD*(H-30));return '<rect class="adm-bar" style="--d:'+i+'" x="'+(i*bw2+5).toFixed(1)+'" y="'+(H-14-hh).toFixed(1)+'" width="'+(bw2-10).toFixed(1)+'" height="'+hh.toFixed(1)+'" rx="4" fill="url(#gD)"><title>'+dk[i].split('-').reverse().join('/')+' · '+v+' eventos</title></rect><text x="'+(i*bw2+bw2/2).toFixed(1)+'" y="'+(H-2)+'" text-anchor="middle">'+dk[i].slice(8)+'</text>'+(v?'<text x="'+(i*bw2+bw2/2).toFixed(1)+'" y="'+(H-18-hh).toFixed(1)+'" text-anchor="middle" style="fill:#B8C6DB">'+v+'</text>':'')}).join('');
  var tot=prow.length,R=54,C=2*Math.PI*R,off=0,ring=CAT_ORDER.filter(function(k){return cat[k]}).map(function(k,i){var len=cat[k]/tot*C,s='<circle cx="70" cy="70" r="'+R+'" stroke="'+CATS[k].c+'" stroke-dasharray="'+Math.max(0,len-2).toFixed(2)+' '+(C-len+2).toFixed(2)+'" stroke-dashoffset="'+(-off).toFixed(2)+'" style="animation-delay:'+(i*90)+'ms"><title>'+CATS[k].n+' · '+cat[k]+'</title></circle>';off+=len;return s}).join('');
  var legend=CAT_ORDER.filter(function(k){return cat[k]}).sort(function(a,b){return cat[b]-cat[a]}).map(function(k){return '<div class="adm-mi" style="grid-template-columns:92px 1fr 40px"><span style="text-align:left;color:'+CATS[k].c+'">'+CATS[k].i+' '+CATS[k].n+'</span><i><s style="--w:'+Math.round(cat[k]/tot*100)+'%;--c:'+CATS[k].c+'"></s></i><span>'+Math.round(cat[k]/tot*100)+'%</span></div>'}).join('');
  var ul=Object.keys(usr).sort(function(a,b){return usr[b]-usr[a]}).slice(0,6),mxU=usr[ul[0]];
  var topU=ul.map(function(u){return '<div class="adm-mi" style="grid-template-columns:110px 1fr 34px"><span style="text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(who(u))+'</span><i><s style="--w:'+Math.round(usr[u]/mxU*100)+'%;--c:#A78BFA"></s></i><span>'+usr[u]+'</span></div>'}).join('');
  var mxHeat=Math.max.apply(null,heat.map(function(r){return Math.max.apply(null,r)}).concat([1])),DN=['dom','seg','ter','qua','qui','sex','sáb'];
  var heatH='<div class="adm-heat"><span></span>'+Array.apply(null,Array(24)).map(function(_,i){return '<span style="justify-content:center">'+(i%3===0?i:'')+'</span>'}).join('')+heat.map(function(r,di){return '<span>'+DN[di]+'</span>'+r.map(function(v,i){return '<i style="--a:'+(v?(.12+v/mxHeat*.85).toFixed(2):.04)+';--d:'+(di*24+i)+'" title="'+DN[di]+' '+i+'h · '+v+' eventos"></i>'}).join('')}).join('')+'</div>';
  var bestD=Object.keys(days).sort(function(a,b){return days[b]-days[a]})[0];
  var defs='<defs><linearGradient id="gH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22D3EE"/><stop offset="1" stop-color="#A78BFA" stop-opacity=".55"/></linearGradient><linearGradient id="gD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34D399"/><stop offset="1" stop-color="#22D3EE" stop-opacity=".5"/></linearGradient></defs>';
  var cc=function(c){return 'adm-card'+(P.anim?' in':'')};
  return '<div class="adm-grid2"><div class="'+cc()+'" style="--d:0"><h3>Atividade por hora do dia</h3><svg class="adm-chart" viewBox="0 0 '+W+' '+H+'">'+defs+barsH+'</svg><div class="adm-ins" style="margin-top:8px">Horário de pico: <b>'+peak+'h</b> com <b>'+mxH+'</b> eventos.</div></div>'
   +'<div class="'+cc()+'" style="--d:1"><h3>Últimos 14 dias</h3><svg class="adm-chart" viewBox="0 0 '+W+' '+H+'">'+defs+barsD+'</svg><div class="adm-ins" style="margin-top:8px">Dia mais movimentado: <b>'+esc(bestD?bestD.split('-').reverse().join('/'):'—')+'</b> com <b>'+(bestD?days[bestD]:0)+'</b> eventos.</div></div>'
   +'<div class="'+cc()+'" style="--d:2"><h3>O que foi feito</h3><div style="display:grid;grid-template-columns:140px 1fr;gap:16px;align-items:center"><svg class="adm-donut" viewBox="0 0 140 140">'+ring+'<text x="70" y="68" text-anchor="middle" style="fill:#E6EDF7;font:700 24px \'Chakra Petch\',Inter,sans-serif">'+tot+'</text><text x="70" y="86" text-anchor="middle" style="fill:#6F819B;font:9px Inter,sans-serif;letter-spacing:.16em">EVENTOS</text></svg><div class="adm-mini">'+legend+'</div></div></div>'
   +'<div class="'+cc()+'" style="--d:3"><h3>Quem mais usou</h3><div class="adm-mini">'+topU+'</div></div>'
   +'<div class="'+cc()+'" style="--d:4;grid-column:1/-1"><h3>Mapa de calor · dia da semana × hora</h3>'+heatH+'</div></div>'}

function stateHtml(){var on=0,off=0;try{cams.forEach(function(c){c.on?on++:off++})}catch(e){}
  var mon='—',monc='#6F819B';try{if(MONT){var m=Math.round((Date.now()-MONT)/60000);mon=m<1?'agora':m+' min atrás';monc=m<=5?'#34D399':(m<=15?'#F5B84B':'#FB7185')}}catch(e){}
  var items=[['Pontos online',on,'#34D399'],['Pontos offline',off,off?'#FB7185':'#6F819B'],['Robô de monitoramento',mon,monc],['Conexão',navigator.onLine?'online':'offline',navigator.onLine?'#34D399':'#FB7185'],['Gravação do registro',ST.denied?'bloqueada':'ok',ST.denied?'#FB7185':'#34D399'],['Versão do app',VER||'—','#A78BFA']];
  var h='<div class="adm-kpis" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">'+items.map(function(k,i){return '<div class="adm-k'+(P.anim?' in':'')+'" style="--c:'+k[2]+';--d:'+i+'"><b style="font-size:22px">'+esc(k[1])+'</b><span>'+k[0]+'</span></div>'}).join('')+'</div>';
  h+='<div class="adm-card'+(P.anim?' in':'')+'"><h3>Últimas mudanças de estado das câmeras (inclui o robô)</h3><div id="adm-states">'+(P.states?statesRows():'<div style="color:#6F819B;font-size:13px">Carregando…</div>')+'</div><div class="adm-row" style="margin-top:12px"><button class="adm-b" id="adm-rs" type="button">↻ Atualizar</button></div></div>';return h}
function statesRows(){if(!P.states.length)return '<div style="color:#6F819B;font-size:13px">Nenhuma mudança registrada.</div>';
  return P.states.map(function(s){var on=s.on!==false;return '<div class="adm-st" style="--c:'+(on?'#34D399':'#FB7185')+'"><i></i><div><b>'+esc(pt(s.id))+' · '+esc(cname(s.id)||'ponto')+'</b> <span style="color:'+(on?'#34D399':'#FB7185')+'">'+(on?'ONLINE':'OFFLINE')+'</span><small>por '+esc(s.by||'não informado')+'</small></div><time title="'+esc(fdt(s.at))+'">'+(s.at?rel(s.at):'—')+'</time></div>'}).join('')}
function loadStates(force){if(!ready())return;if(!force&&P.states&&Date.now()-P.statesAt<30000)return;P.statesAt=Date.now();
  try{db.collection('cameras').orderBy('at','desc').limit(25).get().then(function(sn){P.states=sn.docs.map(function(d){var x=d.data();return {id:+d.id,on:x.on,by:x.by,at:x.at&&x.at.toDate?x.at.toDate().getTime():0}});var box=$('adm-states');if(box&&P.tab==='state')box.innerHTML=statesRows()}).catch(function(){P.states=[];var box=$('adm-states');if(box)box.innerHTML=statesRows()})}catch(e){}}

/* ================= acessos (criar contas e dar permissão) ================= */
var AC={rows:[],unsub:null,denied:false,form:{email:'',pass:'',nome:'',nivel:'editar',show:false,rel:false},busy:false,msg:null,last:null,confirm:''};
function subscribeAc(){if(AC.unsub){try{AC.unsub()}catch(e){}AC.unsub=null}if(!ready())return;
  try{AC.unsub=db.collection('acessos').onSnapshot(function(sn){AC.denied=false;AC.rows=sn.docs.map(function(d){var x=d.data();x.id=d.id;return x});rsoft()},function(err){if(err&&err.code==='permission-denied')AC.denied=true;AC.rows=[];rsoft()})}catch(e){}}
function genPass(){var a='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789',o='';try{var u=new Uint32Array(10);crypto.getRandomValues(u);for(var i=0;i<10;i++)o+=a[u[i]%a.length]}catch(e){for(var j=0;j<10;j++)o+=a[Math.floor(Math.random()*a.length)]}return o}
function nivelLabel(n){var x=NIVEIS.filter(function(v){return v[0]===n})[0];return x?x[1]:n}
function accessRows(){var m={};
  ADMINS.forEach(function(e){m[e]={email:e,nivel:'total',fixo:true}});
  AC.rows.forEach(function(x){var e=(x.email||x.id||'').toLowerCase();if(!e)return;m[e]=m[e]&&m[e].fixo?m[e]:{email:e,nivel:x.nivel||'ver',nome:x.nome||'',por:x.por||'',ts:x.ts||0,rel:x.rel===true,doc:true}});
  P.rows.concat(PR.rows).forEach(function(r){var e=(r.u||'').toLowerCase();if(e&&!m[e])m[e]={email:e,nivel:'ver',semDoc:true}});
  var on={};onlineNow().forEach(function(r){on[r.u]=1});
  return Object.keys(m).map(function(k){m[k].on=!!on[k];return m[k]}).sort(function(a,b){return (b.on-a.on)||((b.fixo?1:0)-(a.fixo?1:0))||a.email.localeCompare(b.email)})}
function accessHtml(){var F=AC.form,h='';
  if(AC.denied)h+='<div class="adm-warn"><h3>⚠ Falta liberar “Acessos” nas regras</h3><div style="font-size:13.5px;color:#D5DFEE">Uma vez só: abra as regras do Firestore, selecione <b>tudo</b> (Ctrl+A), apague, cole o texto abaixo e clique em <b>Publicar</b>. Ele já inclui tudo o que existia (câmeras, config, logs e presença).</div><pre id="adm-rule3">'+esc(RULES_FULL)+'</pre><div class="adm-row"><button class="adm-b" id="adm-copy3" type="button">Copiar regras completas</button><a class="adm-b" href="'+RULES_URL+'" target="_blank" rel="noopener" style="text-decoration:none">Abrir regras do Firestore ↗</a></div></div>';
  h+='<div class="adm-card'+(P.anim?' in':'')+'" id="adm-form"><h3>Novo acesso</h3><div class="adm-fg"><label>E-mail<input class="adm-in" id="af-email" type="email" autocomplete="off" placeholder="pessoa@exemplo.com" value="'+esc(F.email)+'"></label><label>Nome (opcional)<input class="adm-in" id="af-nome" type="text" autocomplete="off" placeholder="Ex.: Fulano · Secretaria" value="'+esc(F.nome)+'"></label><label>Senha<span class="adm-pw"><input class="adm-in" id="af-pass" type="'+(F.show?'text':'password')+'" autocomplete="new-password" placeholder="mín. 6 caracteres" value="'+esc(F.pass)+'"><button type="button" class="adm-b" id="af-gen">Gerar</button><button type="button" class="adm-b" id="af-eye">'+(F.show?'Ocultar':'Ver')+'</button></span></label></div>'
   +'<div class="adm-niv">'+NIVEIS.map(function(n){return '<button type="button" class="adm-nv" data-nv="'+n[0]+'" aria-pressed="'+(F.nivel===n[0])+'"><b>'+n[1]+'</b><small>'+n[2]+'</small></button>'}).join('')+'</div>'
   +(F.nivel==='ver'?'<label class="adm-chk"><input type="checkbox" id="af-rel"'+(F.rel?' checked':'')+'> Pode ver relatórios e documentos (PDF/Word e fotos das ocorrências)</label>':'')
   +'<div class="adm-row"><button class="adm-b pri" id="af-go" type="button"'+(AC.busy?' disabled':'')+'>'+(AC.busy?'Criando…':'Criar conta e liberar')+'</button><span class="adm-hint">Deixe a senha em branco para só liberar o acesso de uma conta que já existe.</span></div>';
  if(AC.msg)h+='<div class="adm-msg '+AC.msg.k+'">'+esc(AC.msg.t)+'</div>';
  if(AC.last)h+='<div class="adm-ok"><b>✔ Pronto. Passe estes dados:</b><pre id="adm-cred">'+esc(AC.last.txt)+'</pre><button class="adm-b" id="af-cp" type="button">Copiar dados de acesso</button></div>';
  h+='</div>';
  var rows=accessRows();
  h+='<div class="adm-card'+(P.anim?' in':'')+'"><h3>Quem tem acesso · '+rows.length+'</h3><div class="adm-acl">'+rows.map(function(x){var cf=AC.confirm===x.email;
    return '<div class="adm-ar">'+avatar(x.email,true)+'<div class="adm-ai"><b>'+esc(x.email)+(x.on?' <i class="adm-dot" style="margin:0 0 0 6px"></i>':'')+'</b><small>'+(x.nome?esc(x.nome)+' · ':'')+(x.fixo?'dono (fixo)':(x.semDoc?'só visualiza (sem cadastro de nível)':(x.por?'liberado por '+esc(x.por.split('@')[0]):'')))+'</small></div>'
     +(x.fixo?'<span class="adm-tag">Total</span>':'<select class="adm-in adm-sel" data-lv="'+esc(x.email)+'">'+NIVEIS.map(function(n){return '<option value="'+n[0]+'"'+(n[0]===x.nivel?' selected':'')+'>'+n[1]+'</option>'}).join('')+'</select>'+(x.nivel==='ver'?'<label class="adm-chk adm-rl" title="Relatórios e documentos"><input type="checkbox" data-rel="'+esc(x.email)+'"'+(x.rel?' checked':'')+'> Relatórios</label>':'')+'<button class="adm-b" type="button" data-rs="'+esc(x.email)+'" title="Enviar e-mail de redefinição de senha">Senha</button>'+(x.doc?'<button class="adm-b'+(cf?' dng':'')+'" type="button" data-rm="'+esc(x.email)+'">'+(cf?'Confirmar?':'Remover')+'</button>':''))+'</div>'}).join('')+'</div><div class="adm-hint" style="margin-top:10px">“Remover” volta a pessoa para só visualizar. Para apagar a conta de vez, use o console do Firebase (Authentication).</div></div>';
  return h}
function amsg(k,t){AC.msg={k:k,t:t};render()}
function setNivel(email,nivel,extra){return db.collection('acessos').doc(email).set(Object.assign({email:email,nivel:nivel,por:myEmail(),ts:Date.now()},extra||{}),{merge:true})}
function accessErr(e){if(e&&e.code==='permission-denied'){AC.denied=true;return 'Sem permissão: cole as regras completas (cartão amarelo acima).'}return 'Não foi possível: '+((e&&e.message)||e)}
function criar(){var F=AC.form,em=F.email.trim().toLowerCase();AC.msg=null;AC.last=null;
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){amsg('err','Digite um e-mail válido.');return}
  if(F.pass&&F.pass.length<6){amsg('err','A senha precisa de pelo menos 6 caracteres.');return}
  var nome=F.nome.trim(),nv=F.nivel,url=location.origin+location.pathname;AC.busy=true;render();
  var fin=function(created,note){return setNivel(em,nv,{nome:nome,rel:nv==='ver'?!!F.rel:false}).then(function(){log('acesso',created?'criar':'liberar',(created?'Criou a conta ':'Liberou o acesso de ')+em+' como '+nivelLabel(nv),{email:em,nivel:nivelLabel(nv),nome:nome,contaNova:created});
    AC.last={txt:'App: '+url+'\nE-mail: '+em+(created?'\nSenha: '+F.pass:'')+'\nAcesso: '+nivelLabel(nv)};AC.msg=note?{k:'info',t:note}:null;AC.form.email='';AC.form.pass='';AC.form.nome='';AC.form.rel=false;AC.busy=false;render()},function(e){AC.busy=false;amsg('err',accessErr(e))})};
  if(!F.pass){fin(false,'Sem senha: liberei só o nível de uma conta que já existe.');return}
  var app=null;try{app=firebase.initializeApp(auth.app.options,'sec'+Date.now())}catch(e){AC.busy=false;amsg('err','Não foi possível iniciar a criação da conta.');return}
  app.auth().createUserWithEmailAndPassword(em,F.pass).then(function(){return app.auth().signOut()}).then(function(){return fin(true)},function(e){
    if(e&&e.code==='auth/email-already-in-use')return fin(false,'Essa conta já existia: a senha não foi alterada, só o nível de acesso. Se ela esqueceu a senha, use o botão “Senha” na lista.');
    AC.busy=false;amsg('err',e&&e.code==='auth/weak-password'?'Senha fraca: use pelo menos 6 caracteres.':e&&e.code==='auth/operation-not-allowed'?'Criação por e-mail e senha está desativada no Firebase.':'Não foi possível criar a conta ('+((e&&e.code)||e)+').')}).then(function(){try{app.delete()}catch(e){}})}

function bind(wrap){
  wrap.querySelectorAll('[data-seg]').forEach(function(sg){sg.querySelectorAll('button').forEach(function(b){b.onclick=function(){var k=sg.dataset.seg;if(k==='tab'){P.tab=b.dataset.v;P.anim=true;if(P.tab==='state')P.statesAt=0}else{P.period=b.dataset.v;P.anim=false;if(periodMs()>864e5*1&&P.rows.length>=P.limit&&P.limit<5000){P.limit=Math.min(5000,P.limit*2);subscribe()}}
    var i=Array.prototype.indexOf.call(sg.children,b);sg.style.setProperty('--i',i);setTimeout(render,k==='tab'?180:0)}})});
  var q=$('adm-q');if(q){q.oninput=function(){P.q=q.value;P.shown=120;clearTimeout(P.qT);P.qT=setTimeout(function(){render();var n=$('adm-q');if(n){n.focus();try{n.setSelectionRange(n.value.length,n.value.length)}catch(e){}}},220)}}
  var u=$('adm-u');if(u)u.onchange=function(){P.user=u.value;P.shown=120;render()};
  wrap.querySelectorAll('[data-cat]').forEach(function(b){b.onclick=function(){P.cats[b.dataset.cat]=!P.cats[b.dataset.cat];P.shown=120;render()}});
  wrap.querySelectorAll('.ai').forEach(function(a){a.onclick=function(){var id=a.dataset.id;P.exp[id]=!P.exp[id];a.classList.toggle('open',!!P.exp[id])}});
  var m=$('adm-more');if(m)m.onclick=function(){P.shown+=150;render()};
  var m2=$('adm-more2');if(m2)m2.onclick=function(){P.limit=Math.min(5000,P.limit*2);P.shown+=300;subscribe()};
  wrap.querySelectorAll('[data-user]').forEach(function(c){c.onclick=function(){P.user=c.dataset.user;P.tab='feed';P.anim=true;render()}});
  var cp=$('adm-copy');if(cp)cp.onclick=function(){var t=RULE_SNIPPET,ok=function(){cp.textContent='✔ Copiado!'},bad=function(){var r=document.createRange();r.selectNodeContents($('adm-rule'));var s=getSelection();s.removeAllRanges();s.addRange(r);cp.textContent='Selecionado: use Ctrl+C'};
    try{navigator.clipboard.writeText(t).then(ok,bad)}catch(e){bad()}};
  var fe=$('af-email');if(fe){fe.oninput=function(){AC.form.email=fe.value};$('af-nome').oninput=function(){AC.form.nome=this.value};$('af-pass').oninput=function(){AC.form.pass=this.value};
    $('af-gen').onclick=function(){AC.form.pass=genPass();AC.form.show=true;render()};$('af-eye').onclick=function(){AC.form.show=!AC.form.show;render()};
    wrap.querySelectorAll('[data-nv]').forEach(function(b){b.onclick=function(){AC.form.nivel=b.dataset.nv;render()}});$('af-go').onclick=criar;
    var cc=$('af-cp');if(cc)cc.onclick=function(){var t=AC.last.txt;try{navigator.clipboard.writeText(t).then(function(){cc.textContent='✔ Copiado!'},function(){var r=document.createRange();r.selectNodeContents($('adm-cred'));var s=getSelection();s.removeAllRanges();s.addRange(r);cc.textContent='Selecionado: Ctrl+C'})}catch(e){}}}
  var frl=$('af-rel');if(frl)frl.onchange=function(){AC.form.rel=frl.checked};
  wrap.querySelectorAll('[data-rel]').forEach(function(cb){cb.onchange=function(){var em=cb.dataset.rel,on=cb.checked;setNivel(em,'ver',{rel:on}).then(function(){log('acesso','relatorio',(on?'Liberou':'Bloqueou')+' relatórios e documentos para '+em,{email:em,relatorios:on?'liberado':'bloqueado'});AC.msg={k:'info',t:'Relatórios '+(on?'liberados':'bloqueados')+' para '+em+'.'};render()},function(e){cb.checked=!on;amsg('err',accessErr(e))})}});
  wrap.querySelectorAll('[data-lv]').forEach(function(sl){sl.onchange=function(){var em=sl.dataset.lv,nv=sl.value;setNivel(em,nv).then(function(){log('acesso','nivel','Mudou o acesso de '+em+' para '+nivelLabel(nv),{email:em,nivel:nivelLabel(nv)});AC.msg={k:'info',t:'Acesso de '+em+': '+nivelLabel(nv)+'.'};render()},function(e){amsg('err',accessErr(e))})}});
  wrap.querySelectorAll('[data-rs]').forEach(function(b){b.onclick=function(){var em=b.dataset.rs;try{auth.sendPasswordResetEmail(em).then(function(){log('acesso','senha','Enviou e-mail de redefinição de senha para '+em,{email:em});amsg('info','E-mail de redefinição enviado para '+em+'.')},function(e){amsg('err','Não foi possível enviar ('+((e&&e.code)||e)+').')})}catch(e){}}});
  wrap.querySelectorAll('[data-rm]').forEach(function(b){b.onclick=function(){var em=b.dataset.rm;if(AC.confirm!==em){AC.confirm=em;render();setTimeout(function(){if(AC.confirm===em){AC.confirm='';if(P.open)rsoft()}},4000);return}AC.confirm='';db.collection('acessos').doc(em).delete().then(function(){log('acesso','remover','Removeu o nível de acesso de '+em+' (volta a só visualizar)',{email:em});AC.msg={k:'info',t:em+' voltou a só visualizar.'};render()},function(e){amsg('err',accessErr(e))})}});
  var cp3=$('adm-copy3');if(cp3)cp3.onclick=function(){var ok=function(){cp3.textContent='✔ Copiado!'},bad=function(){var r=document.createRange();r.selectNodeContents($('adm-rule3'));var s=getSelection();s.removeAllRanges();s.addRange(r);cp3.textContent='Selecionado: use Ctrl+C'};try{navigator.clipboard.writeText(RULES_FULL).then(ok,bad)}catch(e){bad()}};
  var cp2=$('adm-copy2');if(cp2)cp2.onclick=function(){var ok=function(){cp2.textContent='✔ Copiado!'},bad=function(){var r=document.createRange();r.selectNodeContents($('adm-rule2'));var s=getSelection();s.removeAllRanges();s.addRange(r);cp2.textContent='Selecionado: use Ctrl+C'};try{navigator.clipboard.writeText(PRES_SNIPPET).then(ok,bad)}catch(e){bad()}};
  var rs=$('adm-rs');if(rs)rs.onclick=function(){P.states=null;var b=$('adm-states');if(b)b.innerHTML='<div style="color:#6F819B;font-size:13px">Carregando…</div>';loadStates(true)}}

function exportCsv(){var rows=filtered();if(!rows.length){try{toast('Nada para exportar com os filtros atuais.')}catch(e){}return}
  var q=function(v){return '"'+String(v==null?'':v).replace(/"/g,'""').replace(/\r?\n/g,' ')+'"'};
  var out=[['Data e hora','Pessoa','Categoria','Ação','Descrição','Detalhes','Dispositivo','Tela','Versão'].map(q).join(';')];
  rows.forEach(function(r){out.push([fdt(r.ts),r.u,(CATS[r.c]||{}).n||r.c,r.a,r.m,JSON.stringify(r.d||{}),r.dev,VIEWS[r.p]||r.p,r.v].map(q).join(';'))});
  var blob=new Blob(['﻿'+out.join('\r\n')],{type:'text/csv;charset=utf-8'}),a=document.createElement('a'),d=new Date(),z=function(n){return String(n).padStart(2,'0')};
  a.href=URL.createObjectURL(blob);a.download='registro-atividade-'+d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+'-'+z(d.getHours())+z(d.getMinutes())+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},4000);
  log('sys','admin','Exportou o registro de atividade em CSV ('+rows.length+' linhas)',{linhas:rows.length})}

/* ================= início ================= */
A.open=openP;A.close=closeP;A._state=P;
try{installHooks();installSession();camDiffPrime()}catch(e){try{console.warn('[adm]',e)}catch(x){}}
})();

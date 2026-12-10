/* Gerador de relatório em PDF (sem bibliotecas externas). Fontes padrão do PDF: Helvetica. */
(function(){
const W=595.28,H=841.89,MX=72,TOP=138,BOT=72;
const HW={' ':278,'!':278,'"':355,'#':556,'$':556,'%':889,'&':667,"'":191,'(':333,')':333,'*':389,'+':584,',':278,'-':333,'.':278,'/':278,':':278,';':278,'<':584,'=':584,'>':584,'?':556,'@':1015,'A':667,'B':667,'C':722,'D':722,'E':667,'F':611,'G':778,'H':722,'I':278,'J':500,'K':667,'L':556,'M':833,'N':722,'O':778,'P':667,'Q':778,'R':722,'S':667,'T':611,'U':722,'V':667,'W':944,'X':667,'Y':667,'Z':611,'[':278,'\\':278,']':278,'^':469,'_':556,'`':333,'a':556,'b':556,'c':500,'d':556,'e':556,'f':278,'g':556,'h':556,'i':222,'j':222,'k':500,'l':222,'m':833,'n':556,'o':556,'p':556,'q':556,'r':333,'s':500,'t':278,'u':556,'v':500,'w':722,'x':500,'y':500,'z':500,'{':334,'|':260,'}':334,'~':584};
const BW={' ':278,'A':722,'B':722,'C':722,'D':722,'E':667,'F':611,'G':778,'H':722,'I':278,'J':556,'K':722,'L':611,'M':833,'N':722,'O':778,'P':667,'Q':778,'R':722,'S':667,'T':611,'U':722,'V':667,'W':944,'X':667,'Y':667,'Z':611,'a':556,'b':611,'c':556,'d':611,'e':556,'f':333,'g':611,'h':611,'i':278,'j':278,'k':556,'l':278,'m':889,'n':611,'o':611,'p':611,'q':611,'r':389,'s':556,'t':333,'u':611,'v':556,'w':778,'x':556,'y':556,'z':500,'-':333,'.':278,',':278,':':278,'/':278,'(':333,')':333};
const CP={'–':'\x96','—':'\x97','’':'\x92','‘':'\x91','“':'\x93','”':'\x94','…':'\x85','•':'\x95','°':'\xB0','→':'->','✓':'v'};
function base(ch){const n=ch.normalize('NFD').charAt(0);return n}
function cp(s){let o='';for(const ch of String(s)){if(CP[ch]!==undefined)o+=CP[ch];else{const c=ch.charCodeAt(0);o+=c<256?ch:'?'}}return o}
function tw(s,size,bold){let w=0;for(const ch of String(s)){const b=base(ch);const t=bold?(BW[b]!==undefined?BW[b]:(HW[b]||556)*1.04):(HW[b]!==undefined?HW[b]:556);w+=t}return w*size/1000}
function esc(s){return cp(s).replace(/[\\()]/g,'\\$&').replace(/\r|\n/g,' ')}
function fit(s,w,size,bold){if(tw(s,size,bold)<=w)return s;let t=String(s);while(t.length>1&&tw(t+'…',size,bold)>w)t=t.slice(0,-1);return t+'…'}
function wrap(s,w,size,bold){const out=[];let line='';String(s).split(/\s+/).forEach(word=>{const t=line?line+' '+word:word;if(tw(t,size,bold)<=w||!line)line=t;else{out.push(line);line=word}});if(line)out.push(line);return out}
const hex=h=>[1,3,5].map(i=>(parseInt(h.slice(i,i+2),16)/255).toFixed(3)).join(' ');

function Doc(){this.pages=[];this.imgs=[];this.cur=null;this.newPage()}
Doc.prototype.newPage=function(){this.cur=[];this.pages.push(this.cur);this.y=TOP};
Doc.prototype.text=function(x,y,s,o){o=o||{};const size=o.size||10,bold=!!o.bold;let xx=x;const w=tw(s,size,bold);if(o.align==='right')xx=x-w;else if(o.align==='center')xx=x-w/2;
  let tws='';if(o.just){const n=(String(s).match(/ /g)||[]).length;if(n)tws=((o.just-w)/n).toFixed(3)+' Tw '}
  this.cur.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+tws+hex(o.color||'#111111')+' rg '+xx.toFixed(2)+' '+(H-y).toFixed(2)+' Td ('+esc(s)+') Tj'+(tws?' 0 Tw':'')+' ET')};
Doc.prototype.rect=function(x,y,w,h,fill,stroke){const op=[];if(fill)op.push(hex(fill)+' rg');if(stroke)op.push(hex(stroke)+' RG 0.6 w');op.push(x.toFixed(2)+' '+(H-y-h).toFixed(2)+' '+w.toFixed(2)+' '+h.toFixed(2)+' re '+(fill&&stroke?'B':fill?'f':'S'));this.cur.push(op.join(' '))};
Doc.prototype.line=function(x1,y1,x2,y2,color,wd){this.cur.push(hex(color||'#999999')+' RG '+(wd||.6)+' w '+x1.toFixed(2)+' '+(H-y1).toFixed(2)+' m '+x2.toFixed(2)+' '+(H-y2).toFixed(2)+' l S')};
Doc.prototype.pic=function(x,y,w,h,k){this.cur.push('q '+w.toFixed(2)+' 0 0 '+h.toFixed(2)+' '+x.toFixed(2)+' '+(H-y-h).toFixed(2)+' cm /I'+k+' Do Q')};
Doc.prototype.need=function(h){if(this.y+h>H-BOT)this.newPage()};
Doc.prototype.para=function(s,o){o=o||{};const size=o.size||10.5,lh=size*1.5;const ww=W-2*MX-(o.indent||0),ls=wrap(s,ww,size,o.bold);ls.forEach((l,i)=>{this.need(lh);this.text(MX+(o.indent||0),this.y+size,l,Object.assign({},o,{just:(i<ls.length-1&&o.just!==false)?ww:0}));this.y+=lh});this.y+=o.after===undefined?6:o.after};
Doc.prototype.h=function(s){this.need(80);this.y+=8;this.text(MX,this.y+12,s,{size:12,bold:true,color:'#0B3D5C'});this.line(MX,this.y+18,W-MX,this.y+18,'#22A6C8',1);this.y+=28};
Doc.prototype.table=function(cols,rows,o){o=o||{};const size=o.size||8.5,rh=o.rh||17;const k0=(W-2*MX)/cols.reduce((a,c)=>a+c.w,0);cols=cols.map(c=>Object.assign({},c,{w:c.w*k0}));const tot=cols.reduce((a,c)=>a+c.w,0);
  const head=()=>{this.need(rh*2);this.rect(MX,this.y,tot,rh,'#0B3D5C');let x=MX;cols.forEach(c=>{this.text(c.al==='r'?x+c.w-6:x+6,this.y+rh-5.5,c.t,{size,bold:true,color:'#FFFFFF',align:c.al==='r'?'right':'left'});x+=c.w});this.y+=rh};
  const lh=size+3;
  head();rows.forEach((r,i)=>{let L=null,h=rh;if(o.wrap){L=cols.map((c,j)=>wrap(r.cells[j],c.w-12,size,false));h=Math.max(rh,Math.max.apply(null,L.map(a=>a.length))*lh+7)}
    if(this.y+h>H-BOT){this.newPage();head()}
    if(i%2)this.rect(MX,this.y,tot,h,'#F1F6F9');let x=MX;
    cols.forEach((c,j)=>{const v=r.cells[j],st=(r.styles&&r.styles[j])||{};
      if(L){L[j].forEach((ln,k)=>this.text(c.al==='r'?x+c.w-6:x+6,this.y+lh*(k+1)+0.5,ln,{size,bold:st.bold,color:st.color||'#222222',align:c.al==='r'?'right':'left'}))}
      else{const s=fit(v,c.w-12,size,st.bold);this.text(c.al==='r'?x+c.w-6:x+6,this.y+rh-5.5,s,{size,bold:st.bold,color:st.color||'#222222',align:c.al==='r'?'right':'left'})}x+=c.w});
    this.y+=h});
  this.line(MX,this.y,MX+tot,this.y,'#B7C4CC');this.y+=10};

Doc.prototype.build=function(meta,bg){
  const N=this.pages.length,objs=[];
  const add=s=>{objs.push(s);return objs.length};
  add('<< /Type /Catalog /Pages 2 0 R >>');add('');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  if(bg)add('<< /Type /XObject /Subtype /Image /Width '+bg.w+' /Height '+bg.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bg.data.length+' >>\nstream\n'+bg.data+'\nendstream');
  const imgIds=this.imgs.map(m=>add('<< /Type /XObject /Subtype /Image /Width '+m.w+' /Height '+m.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+m.data.length+' >>\nstream\n'+m.data+'\nendstream'));
  const kids=[];
  this.pages.forEach((c,i)=>{
    const pre=[];
    const tx=(x,y,s,sz,b,col,al)=>{const w=tw(s,sz,b);const xx=al==='r'?x-w:x;return 'BT /'+(b?'F2':'F1')+' '+sz+' Tf '+hex(col)+' rg '+xx.toFixed(2)+' '+(H-y).toFixed(2)+' Td ('+esc(s)+') Tj ET'};
    if(bg)pre.push('q '+W.toFixed(2)+' 0 0 '+H.toFixed(2)+' 0 0 cm /Im1 Do Q');
    pre.push(tx(W-MX,H-52,'Página '+(i+1)+' de '+N,8,true,'#444444','r'));
    const stream=pre.join('\n')+'\n'+c.join('\n');
    const cid=add('<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');
    const pid=add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W.toFixed(2)+' '+H.toFixed(2)+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>'+((bg||imgIds.length)?' /XObject << '+(bg?'/Im1 5 0 R ':'')+imgIds.map((id,k)=>c.some(s=>s.indexOf('/I'+k+' Do')>=0)?'/I'+k+' '+id+' 0 R ':'').join('')+'>>':'')+' >> /Contents '+cid+' 0 R >>');
    kids.push(pid+' 0 R');
  });
  objs[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+N+' >>';
  const info=add('<< /Title ('+esc(meta.titulo)+') /Producer (Central de cameras) /Creator (Central de cameras) >>');
  let out='%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';const off=[];
  objs.forEach((o,i)=>{off.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});
  const xr=out.length;out+='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+off.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(objs.length+1)+' /Root 1 0 R /Info '+info+' 0 R >>\nstartxref\n'+xr+'\n%%EOF';
  const u=new Uint8Array(out.length);for(let i=0;i<out.length;i++)u[i]=out.charCodeAt(i)&255;return u;
};

window.gerarRelatorioPDF=async function(cams,TYPES,ATS,usuario,pad,cn,fotos,opt){opt=opt||{};let secN=5;
  let bg=null;try{const r=await fetch('papel-timbrado.jpg');if(r.ok){const u=new Uint8Array(await r.arrayBuffer());let b='';for(let i=0;i<u.length;i+=8192)b+=String.fromCharCode.apply(null,u.subarray(i,i+8192));
    let w=0,h=0;for(let i=2;i<u.length;){if(u[i]!==255){i++;continue}const m=u[i+1];if(m>=192&&m<=207&&m!==196&&m!==200&&m!==204){h=u[i+5]*256+u[i+6];w=u[i+7]*256+u[i+8];break}i+=2+u[i+2]*256+u[i+3]}
    if(w&&h)bg={w,h,data:b}}}catch(e){}
  const now=opt.refDate||new Date(),tz={timeZone:'America/Sao_Paulo'};
  const dCurta=now.toLocaleDateString('pt-BR',Object.assign({day:'2-digit',month:'2-digit',year:'numeric'},tz));
  const hora=now.toLocaleTimeString('pt-BR',Object.assign({hour:'2-digit',minute:'2-digit'},tz));
  const dLonga=now.toLocaleDateString('pt-BR',Object.assign({weekday:'long',day:'numeric',month:'long',year:'numeric'},tz));
  const fmt=d=>d?d.toLocaleDateString('pt-BR',Object.assign({day:'2-digit',month:'2-digit',year:'numeric'},tz))+' '+d.toLocaleTimeString('pt-BR',Object.assign({hour:'2-digit',minute:'2-digit'},tz)):'—';
  const tot=cams.length,on=cams.filter(c=>c.on).length,off=tot-on,pct=tot?Math.round(on/tot*1000)/10:0,pcto=tot?Math.round(off/tot*1000)/10:0;
  const pc=n=>String(n).replace('.',',');
  const d=new Doc();
  d.text(MX,d.y+14,'RELATÓRIO DE FUNCIONAMENTO DAS CÂMERAS',{size:15.5,bold:true,color:'#0B3D5C'});d.y+=22;
  d.text(MX,d.y+14,'DE MONITORAMENTO',{size:15.5,bold:true,color:'#0B3D5C'});d.y+=26;
  d.text(MX,d.y+10,'Data e hora de referência: '+dLonga+', às '+hora+' (horário de Brasília).',{size:10,color:'#444444'});d.y+=22;

  d.h('1. Situação geral');
  d.para('O presente relatório informa a situação de funcionamento das câmeras de monitoramento do Município de Arraial do Cabo, geridas pela Secretaria de Mobilidade Urbana da Prefeitura de Arraial do Cabo, de acordo com o registro mantido no sistema Central de Câmeras na data e hora de referência acima.');
  d.para('Na data de referência constam '+tot+' câmeras cadastradas, das quais '+on+' ('+pc(pct)+'%) encontram-se em funcionamento (online) e '+off+' ('+pc(pcto)+'%) encontram-se fora de operação (offline).'+(off?' As câmeras fora de operação estão relacionadas na seção 3.':' Não há câmeras registradas como fora de operação.'));
  // caixas
  d.need(70);const bw=(W-2*MX-3*10)/4,by=d.y;
  [['CADASTRADAS',String(tot),'#0B3D5C'],['EM FUNCIONAMENTO',String(on),'#0E8F63'],['FORA DE OPERAÇÃO',String(off),off?'#C62A47':'#0E8F63'],['DISPONIBILIDADE',pc(pct)+'%','#0B3D5C']].forEach((b,i)=>{const x=MX+i*(bw+10);d.rect(x,by,bw,56,'#F1F6F9','#C9D6DD');d.rect(x,by,3.5,56,b[2]);d.text(x+12,by+19,b[0],{size:7.5,bold:true,color:'#555555'});d.text(x+12,by+45,b[1],{size:22,bold:true,color:b[2]})});
  d.y+=72;

  d.h('2. Situação por tipo de câmera');
  const rowsT=TYPES.map((t,i)=>{const l=cams.filter(c=>c.t===i),o=l.filter(c=>c.on).length;return {cells:[({'OCR':'OCR / LPR (Tipo IV)','Facial':'Reconhecimento facial (Tipo III)','360°':'PTZ / Speed Dome (Tipo II)','Comum':'Câmera fixa (Tipo I)'})[t[0]]||t[0],String(l.length),String(o),String(l.length-o)],styles:{3:(l.length-o)?{color:'#C62A47',bold:true}:{}}}}).filter(r=>+r.cells[1]>0);
  rowsT.push({cells:['Total',String(tot),String(on),String(off)],styles:[{bold:true},{bold:true},{bold:true},{bold:true}]});
  d.table([{t:'Tipo',w:211},{t:'Total',w:100,al:'r'},{t:'Online',w:100,al:'r'},{t:'Offline',w:100,al:'r'}],rowsT,{rh:18,size:9});

  d.h('3. Câmeras fora de operação');
  const offl=cams.filter(c=>!c.on);
  if(!offl.length)d.para('Na data de referência, nenhuma câmera está registrada como fora de operação.');
  else d.table([{t:'Nº',w:54},{t:'Identificação',w:217},{t:'Tipo',w:70},{t:'Fora de operação desde',w:170}],offl.map(c=>({cells:[pad(c.id),cn(c),TYPES[c.t][0],fmt(ATS[c.id])],styles:{3:{color:'#C62A47',bold:true}}})),{size:8.5});

  const mo=offl.filter(c=>c.motivo||c.mcat);
  if(mo.length){d.need(60);d.para('Motivo da indisponibilidade das câmeras fora de operação:',{size:9.5,bold:true});
    d.table([{t:'Nº',w:50},{t:'Identificação',w:130},{t:'Desde',w:68},{t:'Causa',w:88},{t:'Motivo / detalhamento',w:175}],mo.map(c=>({cells:[pad(c.id),cn(c),fmt(ATS[c.id]),c.mcat||'—',c.motivo||'—']})),{size:8,wrap:true})}

  const nt=cams.filter(c=>c.nota);
  if(nt.length){d.need(60);d.para('Observações sobre câmeras instaladas nos postes:',{size:9.5,bold:true});
    d.table([{t:'Nº',w:54},{t:'Poste / identificação',w:150},{t:'Observação',w:307}],nt.map(c=>({cells:[pad(c.id),cn(c),c.nota]})),{size:8.5})}

  d.h('4. Relação completa das câmeras');
  d.table([{t:'Nº',w:52},{t:'Identificação',w:144},{t:'Tipo',w:50},{t:'Situação',w:56},{t:'Última atualização',w:88},{t:'Coordenadas (lat, long)',w:121}],
    cams.map(c=>({cells:[pad(c.id),cn(c),TYPES[c.t][0],c.on?'Online':'Offline',fmt(ATS[c.id]),c.lat.toFixed(6)+', '+c.lon.toFixed(6)],styles:{3:{color:c.on?'#0E8F63':'#C62A47',bold:true}}})),{size:8});

  d.need(40);
  d.para('Observação: a situação de cada câmera (online ou offline) é registrada pelo operador do sistema. A coluna "Última atualização" indica quando esse registro foi feito pela última vez; "—" significa que a situação não foi alterada desde o cadastro da câmera.',{size:9,color:'#555555'});
  if(opt.fiscalizacao){
    const I=opt.ident||{},C=(x)=>x||'________________________';
    const lin=(a,b)=>{d.need(16);d.text(MX,d.y+11,a,{size:9.5,bold:true,color:'#333333'});d.text(MX+160,d.y+11,C(b),{size:9.5,color:b?'#111111':'#8899A3'});d.y+=15};
    d.h((secN++)+'. Identificação da fiscalização');
    lin('Processo Administrativo:',I.processo);lin('Contrato Administrativo:',I.contrato);lin('Unidade fiscalizada:',I.unidade);lin('Contratada:',I.contratada);lin('Período de medição:',I.periodo);lin('Referência da medição:',I.medicao);lin('Data da fiscalização:',I.data||dCurta);lin('Fiscal Técnico:',I.fiscalTec);lin('Fiscal Administrativo:',I.fiscalAdm);lin('Representante da Contratada:',I.rep);
    d.h((secN++)+'. Indicadores de desempenho (ANS/SLA)');
    const ifc=tot?Math.round(on/tot*10000)/100:0,ido=opt.ido||{},iao=opt.iao||{},iig=opt.iig||{};
    d.para('Os indicadores abaixo seguem o Acordo de Nível de Serviço do contrato (disponibilidade operacional mínima de 98,5% ao mês). O IFC é calculado automaticamente com a situação das câmeras registrada no painel; os demais são preenchidos pelo fiscal.',{size:10});
    d.table([{t:'Indicador',w:150},{t:'Como se calcula',w:171},{t:'Apurado',w:90,al:'r'}],[
      {cells:['IFC · Funcionamento das câmeras','operacionais ÷ total × 100 ('+on+' ÷ '+tot+')',pc(ifc)+' %'],styles:{2:{bold:true,color:ifc>=98.5?'#0E8F63':'#C62A47'}}},
      {cells:['IDO · Disponibilidade operacional','horas disponíveis ÷ horas totais × 100',ido.val||'_______ %']},
      {cells:['IAO · Atendimento operacional','chamados atendidos ÷ registrados × 100',iao.val||'_______ %']},
      {cells:['IIG · Integridade das gravações','dias gravados ÷ dias exigidos × 100',iig.val||'_______ %']}],{rh:19,size:8.5});
    d.h((secN++)+'. Verificações operacionais');
    const cols=[{t:'Verificação',w:190},{t:'Conforme',w:52},{t:'Não conforme',w:62},{t:'Observações',w:147}],k0=(W-2*MX)/451,cw=cols.map(c=>c.w*k0),tw0=cw.reduce((a,b)=>a+b,0),rh=16;
    const head=()=>{d.need(rh*3);d.rect(MX,d.y,tw0,rh,'#0B3D5C');let x=MX;cols.forEach((c,j)=>{d.text(j===1||j===2?x+cw[j]/2:x+6,d.y+rh-5,c.t,{size:8,bold:true,color:'#FFFFFF',align:j===1||j===2?'center':'left'});x+=cw[j]});d.y+=rh};
    const OCI=opt.oc||null,NC={'Equipamentos íntegros, sem avarias':off>0?off+(off>1?' câmeras fora de operação':' câmera fora de operação'):null,'Chamados registrados, atendidos e encerrados':OCI&&OCI.abertas>0?OCI.abertas+(OCI.abertas>1?' abertas':' aberta')+(OCI.vencidas>0?' ('+OCI.vencidas+' vencida'+(OCI.vencidas>1?'s':'')+')':''):null};
    const xis=(cx,cy)=>{d.line(cx-3.2,cy-3.2,cx+3.2,cy+3.2,'#0B3D5C',1.2);d.line(cx-3.2,cy+3.2,cx+3.2,cy-3.2,'#0B3D5C',1.2)};
    const grupo=(nome,itens)=>{d.need(rh*3);d.rect(MX,d.y,tw0,rh,'#DDE9EF');d.text(MX+6,d.y+rh-5,nome,{size:8.5,bold:true,color:'#0B3D5C'});d.y+=rh;
      itens.forEach((it,i)=>{if(d.y+rh>H-BOT){d.newPage();head()}let x=MX;d.text(x+6,d.y+rh-5,fit(it,cw[0]-10,8.5,false),{size:8.5,color:'#222222'});x+=cw[0];
        const nc=NC[it]||null;
        [1,2].forEach(j=>{d.rect(x+cw[j]/2-4,d.y+rh/2-4,8,8,'#FFFFFF','#6B7C86');if((j===1&&!nc)||(j===2&&nc))xis(x+cw[j]/2,d.y+rh/2);x+=cw[j]});
        if(nc)d.text(x+4,d.y+rh-5,fit(nc,cw[3]-8,7.5,false),{size:7.5,color:'#C62A47'});
        d.line(MX,d.y+rh,MX+tw0,d.y+rh,'#E1E8EC',.5);d.y+=rh})};
    head();
    grupo('Central operacional',['Central operacional ativa','Videowall e servidores operacionais','Sistema VMS funcional','Backups e redundância ativos']);
    grupo('Câmeras',['Qualidade da imagem e visão noturna','Zoom/PTZ funcional','Equipamentos íntegros, sem avarias']);
    grupo('Atendimento e gravações',['Chamados registrados, atendidos e encerrados','Gravações disponíveis e recuperáveis','Período de retenção adequado']);
    grupo('Rede, segurança e documentos',['Estabilidade da conexão e latência compatível','Controle de acesso, perfis e logs','Relatório mensal da contratada']);
    d.y+=4;
    d.h((secN++)+'. Conclusão e manifestação quanto à medição');
    d.para('Não conformidades: as câmeras fora de operação estão relacionadas na seção 3. Demais irregularidades e providências recomendadas:',{size:10,after:2});
    for(let i=0;i<3;i++){d.need(20);d.line(MX,d.y+14,W-MX,d.y+14,'#9FB0BA',.6);d.y+=20}
    d.y+=6;
    const op=(t)=>{d.need(16);d.rect(MX+4,d.y+3,9,9,'#FFFFFF','#6B7C86');d.text(MX+22,d.y+11,t,{size:10});d.y+=16};
    d.text(MX,d.y+10,'Conclusão',{size:9.5,bold:true,color:'#0B3D5C'});d.y+=16;
    op('A execução encontra-se plenamente conforme');op('A execução encontra-se conforme com ressalvas');op('A execução apresenta não conformidades relevantes');
    d.y+=6;d.need(20);d.text(MX,d.y+10,'Manifestação quanto à medição',{size:9.5,bold:true,color:'#0B3D5C'});d.y+=16;
    op('Favorável à medição integral');op('Favorável à medição com ressalvas');op('Necessária análise complementar');op('Necessária aplicação de glosa');
    d.y+=8;
  }
  const ciente=(nova)=>{const mesC=now.toLocaleDateString('pt-BR',Object.assign({month:'long',year:'numeric'},tz));
    if(nova)d.newPage();else{d.y+=26;d.need(200)}
    d.h('Ciente e de acordo');d.y+=6;
    d.para('Ciente e de acordo com as informações constantes deste relatório de funcionamento das câmeras de monitoramento, referente ao mês de '+mesC+'.',{size:10.5});
    d.y+=(nova?70:50);const lw=250,lx=(W-lw)/2;d.line(lx,d.y,lx+lw,d.y,'#444444',.8);
    d.text(W/2,d.y+14,'Secretário Municipal de Mobilidade Urbana',{size:10,bold:true,align:'center'});
    d.text(W/2,d.y+27,'Nome · Matrícula',{size:8,color:'#777777',align:'center'});
    d.y+=nova?60:48;d.text(W/2,d.y,'Arraial do Cabo, ______ de ____________________ de ________.',{size:10,align:'center'})};
  if(opt.fiscalizacao){
    d.need(380);d.y+=14;
    d.para('Arraial do Cabo, '+dLonga.replace(/^[^,]+, /,'')+'.',{size:10.5});
    d.y+=44;const gw=(W-2*MX-20)/3;[['Gestor do contrato'],['Fiscal Técnico'],['Fiscal Administrativo']].forEach((g,i)=>{const x=MX+i*(gw+10);d.line(x,d.y,x+gw,d.y,'#444444',.8);d.text(x+gw/2,d.y+12,g[0],{size:8.5,bold:true,align:'center'});d.text(x+gw/2,d.y+23,'Nome · Matrícula',{size:7.5,color:'#777777',align:'center'})});
    d.y+=30;ciente(false);
  }else{
    d.need(120);d.y+=14;
    d.para('Arraial do Cabo, '+dLonga.replace(/^[^,]+, /,'')+'.',{size:10.5});
    d.y+=34;d.line(MX,d.y,MX+230,d.y,'#444444',.8);d.y+=13;
    d.text(MX,d.y,'Responsável pelas informações',{size:9.5,bold:true});d.y+=13;
    d.text(MX,d.y,'Secretaria de Mobilidade Urbana · Prefeitura de Arraial do Cabo',{size:9,color:'#555555'});
    if(fotos&&fotos.length)ciente(true);
  }

  if(fotos&&fotos.length){
    const mes=now.toLocaleDateString('pt-BR',Object.assign({month:'long',year:'numeric'},tz));
    d.newPage();d.h((opt.fiscalizacao?secN:5)+'. Registro fotográfico — '+mes);
    d.para('Observação: valor estimado, com base estimada de câmeras.',{size:9.5,color:'#555555'});
    const gap=12,cw=(W-2*MX-gap)/2;let i=0;
    while(i<fotos.length){
      if(i>0)d.newPage();
      const y0=d.y+6,ch=(H-BOT-y0-gap)/2,capH=26,bh=ch-capH;
      for(let s=0;s<4&&i<fotos.length;s++,i++){
        const f=fotos[i],x=MX+(s%2)*(cw+gap),y=y0+(s>>1)*(ch+gap),k=d.imgs.push(f)-1;
        const sc=Math.min((cw-4)/f.w,(bh-4)/f.h),pw=f.w*sc,ph=f.h*sc;
        d.rect(x,y,cw,bh,'#F3F6F8','#C9D3DA');
        d.pic(x+(cw-pw)/2,y+(bh-ph)/2,pw,ph,k);
        d.text(x,y+bh+11,fit(f.t,cw,9,true),{size:9,bold:true,color:'#0B3D5C'});
        d.text(x,y+bh+22,fit(f.s||'',cw,8,false),{size:8,color:'#555555'});
      }
    }
  }
  return d.build({titulo:'Relatorio de funcionamento das cameras - '+dCurta,dataCurta:dCurta,hora:hora,rodape:''},bg);
};

/* ---------- Ocorrência técnica e Ordem de Serviço (1 câmera) ---------- */
window.gerarDocOcorrencia=async function(tipo,o,opt){opt=opt||{};
  let bg=null;try{const r=await fetch('papel-timbrado.jpg');if(r.ok){const u=new Uint8Array(await r.arrayBuffer());let b='';for(let i=0;i<u.length;i+=8192)b+=String.fromCharCode.apply(null,u.subarray(i,i+8192));
    let w=0,h=0;for(let i=2;i<u.length;){if(u[i]!==255){i++;continue}const m=u[i+1];if(m>=192&&m<=207&&m!==196&&m!==200&&m!==204){h=u[i+5]*256+u[i+6];w=u[i+7]*256+u[i+8];break}i+=2+u[i+2]*256+u[i+3]}
    if(w&&h)bg={w,h,data:b}}}catch(e){}
  const tz={timeZone:'America/Sao_Paulo'};
  const F=t=>t?new Date(t).toLocaleDateString('pt-BR',Object.assign({day:'2-digit',month:'2-digit',year:'numeric'},tz))+' às '+new Date(t).toLocaleTimeString('pt-BR',Object.assign({hour:'2-digit',minute:'2-digit'},tz)):'—';
  const D=t=>t?new Date(t).toLocaleDateString('pt-BR',Object.assign({day:'2-digit',month:'long',year:'numeric'},tz)):'—';
  const dur=ms=>{if(ms==null||ms<0)return '—';const m=Math.floor(ms/60000),h=Math.floor(m/60),d=Math.floor(h/24);return (d?d+' d ':'')+(h%24?h%24+' h ':'')+(m%60)+' min'};
  const C=v=>(v===undefined||v===null||v==='')?'—':String(v);
  const d=new Doc(),ehOS=tipo==='os',ehSol=tipo==='sol';
  d.text(MX,d.y+14,ehSol?'SOLICITAÇÃO DE SERVIÇO':(ehOS?(o.resolvidoEm?'ORDEM DE SERVIÇO · CONCLUÍDA':'ORDEM DE SERVIÇO'):'REGISTRO DE OCORRÊNCIA TÉCNICA'),{size:15.5,bold:true,color:'#0B3D5C'});d.y+=22;
  d.text(MX,d.y+14,ehSol?String(o.tipoServ||'').toUpperCase():(ehOS?'MANUTENÇÃO CORRETIVA · CÂMERA DE MONITORAMENTO':'INDISPONIBILIDADE DE CÂMERA DE MONITORAMENTO'),{size:10.5,bold:true,color:'#444444'});d.y+=26;
  const lin=(a,b)=>{d.need(16);d.text(MX,d.y+11,a,{size:9.5,bold:true,color:'#333333'});const ls=wrap(C(b),W-2*MX-170,9.5,false);ls.forEach((l,i)=>{if(i)d.need(14);d.text(MX+170,d.y+11,l,{size:9.5,color:b?'#111111':'#8899A3'});if(i<ls.length-1)d.y+=13});d.y+=16};
  const I=opt.ident||{};
  let sn=5;
  if(ehSol){
    d.h('1. Identificação');
    lin('Solicitação nº:',o.numero);lin('Data da solicitação:',D(o.ini));lin('Situação:',o.status);lin('Prioridade:',o.prio);lin('Prazo desejado:',o.prazo?D(new Date(o.prazo+'T12:00:00').getTime()):'');
    lin('Processo Administrativo:',I.processo);lin('Contrato Administrativo:',I.contrato);lin('Unidade:',I.unidade);lin('Contratada:',I.contratada);
    d.h('2. Local');
    if(o.cod)lin('Câmera / ponto de referência:',o.cod+(o.nome?' · '+o.nome:''));
    lin('Endereço / local:',o.local);lin('Bairro:',o.bairro);lin('Coordenadas:',o.lat!=null?o.lat.toFixed(6)+', '+o.lon.toFixed(6):'');
    d.h('3. Serviço solicitado');lin('Tipo de serviço:',o.tipoServ);
    sn=4;
  }else{
  d.h('1. Identificação');
  lin(ehOS?'Ordem de Serviço nº:':'Ocorrência nº:',ehOS?(o.os&&o.os.num):o.numero);
  if(ehOS){lin('Referente à ocorrência nº:',o.numero);lin('Data de emissão:',D(o.os&&o.os.data||Date.now()))}
  lin('Situação:',o.status);lin('Processo Administrativo:',I.processo);lin('Contrato Administrativo:',I.contrato);lin('Unidade:',I.unidade);
  if(ehOS){lin('Contratada:',o.os&&o.os.empresa)}
  d.h('2. Equipamento');
  lin('Câmera:',o.cod);lin('Nome / local:',o.nome);lin('Tipo:',o.tipoTxt);lin('Bairro:',o.bairro);lin('Coordenadas:',o.lat!=null?o.lat.toFixed(6)+', '+o.lon.toFixed(6):'');
  d.h(ehOS?'3. Falha constatada':'3. Registro da indisponibilidade');
  lin('Início da interrupção:',F(o.ini));lin('Ocorrência registrada em:',F(o.det));
  lin('Restabelecimento:',o.fim?F(o.fim):'Ainda indisponível');
  if(o.resolvidoEm)lin('Serviço resolvido em:',F(o.resolvidoEm));
  lin('Duração da interrupção:',dur((o.fim||o.resolvidoEm||Date.now())-o.ini)+((o.fim||o.resolvidoEm)?'':' (até o momento)'));
  d.para('Indisponibilidade registrada por interrupção contínua superior a 15 (quinze) minutos, conforme a Cláusula Nona do contrato (níveis mínimos de serviço), sem que tenha sido iniciada medida corretiva ou comunicação formal à fiscalização.',{size:9,color:'#555555'});
  d.y+=4;d.h('4. Severidade e prazos de atendimento (SLA)');
  lin('Nível de severidade:',o.nivel?o.nivel.k+' — '+o.nivel.nome:'');
  if(o.nivel){lin('Resposta inicial até:',o.nivel.resp+' após o início ('+F(o.ini+o.nivel.respMs)+')');lin('Solução até:',o.nivel.sol+' após o início ('+F(o.ini+o.nivel.solMs)+')')}
  }
  if(o.obs){d.h((sn++)+(ehSol?'. Descrição do serviço solicitado':'. Descrição / observações'));d.para(o.obs,{size:10})}
  if(o.fotos&&o.fotos.length){d.h((sn++)+(ehSol?'. Registro fotográfico (local / referência)':'. Registro fotográfico (causa / ocorrência)'));
    const gap=10,cw=(W-2*MX-gap)/2,chh=170;let i=0;
    while(i<o.fotos.length){d.need(chh+8);const y0=d.y;
      for(let q=0;q<2&&i<o.fotos.length;q++,i++){const f=o.fotos[i],x=MX+q*(cw+gap),k=d.imgs.push(f)-1,sc=Math.min((cw-4)/f.w,(chh-4)/f.h),pw=f.w*sc,ph=f.h*sc;
        d.rect(x,y0,cw,chh,'#F3F6F8','#C9D3DA');d.pic(x+(cw-pw)/2,y0+(chh-ph)/2,pw,ph,k)}
      d.y=y0+chh+gap}}
  if(ehOS){d.h((sn++)+'. Serviço a executar');
    d.para('Realizar o atendimento técnico corretivo na câmera acima identificada, restabelecendo o seu pleno funcionamento (alimentação, conectividade, enlace de rede e gravação), nos prazos do nível de severidade indicado, e comunicar a conclusão à fiscalização do contrato.',{size:10});
    d.y+=4;lin('Serviço concluído em:',o.resolvidoEm?F(o.resolvidoEm):'');lin('Observações do técnico:',o.solucao||'')}
  d.y+=28;d.need(110);
  const cols=ehOS?[['Gestor do contrato'],['Fiscal Técnico']]:[['Fiscal Técnico'],['Gestor do contrato']];
  const gw=(W-2*MX-10*(cols.length-1))/cols.length;
  cols.forEach((g,i)=>{const x=MX+i*(gw+10);d.line(x,d.y,x+gw,d.y,'#444444',.8);d.text(x+gw/2,d.y+12,g[0],{size:8.5,bold:true,align:'center'});d.text(x+gw/2,d.y+23,'Nome · Matrícula',{size:7.5,color:'#777777',align:'center'})});
  d.y+=50;d.text(MX,d.y,'Arraial do Cabo, '+D(Date.now())+'.',{size:9.5,color:'#444444'});
  if(ehSol){d.need(700);d.h((sn++)+'. Confirmação de execução');
    d.para('Declaro que o serviço descrito nesta solicitação foi executado.',{size:10});d.y+=4;
    lin('Data da execução:','');lin('Empresa / responsável:','');lin('Observações:','');
    d.y+=20;const sx=MX,sw=(W-2*MX)/2;d.line(sx,d.y,sx+sw,d.y,'#444444',.8);d.text(sx+sw/2,d.y+12,'Responsável pela execução',{size:8.5,bold:true,align:'center'});d.text(sx+sw/2,d.y+23,'Nome · Matrícula / CPF',{size:7.5,color:'#777777',align:'center'});d.y+=8}
  return d.build({titulo:(ehSol?'Solicitacao ':(ehOS?'Ordem de Servico ':'Ocorrencia '))+C(ehOS?(o.os&&o.os.num):o.numero)},bg);
};
})();

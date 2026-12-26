import {detect} from './detect.js'
import {models,fields,fill,tex} from './model.js'
const $=id=>document.getElementById(id),t=$('template'),kind=$('kind'),title=$('title'),info=$('info')
let v={},previous,id='',me={},busy=false
function message(m){info.textContent=m;if(innerWidth<=850&&m)info.scrollIntoView({block:'nearest'})}
async function api(path,b){
 const r=await fetch('/'+path,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{})
 const data=await r.json()
 if(r.status===401){me.email=null;me.left=null;status()}
 if(!r.ok)throw Error(data.error)
 return data
}
function guard(fn){return async()=>{if(busy)return;busy=true
 try{await fn()}catch(e){message(e.message)}finally{busy=false;$('generate').disabled=me.left===0}}}
function status(){
 $('quota').textContent=me.email?me.email+' · '+me.left+'/2 gerações disponíveis':'Edição manual'
 $('login').textContent=me.email?'Sair':'Entrar com Google'
 $('generate').disabled=me.left===0
}
function check(){if(!me.google)throw Error('Modo local. Configure o Google no arquivo .env, conforme o README.');if(!me.email)throw Error('Entre com o Google para continuar.')}
function preview(){
 const paper=$('paper');paper.replaceChildren()
 for(const l of t.value.split('\n')){
 const el=document.createElement(l.startsWith('# ')?'h1':l.startsWith('## ')?'h2':'div')
 el.textContent=fill(l.replace(/^##? /,''),v)||'\u00a0';paper.append(el)
 }
 $('hint').textContent=id?'Prévia textual. A cópia no Drive mantém a formatação do Google Docs.':'Prévia para impressão. O Drive recebe uma cópia em texto simples.'
}
function render(){
 $('inputs').replaceChildren()
 const values=Object.create(null)
 for(const k of fields(t.value)){
 const label=document.createElement('label'),input=document.createElement('textarea')
 label.textContent=k.replaceAll('_',' ');label.htmlFor=input.id='field-'+k
 input.value=values[k]=Object.hasOwn(v,k)?v[k]:''
 input.rows=Math.min(8,Math.max(1,Math.ceil(input.value.length/45),input.value.split('\n').length))
 input.oninput=()=>{v[k]=input.value;preview()}
 $('inputs').append(label,input)
 }
 v=values;preview()
}
function mode(code){$('inputs').hidden=code;$('code').hidden=!code;$('edit').classList.toggle('on',!code);$('source').classList.toggle('on',code)}
let raw='',originalId='',dirty=false
function scan(){
 raw=t.value;originalId=id;dirty=false
 const {template,edits}=detect(raw)
 t.value=template
 $('restore').hidden=!edits.length
 render()
 const n=fields(template).length
 $('found').textContent=n>40?'Mais de 40 campos. Reduza o modelo antes de gerar.':edits.length===1&&edits[0].key==='Conteúdo'?'Sem lacunas claras. Acrescentamos um campo de conteúdo ao final.':n+' campo(s) · '+edits.length+' detectado(s) automaticamente. Revise antes de salvar.'
}
$('restore').onclick=()=>{t.value=raw;id=originalId;dirty=true;$('restore').hidden=true;$('found').textContent='Original restaurado. Edite o modelo ou volte aos campos para detectar.';preview()}
$('scan').onclick=()=>{if(dirty)scan();mode(false)}
$('edit').onclick=$('scan').onclick;$('source').onclick=()=>mode(true)
function load(text,name,file=''){
 t.value=text;title.value=name;id=file;v={};$('undo').hidden=true;scan();mode(!fields(t.value).length)
}
load(models.POP,title.value)
let current=kind.value
function replace(){return !Object.values(v).some(Boolean)||confirm('Substituir o modelo e os campos atuais?')}
kind.onchange=()=>{if(!replace()){kind.value=current;return}current=kind.value;load(models[current]||'# {{titulo}}\n\n{{texto}}',current);message('')}
t.oninput=()=>{dirty=true;$('found').textContent='Volte a Campos para detectar as alterações.';id='';current=kind.value='Personalizado';$('undo').hidden=true;render()}
async function readLocalDocument(file){
 const ext=file.name.toLowerCase().split('.').pop();
 if(ext==='docx'){
  message('Lendo documento Word no navegador…');
  const mammoth=await import('https://cdn.jsdelivr.net/npm/mammoth@1.9.0/+esm');
  const result=await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()});
  return result.value;
 }
 if(ext==='pdf'){
  message('Extraindo texto do PDF no navegador…');
  const pdfjs=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
  const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;
  const pages=[];
  for(let pageNumber=1;pageNumber<=pdf.numPages;pageNumber++){
   const page=await pdf.getPage(pageNumber),content=await page.getTextContent();
   const lines=[];let currentLine='',lastY=null;
   for(const item of content.items){
    if(!item.str)continue;
    const y=item.transform?.[5]??0;
    if(lastY!==null&&Math.abs(y-lastY)>3){lines.push(currentLine.trim());currentLine='';}
    currentLine+=(currentLine?' ':'')+item.str;
    lastY=y;
   }
   if(currentLine.trim())lines.push(currentLine.trim());
   pages.push(lines.join('\\n'));
  }
  return pages.join('\\n\\n');
 }
 if(ext==='html'||ext==='htm'){
  const parsed=new DOMParser().parseFromString(await file.text(),'text/html');
  parsed.querySelectorAll('script,style,noscript').forEach(el=>el.remove());
  return parsed.body.innerText||parsed.body.textContent||'';
 }
 return file.text();
}
$('upload').onchange=async e=>{
 const f=e.target.files[0];
 if(!f)return;
 try{
  if(!replace())return;
  const text=await readLocalDocument(f);
  if(!text.trim())throw Error('Não foi possível extrair texto. PDFs digitalizados como imagem precisam de reconhecimento de texto (OCR).');
  current=kind.value='Personalizado';
  load(text,f.name.replace(/\\.[^.]+$/,''));
  message('Documento importado localmente. O arquivo original permanece no seu computador.');
 }catch(err){message(err.message||'Não foi possível ler este arquivo.');}
 finally{$('upload').value='';}
}
const payload=()=>({id,kind:kind.value,template:t.value,raw:dirty?t.value:raw,values:v,title:title.value})
$('login').onclick=guard(async()=>{
 if(me.email){await api('logout',{});location.replace('/');return}
 if(!me.google)check()
 sessionStorage.setItem('draft',JSON.stringify({...payload(),notes:$('notes').value}))
 location.assign('/login')
})
$('generate').onclick=guard(async()=>{
 if(dirty)scan()
 check();if(!me.ai)throw Error('Configure AI_KEY no servidor.')
 const notes=$('notes').value
 if(!notes.trim())throw Error('Inclua as anotações para preencher o documento.')
 const original=JSON.stringify(payload())
 $('generate').disabled=true;message('Organizando as informações…')
 const result=await api('ai',{...payload(),notes})
 me.left=result.left;status()
 if(original!==JSON.stringify(payload())&&!confirm('O documento mudou durante a geração. Aplicar as sugestões?'))return
 previous=v;v=result.values;render();mode(false);$('undo').hidden=false
 message('Preenchimento concluído. Confira os campos antes de salvar.')
})
$('undo').onclick=()=>{v=previous;render();$('undo').hidden=true;message('Geração desfeita.')}
$('pdf').onclick=()=>{if(dirty)scan();window.print()}
$('saveLocal').onclick=guard(async()=>{
 if(dirty)scan();
 const content=fill(t.value,v);
 const blob=new Blob([content],{type:'text/plain;charset=utf-8'});
 const a=document.createElement('a');
 a.download=(title.value||'documento').replace(/[\\/:*?"<>|]/g,'-')+'.txt';
 a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 message('Arquivo de texto exportado para o seu computador.');
})
title.addEventListener('input',()=>{$('docHeading').textContent=title.value||'Novo documento'})
$('tex').onclick=()=>{
 if(dirty)scan()
 const a=document.createElement('a');a.download=(title.value||'documento')+'.tex'
 a.href=URL.createObjectURL(new Blob([tex(t.value,v)],{type:'text/plain'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('save').onclick=guard(async()=>{
 if(dirty)scan()
 check();message('Salvando uma nova cópia…')
 const r=await api('save',payload())
 message(r.warning?'Confira os marcadores que mudaram no original. ':'Cópia salva. ')
 const a=document.createElement('a');a.href='https://docs.google.com/document/d/'+r.id+'/edit';a.target='_blank';a.rel='noopener';a.textContent='Abrir no Google Docs';info.append(a)
})
$('drive').onclick=guard(async()=>{
 check();if(!me.picker)throw Error('Configure a chave do Picker e o número do projeto Google.')
 message('Abrindo o Drive…')
 if(!window.gapi)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://apis.google.com/js/api.js';s.onload=ok;s.onerror=()=>no(Error('Picker indisponível.'));document.head.append(s)})
 await new Promise(ok=>gapi.load('picker',ok))
 const {token,key,app}=await api('picker',{})
 const picker=new google.picker.PickerBuilder().setAppId(app).setDeveloperKey(key).setOAuthToken(token).addView(google.picker.ViewId.DOCUMENTS)
 .setCallback(async data=>{
 if(data.action==='cancel')message('')
 if(data.action!=='picked')return
 try{
 if(!replace())return
 const file=data.docs[0].id,r=await api('open',{id:file})
 current=kind.value='Personalizado';load(r.template,r.title+' — cópia',file)
 message('Modelo carregado. Revise os campos sugeridos.')
 }catch(e){message(e.message)}
 }).build()
 picker.setVisible(true)
})
try{
 me=await api('me');status()
 const saved=sessionStorage.getItem('draft')
 if(saved){const d=JSON.parse(saved);sessionStorage.removeItem('draft');current=kind.value=d.kind;load(d.raw??d.template,d.title,d.id);v=d.values;render();$('notes').value=d.notes}
 message(location.search?'Login não concluído. Confira as permissões.':!me.google?'Edição local disponível · Configure o servidor para ativar IA e Drive.':me.email?'A cota renova à meia-noite de Brasília.':'Edite localmente ou entre com Google para usar IA e Drive.')
}catch(e){message(e.message)}

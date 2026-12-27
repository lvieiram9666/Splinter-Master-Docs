import {detect} from './detect.js'
import {fields,fill,tex} from './model.js'
import {buildDocumentName,safeDocumentFilename,normalizeNomenclature} from './nomenclature.js'
const $=id=>document.getElementById(id),t=$('template'),title=$('title'),titleBase=$('titleBase'),info=$('info')
let v={},previous,me={loaded:false},busy=false
function message(m){info.textContent=m}
async function api(path,b,timeoutMs=0){
 const r=await fetch('/'+path,{
  ...(b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{}),
  credentials:'same-origin',
  cache:'no-store',
  ...(timeoutMs?{signal:AbortSignal.timeout(timeoutMs)}:{})
 })
 const data=await r.json().catch(()=>({}))
 if(r.status===401){location.replace('/entrar?login=expired');throw Error('Sua sessão expirou. Entre novamente.')}
 if(!r.ok)throw Error(data.error||'Não foi possível concluir a operação.')
 return data
}
function guard(fn){return async()=>{if(busy)return;busy=true
 try{await fn()}catch(e){message(e.message)}finally{busy=false;$('generate').disabled=me.left===0||!me.ai}}
}
function status(){
 $('quota').textContent=me.email?(me.name?me.name+' · ':'')+me.email:''
 $('login').textContent='Sair'
 $('generate').disabled=me.left===0||!me.ai
}
function check(){
 if(!me.email)throw Error('Entre com sua conta para continuar.')
 if(!me.ai)throw Error('A chave de IA ainda não foi configurada no servidor.')
}
const NOMENCLATURE_STORAGE_KEY='splinter:nomenclature:v1'
function createNomenclatureId(){
 return globalThis.crypto?.randomUUID?.()||('field-'+Date.now()+'-'+Math.random().toString(36).slice(2))
}
function cloneNomenclature(parts){
 return parts.map(part=>({
  id:part.id||createNomenclatureId(),
  name:part.name||'',
  elements:(part.elements||[]).map(element=>({id:element.id||createNomenclatureId(),value:element.value||''}))
 }))
}
function readNomenclature(){
 try{
  const saved=JSON.parse(localStorage.getItem(NOMENCLATURE_STORAGE_KEY)||'[]')
  return normalizeNomenclature(saved).map(part=>({
   id:part.id||createNomenclatureId(),
   name:part.name,
   elements:part.elements.map(element=>({id:element.id||createNomenclatureId(),value:element.value}))
  }))
 }catch{return []}
}
let nomenclatureParts=readNomenclature()
let draftNomenclatureParts=cloneNomenclature(nomenclatureParts)
let nomenclatureSelections={}
function updateDocumentName(){
 title.value=buildDocumentName(titleBase.value,nomenclatureParts,nomenclatureSelections,$('includeToday').checked)
 document.title=(title.value||'Novo documento')+' — Splinter Master Docs'
}
function requireDocumentName(){
 if(!titleBase.value.trim()){
  titleBase.setCustomValidity('Informe o nome do documento.')
  titleBase.reportValidity()
  titleBase.focus()
  throw Error('O nome do documento é obrigatório.')
 }
 titleBase.setCustomValidity('')
 updateDocumentName()
 return titleBase.value.trim()
}
function updateNomenclatureToggle(){
 const open=!$('nomenclaturePanel').hidden
 $('toggleNomenclature').textContent=open?'Fechar configuração':(nomenclatureParts.length?'Editar nomenclatura padrão':'Criar nomenclatura padrão')
 $('toggleNomenclature').setAttribute('aria-expanded',String(open))
}
function renderNomenclatureBuilder(){
 const container=$('nomenclatureParts')
 container.replaceChildren()
 $('nomenclatureEmpty').hidden=draftNomenclatureParts.length>0
 draftNomenclatureParts.forEach((part,index)=>{
  const card=document.createElement('article')
  card.className='nomenclature-part'
  const heading=document.createElement('div')
  heading.className='nomenclature-part-heading'
  const number=document.createElement('strong')
  number.textContent='Campo '+(index+1)
  heading.append(number)
  const removePart=document.createElement('button')
  removePart.type='button';removePart.className='nomenclature-remove';removePart.textContent='Remover campo'
  removePart.onclick=()=>{draftNomenclatureParts=draftNomenclatureParts.filter(item=>item.id!==part.id);renderNomenclatureBuilder()}
  heading.append(removePart)
  const nameLabel=document.createElement('label')
  nameLabel.textContent='Nome do campo'
  const nameInput=document.createElement('input')
  nameInput.type='text';nameInput.maxLength=60;nameInput.placeholder='Ex.: Setor';nameInput.value=part.name
  nameInput.setAttribute('aria-label','Nome do campo '+(index+1))
  nameInput.oninput=()=>{part.name=nameInput.value}
  nameLabel.append(nameInput);card.append(heading,nameLabel)
  const optionsTitle=document.createElement('div')
  optionsTitle.className='nomenclature-options-title'
  optionsTitle.textContent='Opções para selecionar'
  card.append(optionsTitle)
  const elements=document.createElement('div')
  elements.className='nomenclature-elements'
  part.elements.forEach((element,elementIndex)=>{
   const row=document.createElement('div')
   row.className='nomenclature-element'
   const input=document.createElement('input')
   input.type='text';input.maxLength=80;input.placeholder='Ex.: Financeiro';input.value=element.value
   input.setAttribute('aria-label','Opção '+(elementIndex+1)+' do campo '+(part.name||index+1))
   input.oninput=()=>{element.value=input.value}
   const remove=document.createElement('button')
   remove.type='button';remove.className='nomenclature-remove';remove.textContent='Remover'
   remove.setAttribute('aria-label','Remover opção '+(elementIndex+1))
   remove.onclick=()=>{part.elements=part.elements.filter(item=>item.id!==element.id);renderNomenclatureBuilder()}
   row.append(input,remove);elements.append(row)
  })
  const addElement=document.createElement('button')
  addElement.type='button';addElement.className='nomenclature-add-element';addElement.textContent='+ Adicionar opção'
  addElement.onclick=()=>{part.elements.push({id:createNomenclatureId(),value:''});renderNomenclatureBuilder()}
  card.append(elements,addElement)
  container.append(card)
 })
}
function renderNomenclatureFields(){
 const container=$('nomenclatureFields')
 container.replaceChildren()
 $('nomenclatureSelectionPanel').hidden=nomenclatureParts.length===0
 nomenclatureParts.forEach((part,index)=>{
  const label=document.createElement('label')
  label.className='nomenclature-select-field'
  const caption=document.createElement('span')
  caption.textContent=part.name
  const select=document.createElement('select')
  select.setAttribute('aria-label',part.name)
  const blank=document.createElement('option')
  blank.value='';blank.textContent='Não selecionar'
  select.append(blank)
  part.elements.forEach(element=>{
   const option=document.createElement('option')
   option.value=element.value
   option.textContent=element.value
   select.append(option)
  })
  const current=nomenclatureSelections[part.id]||''
  select.value=part.elements.some(element=>element.value===current)?current:''
  if(!select.value)delete nomenclatureSelections[part.id]
  select.onchange=()=>{
   if(select.value)nomenclatureSelections[part.id]=select.value
   else delete nomenclatureSelections[part.id]
   updateDocumentName()
  }
  label.append(caption,select)
  container.append(label)
 })
 updateDocumentName()
}
function openNomenclatureBuilder(){
 draftNomenclatureParts=cloneNomenclature(nomenclatureParts)
 renderNomenclatureBuilder()
 $('nomenclatureSelectionPanel').hidden=true
 $('nomenclaturePanel').hidden=false
 updateNomenclatureToggle()
}
function closeNomenclatureBuilder(){
 draftNomenclatureParts=cloneNomenclature(nomenclatureParts)
 $('nomenclaturePanel').hidden=true
 renderNomenclatureFields()
 updateNomenclatureToggle()
}
function saveNomenclature(){
 const cleaned=normalizeNomenclature(draftNomenclatureParts).map(part=>({
  id:part.id||createNomenclatureId(),
  name:part.name,
  elements:part.elements.map(element=>({id:element.id||createNomenclatureId(),value:element.value}))
 }))
 if(!cleaned.length){
  message('Para usar a nomenclatura, adicione ao menos um campo com nome e uma opção. A nomenclatura é opcional.')
  return
 }
 const previousSelections={...nomenclatureSelections}
 nomenclatureParts=cleaned
 try{
  localStorage.setItem(NOMENCLATURE_STORAGE_KEY,JSON.stringify(nomenclatureParts))
  message('Nomenclatura salva. Agora selecione os valores que deseja incluir no nome.')
 }catch{
  message('Nomenclatura aplicada nesta sessão, mas o navegador não permitiu salvá-la para próximas visitas.')
 }
 nomenclatureSelections={}
 for(const part of nomenclatureParts){
  const previous=previousSelections[part.id]
  if(previous&&part.elements.some(element=>element.value===previous))nomenclatureSelections[part.id]=previous
 }
 $('nomenclaturePanel').hidden=true
 renderNomenclatureFields()
 updateNomenclatureToggle()
}
$('toggleNomenclature').onclick=()=>{
 if(!$('nomenclaturePanel').hidden){closeNomenclatureBuilder();return}
 openNomenclatureBuilder()
}
$('editNomenclature').onclick=openNomenclatureBuilder
$('addNomenclaturePart').onclick=()=>{
 draftNomenclatureParts.push({id:createNomenclatureId(),name:'',elements:[{id:createNomenclatureId(),value:''}]})
 renderNomenclatureBuilder()
}
$('saveNomenclature').onclick=saveNomenclature
$('cancelNomenclature').onclick=closeNomenclatureBuilder
titleBase.addEventListener('input',()=>{titleBase.setCustomValidity('');updateDocumentName()})
$('includeToday').addEventListener('change',updateDocumentName)
$('nomenclaturePanel').hidden=true
renderNomenclatureBuilder()
renderNomenclatureFields()
updateNomenclatureToggle()
function preview(){
 const heading=$('docHeading');if(heading)heading.textContent=title.value||'Novo documento'
 const paper=$('paper');paper.replaceChildren()
 for(const l of t.value.split('\n')){
  const el=document.createElement(l.startsWith('# ')?'h1':l.startsWith('## ')?'h2':'div')
  el.textContent=fill(l.replace(/^##? /,''),v)||'\u00a0';paper.append(el)
 }
 $('hint').textContent='Prévia textual do documento. Exporte o resultado quando terminar.'
}
function render(){
 $('inputs').replaceChildren()
 const values=Object.create(null)
 for(const k of fields(t.value)){
  const label=document.createElement('label'),input=document.createElement('textarea')
  label.textContent=k.replaceAll('_',' ');label.htmlFor=input.id='field-'+k
  input.value=values[k]=Object.hasOwn(v,k)?v[k]:''
  input.rows=Math.min(7,Math.max(2,Math.ceil(input.value.length/50),input.value.split('\n').length))
  input.oninput=()=>{v[k]=input.value;preview()}
  $('inputs').append(label,input)
 }
 v=values;preview()
}
function mode(code){
 $('inputs').hidden=code;$('code').hidden=!code
 $('edit').classList.toggle('on',!code);$('source').classList.toggle('on',code)
}
let raw='',id='',originalId='',dirty=false
function scan(){
 raw=t.value;originalId=id;dirty=false
 const {template,edits}=detect(raw);t.value=template
 $('restore').hidden=!edits.length
 render()
 const n=fields(template).length
 $('found').textContent=n>40?'Mais de 40 campos. Reduza o modelo antes de gerar.':edits.length===1&&edits[0].key==='Conteúdo'?'Não encontramos lacunas. Criamos um campo de conteúdo para você.':n+' campo(s) identificado(s). Revise antes de preencher.'
}
$('restore').onclick=()=>{t.value=raw;id=originalId;dirty=true;$('restore').hidden=true;$('found').textContent='Modelo original restaurado.';preview()}
$('scan').onclick=()=>{if(dirty)scan();mode(false)}
$('edit').onclick=$('scan').onclick
$('source').onclick=()=>mode(true)
function load(text,name){
 t.value=text;v={};$('undo').hidden=true;scan();mode(!fields(t.value).length)
 $('templateStatus').textContent='Template carregado: '+name
}
load('# {{titulo}}\n\n## Conteúdo\n{{conteudo}}','Modelo inicial')
$('templateStatus').textContent='Modelo inicial carregado. Você pode substituí-lo por um arquivo do computador.'
function replace(){return !Object.values(v).some(Boolean)||confirm('Substituir o template e os campos atuais?')}
t.oninput=()=>{dirty=true;$('found').textContent='Volte aos campos para detectar alterações.';id='';$('undo').hidden=true;render()}
title.addEventListener('input',preview)

async function readLocalDocument(file){
 const ext=file.name.toLowerCase().split('.').pop()
 if(ext==='docx'){
  message('Lendo documento Word no navegador…')
  const mammoth=await import('https://cdn.jsdelivr.net/npm/mammoth@1.9.0/+esm')
  return (await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value
 }
 if(ext==='pdf'){
  message('Extraindo texto do PDF no navegador…')
  const pdfjs=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs'
  const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise,pages=[]
  for(let n=1;n<=pdf.numPages;n++){
   const page=await pdf.getPage(n),content=await page.getTextContent(),lines=[]
   let line='',lastY=null
   for(const item of content.items){
    if(!item.str)continue
    const y=item.transform?.[5]??0
    if(lastY!==null&&Math.abs(y-lastY)>3){lines.push(line.trim());line=''}
    line+=(line?' ':'')+item.str;lastY=y
   }
   if(line.trim())lines.push(line.trim())
   pages.push(lines.join('\n'))
  }
  return pages.join('\n\n')
 }
 if(ext==='html'||ext==='htm'){
  const parsed=new DOMParser().parseFromString(await file.text(),'text/html')
  parsed.querySelectorAll('script,style,noscript').forEach(el=>el.remove())
  return parsed.body.innerText||parsed.body.textContent||''
 }
 return file.text()
}
$('templateUpload').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 try{
  if(!replace())return
  const text=await readLocalDocument(file)
  if(!text.trim())throw Error('Não foi possível extrair texto deste arquivo. PDFs digitalizados precisam de OCR.')
  load(text,file.name.replace(/\.[^.]+$/,''))
  message('Template importado do computador. O arquivo original permanece local.')
 }catch(err){message(err.message||'Falha ao ler o template.')}
 finally{$('templateUpload').value=''}
}
function appendNotes(text,label){
 if(!text.trim())throw Error('Não foi encontrado texto nesse arquivo.')
 const existing=$('notes').value.trim()
 const combined=existing?(existing+'\n\n--- '+label+' ---\n'+text):text
 if(combined.length>20000)throw Error('O conteúdo ultrapassa 20 mil caracteres. Divida o material em arquivos menores.')
 $('notes').value=combined
 $('notesStatus').textContent=label+' adicionado às anotações. Revise o texto antes de enviar à IA.'
}
async function extractVideoAudio(file){
 const Ctx=window.AudioContext||window.webkitAudioContext
 if(!Ctx||!window.MediaRecorder)throw Error('Este navegador não oferece extração de áudio de vídeo. Envie o áudio separado.')
 const context=new Ctx(),video=document.createElement('video'),url=URL.createObjectURL(file)
 video.preload='auto';video.playsInline=true;video.src=url
 try{
  await new Promise((resolve,reject)=>{
   video.onloadedmetadata=resolve;video.onerror=()=>reject(Error('Não foi possível abrir o vídeo neste navegador.'))
  })
  if(!Number.isFinite(video.duration)||video.duration===0)throw Error('Não foi possível identificar a duração do vídeo.')
  const source=context.createMediaElementSource(video),destination=context.createMediaStreamDestination()
  source.connect(destination)
  const mime=MediaRecorder.isTypeSupported('audio/webm;codecs=opus')?'audio/webm;codecs=opus':'audio/webm'
  const recorder=new MediaRecorder(destination.stream,{mimeType:mime}),chunks=[]
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
  const recorded=new Promise(resolve=>{recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType||'audio/webm'}))})
  const ended=new Promise((resolve,reject)=>{video.onended=resolve;video.onerror=()=>reject(Error('Falha ao reproduzir o vídeo.'))})
  await context.resume();recorder.start(1000);await video.play();message('Extraindo a faixa de áudio do vídeo. Aguarde a reprodução terminar…')
  await ended
  recorder.stop()
  const blob=await recorded
  source.disconnect()
  if(!blob.size)throw Error('O vídeo não parece conter uma faixa de áudio.')
  return blob
 }finally{
  video.pause();video.removeAttribute('src');URL.revokeObjectURL(url)
  await context.close().catch(()=>{})
 }
}
async function transcribe(file,name){
 if(file.size>25*1024*1024)throw Error('O áudio ultrapassa 25 MB. Reduza ou divida o arquivo.')
 const form=new FormData();form.append('file',file,name)
 const response=await fetch('/transcribe',{method:'POST',body:form})
 const data=await response.json()
 if(response.status===401){location.replace('/?login=expired');throw Error('Sua sessão expirou.')}
 if(!response.ok)throw Error(data.error||'Não foi possível transcrever o arquivo.')
 me.left=data.left;status()
 return data.text
}
$('notesUpload').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 if(busy)return
 busy=true
 try{
  const ext=file.name.toLowerCase().split('.').pop()
  const isVideo=file.type.startsWith('video/')||['mp4','mov','m4v','mpeg'].includes(ext)
  if(!isVideo&&(['mp3','wav','m4a','aac','ogg','webm','mpga'].includes(ext)||file.type.startsWith('audio/'))){
   check();$('notesStatus').textContent='Enviando áudio para transcrição…'
   const text=await transcribe(file,file.name)
   appendNotes(text,'Transcrição de '+file.name)
   message('Áudio transcrito. Revise a transcrição e clique em Organizar e preencher.')
  }else if(isVideo){
   check();$('notesStatus').textContent='Preparando o áudio do vídeo…'
   const audio=await extractVideoAudio(file)
   const transcript=await transcribe(audio,file.name.replace(/\.[^.]+$/,'')+'.webm')
   appendNotes(transcript,'Transcrição do vídeo '+file.name)
   message('Áudio do vídeo transcrito. Revise o texto antes de preencher.')
  }else{
   const text=await readLocalDocument(file)
   appendNotes(text,'Conteúdo de '+file.name)
   message('Material adicionado às anotações. Você pode editar o texto antes de enviar.')
  }
 }catch(err){$('notesStatus').textContent='Não foi possível adicionar este material.';message(err.message||'Falha ao processar arquivo.')}
 finally{busy=false;$('notesUpload').value=''}
}
const payload=()=>({template:t.value,raw:dirty?t.value:raw,values:v,title:title.value,titleBase:titleBase.value,includeToday:$('includeToday').checked,nomenclatureSelections})
$('generate').onclick=guard(async()=>{
 if(dirty)scan()
 requireDocumentName()
 check()
 const notes=$('notes').value.trim()
 if(!notes&&!Object.values(v).some(x=>String(x||'').trim()))throw Error('As anotações são opcionais. Para preencher com IA, adicione material ou preencha ao menos um campo.')
 const original=JSON.stringify(payload())
 $('generate').disabled=true;message('Organizando as informações e preenchendo os campos…')
 const result=await api('ai',{...payload(),notes})
 me.left=result.left;status()
 if(original!==JSON.stringify(payload())&&!confirm('O documento mudou durante a geração. Aplicar as sugestões?'))return
 previous=v;v=result.values;render();mode(false);$('undo').hidden=false
 message('Preenchimento concluído. Confira os campos antes de salvar.')
})
$('undo').onclick=()=>{v=previous;render();$('undo').hidden=true;message('Geração desfeita.')}
$('pdf').onclick=()=>{if(dirty)scan();requireDocumentName();window.print()}
$('saveLocal').onclick=guard(async()=>{
 if(dirty)scan()
 requireDocumentName()
 const blob=new Blob([fill(t.value,v)],{type:'text/plain;charset=utf-8'}),a=document.createElement('a')
 a.download=safeDocumentFilename(title.value)+'.txt';a.href=URL.createObjectURL(blob);a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000);message('Arquivo de texto exportado.')
})
$('tex').onclick=()=>{
 if(dirty)scan()
 requireDocumentName()
 const a=document.createElement('a');a.download=safeDocumentFilename(title.value)+'.tex'
 a.href=URL.createObjectURL(new Blob([tex(t.value,v)],{type:'text/plain'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
status()
try{
 me=await api('me',null,15000);me.loaded=true;status()
 const saved=sessionStorage.getItem('draft')
 if(saved){const d=JSON.parse(saved);sessionStorage.removeItem('draft');load(d.raw??d.template,'Rascunho recuperado');titleBase.value=d.titleBase||'';$('includeToday').checked=Boolean(d.includeToday);nomenclatureSelections=d.nomenclatureSelections||{};renderNomenclatureFields();updateDocumentName();v=d.values||{};render();$('notes').value=d.notes||''}
 message(me.email?'Conta conectada. Adicione um template e, opcionalmente, anotações ou mídia.':'Entre com seu e-mail para usar o editor.')
}catch(e){me={loaded:true,email:null,ai:false,left:null};status();message(e.message)}

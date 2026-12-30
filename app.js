import {detect} from './detect.js'
import {extractDocxParagraphText} from './docx-material.js'
import {estimateDocxPageCapacity,calculateDocxPageBreakOffsets} from './docx-pagination.js'
import {fields,fill,headings as templateHeadings,safeImageFilename,sectionFields} from './model.js'
import {buildDocumentName,safeDocumentFilename,normalizeNomenclature} from './nomenclature.js'
const $=id=>document.getElementById(id),t=$('template'),title=$('title'),titleBase=$('titleBase'),info=$('info')
let v={},previous,me={loaded:false},busy=false
let aiReferenceFiles=[]
const AI_INLINE_MATERIAL_LIMIT=12000
const MAX_AI_REFERENCE_FILES=5
const MAX_AI_REFERENCE_FILE_BYTES=25*1024*1024
const MAX_AI_REFERENCE_TOTAL_BYTES=75*1024*1024
let fieldFormatting=Object.create(null)
const FIELD_FONT_FAMILIES=['Arial','Aptos','Calibri','Cambria','Cambria Math','Georgia','Times New Roman','Verdana','Garamond','Tahoma','Courier New']
const FIELD_FONT_STYLES=[
 {value:'normal',label:'Normal',bold:false,italic:false,underline:false},
 {value:'bold',label:'Negrito',bold:true,italic:false,underline:false},
 {value:'italic',label:'Itálico',bold:false,italic:true,underline:false},
 {value:'bold-italic',label:'Negrito e itálico',bold:true,italic:true,underline:false},
 {value:'underline',label:'Sublinhado',bold:false,italic:false,underline:true},
 {value:'bold-underline',label:'Negrito e sublinhado',bold:true,italic:false,underline:true},
 {value:'italic-underline',label:'Itálico e sublinhado',bold:false,italic:true,underline:true},
 {value:'bold-italic-underline',label:'Negrito, itálico e sublinhado',bold:true,italic:true,underline:true}
]
const FIELD_FONT_SIZES=[8,9,10,11,12,14,16,18,20,22,24,26,28,32,36,48]
const EQUATION_PRESETS=[
 {group:'Matemática',items:[
  {label:'Equação do 2º grau',value:'x = (−b ± √(b² − 4ac)) / (2a)'},
  {label:'Teorema de Pitágoras',value:'a² + b² = c²'},
  {label:'Porcentagem',value:'P = (p / 100) × V'},
  {label:'Regra de três',value:'x = (b × c) / a'},
  {label:'Média aritmética',value:'x̄ = (x₁ + x₂ + ⋯ + xₙ) / n'},
  {label:'Probabilidade',value:'P(A) = n(A) / n(Ω)'}
 ]},
 {group:'Geometria',items:[
  {label:'Área do círculo',value:'A = π × r²'},
  {label:'Comprimento da circunferência',value:'C = 2 × π × r'},
  {label:'Volume do cilindro',value:'V = π × r² × h'}
 ]},
 {group:'Física',items:[
  {label:'Velocidade média',value:'vₘ = Δs / Δt'},
  {label:'Segunda lei de Newton',value:'F = m × a'},
  {label:'Densidade',value:'ρ = m / V'},
  {label:'Trabalho mecânico',value:'W = F × d × cos(θ)'},
  {label:'Lei de Ohm',value:'V = R × I'},
  {label:'Potência elétrica',value:'P = V × I'}
 ]},
 {group:'Finanças',items:[
  {label:'Juros simples',value:'J = C × i × t'},
  {label:'Montante com juros compostos',value:'M = C × (1 + i)ᵗ'}
 ]}
]
let documentImages=[]
let structuredSections=[]
let docxTemplateState=null
let docxInsertions=[]
let pendingDocxElementType=null
let editingDocxInsertionId=null
let pendingTableRows=[]
let docxPageBreaks=0
let previewPageIndex=0
let previewZoom=1.15
let previewRenderVersion=0
let previewDebounceTimer=null
const previewStagingNodes=new Set()
let documentFont='Arial'
let documentMargins={top:2.5,right:2.5,bottom:2.5,left:2.5}
let documentPage={width:11906,height:16838}
let documentLayoutSource='Margens padrão do editor'
let templateLoaded=false
const DOCUMENT_PAGE_SIZES={
 a4:{label:'A4',width:11906,height:16838},
 letter:{label:'Carta',width:12240,height:15840},
 legal:{label:'Ofício',width:12240,height:20160},
 a5:{label:'A5',width:8391,height:11906},
 a3:{label:'A3',width:16838,height:23811}
}
function cmFromTwips(value,fallback=2.54){
 const number=Number(value)
 return Number.isFinite(number)&&number>=0?Math.max(0,Math.min(20,number/567)):fallback
}
function applyDocumentFormatting(){
 const safeFont=documentFont.replace(/["\\]/g,'')
 document.documentElement.style.setProperty('--document-font','"'+safeFont+'"')
 const paper=$('paper')
 if(paper)paper.style.fontFamily='"'+safeFont+'", sans-serif'
 const style=$('documentPrintStyle')
 if(style){
  const width=Math.max(1,Number(documentPage.width)||11906)/1440
  const height=Math.max(1,Number(documentPage.height)||16838)/1440
  style.textContent='@page{size:'+width+'in '+height+'in;margin:0}'
 }
 const status=$('layoutStatus')
 const pageName=Object.values(DOCUMENT_PAGE_SIZES).find(size=>Math.min(size.width,size.height)===Math.min(documentPage.width,documentPage.height)&&Math.max(size.width,size.height)===Math.max(documentPage.width,documentPage.height))?.label||'Personalizado'
 const orientation=documentPage.width>=documentPage.height?'Paisagem':'Retrato'
 if(status)status.textContent=pageName+' · '+orientation+' · '+documentLayoutSource+': superior '+documentMargins.top.toFixed(1)+' cm · direita '+documentMargins.right.toFixed(1)+' cm · inferior '+documentMargins.bottom.toFixed(1)+' cm · esquerda '+documentMargins.left.toFixed(1)+' cm.'
}
function syncDocumentLayoutControls(){
 const pageSize=$('documentPageSize'),orientation=$('documentOrientation')
 if(pageSize){
  const match=Object.entries(DOCUMENT_PAGE_SIZES).find(([,size])=>Math.min(size.width,size.height)===Math.min(documentPage.width,documentPage.height)&&Math.max(size.width,size.height)===Math.max(documentPage.width,documentPage.height))
  pageSize.value=match?.[0]||'custom'
 }
 if(orientation)orientation.value=documentPage.width>=documentPage.height?'landscape':'portrait'
 ;[['marginTop','top'],['marginRight','right'],['marginBottom','bottom'],['marginLeft','left']].forEach(([id,side])=>{
  const input=$(id);if(input)input.value=String(Number(documentMargins[side].toFixed(1)))
 })
}
function updateDocumentLayoutFromControls(){
 const selectedSize=DOCUMENT_PAGE_SIZES[$('documentPageSize').value]
 let width=selectedSize?.width||Number(documentPage.width)||11906
 let height=selectedSize?.height||Number(documentPage.height)||16838
 const orientation=$('documentOrientation').value
 if((width>=height)!==(orientation==='landscape'))[width,height]=[height,width]
 documentPage={width,height}
 const readMargin=id=>{
  const value=Number($(id).value)
  return Number.isFinite(value)?Math.max(0,Math.min(20,value)):2.5
 }
 documentMargins={
  top:readMargin('marginTop'),right:readMargin('marginRight'),
  bottom:readMargin('marginBottom'),left:readMargin('marginLeft')
 }
 documentLayoutSource='Configurações do documento'
 syncDocumentLayoutControls()
 applyDocumentFormatting()
 preview()
}
function setDocumentLayout(layout){
 documentFont='Arial'
 documentMargins={top:2.5,right:2.5,bottom:2.5,left:2.5}
 documentPage={width:11906,height:16838}
 documentLayoutSource='Margens padrão do editor'
 const source=layout||{}
 if(source.font)documentFont=String(source.font).trim().slice(0,60)
 if(source.margins){
  const marginValue=value=>Number.isFinite(Number(value))?Math.max(0,Math.min(20,Number(value))):2.5
  documentMargins={
   top:marginValue(source.margins.top),
   right:marginValue(source.margins.right),
   bottom:marginValue(source.margins.bottom),
   left:marginValue(source.margins.left)
  }
 }
 if(source.page&&Number(source.page.width)>0&&Number(source.page.height)>0){
  documentPage={width:Number(source.page.width),height:Number(source.page.height)}
 }
 documentLayoutSource=source.source||'Margens padrão do editor'
 const select=$('documentFont')
 if(select&&documentFont){
  if(!Array.from(select.options).some(option=>option.value===documentFont)){
   const option=document.createElement('option');option.value=documentFont;option.textContent=documentFont+' (do modelo)';select.append(option)
  }
  select.value=documentFont
 }
 syncDocumentLayoutControls()
 applyDocumentFormatting()
}
function message(m){info.textContent=String(m??'')}
function fileExtension(file){
 const name=typeof file?.name==='string'?file.name:''
 const dot=name.lastIndexOf('.')
 return dot>=0?name.slice(dot+1).toLowerCase():''
}
function renderAiReferenceFiles(){
 const list=$('aiAttachmentList')
 if(!list)return
 list.replaceChildren()
 aiReferenceFiles.forEach((file,index)=>{
  const row=document.createElement('div')
  row.className='ai-attachment-item'
  const label=document.createElement('span')
  const size=file.size>=1024*1024?(file.size/1024/1024).toFixed(1)+' MB':Math.max(1,Math.round(file.size/1024))+' KB'
  label.textContent=file.name+' · '+size
  const remove=document.createElement('button')
  remove.type='button'
  remove.textContent='Remover'
  remove.setAttribute('aria-label','Remover '+file.name)
  remove.onclick=()=>{aiReferenceFiles.splice(index,1);renderAiReferenceFiles()}
  row.append(label,remove)
  list.append(row)
 })
 list.hidden=aiReferenceFiles.length===0
}
function addAiReferenceFile(file){
 if(aiReferenceFiles.some(item=>item.name===file.name&&item.size===file.size))return
 if(aiReferenceFiles.length>=MAX_AI_REFERENCE_FILES)throw Error('Você pode anexar até 5 documentos de referência.')
 if(!file.size)throw Error('O arquivo está vazio.')
 if(file.size>MAX_AI_REFERENCE_FILE_BYTES)throw Error('Cada documento de referência pode ter até 25 MB.')
 const total=aiReferenceFiles.reduce((sum,item)=>sum+item.size,0)+file.size
 if(total>MAX_AI_REFERENCE_TOTAL_BYTES)throw Error('Os anexos podem somar até 75 MB por solicitação.')
 aiReferenceFiles.push(file)
 renderAiReferenceFiles()
}
function applyFieldFormatToElement(target,format={}){
 if(!target)return
 target.style.fontFamily='"'+(FIELD_FONT_FAMILIES.includes(format.family)?format.family:documentFont)+'",sans-serif'
 const style=FIELD_FONT_STYLES.find(item=>item.value===format.style)
 target.style.fontWeight=style?(style.bold?'700':'400'):''
 target.style.fontStyle=style?(style.italic?'italic':'normal'):''
 target.style.textDecoration=style?(style.underline?'underline':'none'):''
 target.style.fontSize=format.size?Number(format.size)+'pt':''
}
function updateFieldFormat(fieldKey,property,value,targets=[]){
 const format={...(fieldFormatting[fieldKey]||{})}
 if(value)format[property]=value
 else delete format[property]
 if(Object.keys(format).length)fieldFormatting[fieldKey]=format
 else delete fieldFormatting[fieldKey]
 targets.filter(Boolean).forEach(target=>applyFieldFormatToElement(target,format))
 preview()
}
function createFieldTools(fieldKey,{targets=[],textarea=null,onValueChange=null,allowEquations=true}={}){
 const toolbar=document.createElement('div')
 toolbar.className='field-tools'+(allowEquations&&textarea?'':' field-tools-font-only')
 const format=fieldFormatting[fieldKey]||{}
 const fontLabel=document.createElement('label')
 fontLabel.textContent='Tipo de fonte'
 const fontSelect=document.createElement('select')
 fontSelect.setAttribute('aria-label','Tipo de fonte')
 const original=document.createElement('option')
 original.value='';original.textContent='Padrão do documento';fontSelect.append(original)
 FIELD_FONT_FAMILIES.forEach(font=>{
  const option=document.createElement('option')
  option.value=font;option.textContent=font;fontSelect.append(option)
 })
 fontSelect.value=format.family||''
 fontSelect.onchange=()=>updateFieldFormat(fieldKey,'family',fontSelect.value,targets)
 fontLabel.append(fontSelect)
 const styleLabel=document.createElement('label')
 styleLabel.textContent='Estilo'
 const styleSelect=document.createElement('select')
 styleSelect.setAttribute('aria-label','Estilo da fonte')
 const defaultStyle=document.createElement('option')
 defaultStyle.value='';defaultStyle.textContent='Padrão do documento';styleSelect.append(defaultStyle)
 FIELD_FONT_STYLES.forEach(style=>{
  const option=document.createElement('option')
  option.value=style.value;option.textContent=style.label;styleSelect.append(option)
 })
 styleSelect.value=format.style||''
 styleSelect.onchange=()=>updateFieldFormat(fieldKey,'style',styleSelect.value,targets)
 styleLabel.append(styleSelect)
 const sizeLabel=document.createElement('label')
 sizeLabel.textContent='Tamanho'
 const sizeSelect=document.createElement('select')
 sizeSelect.setAttribute('aria-label','Tamanho da fonte em pontos')
 const defaultSize=document.createElement('option')
 defaultSize.value='';defaultSize.textContent='Padrão do documento';sizeSelect.append(defaultSize)
 FIELD_FONT_SIZES.forEach(size=>{
  const option=document.createElement('option')
  option.value=String(size);option.textContent=size+' pt';sizeSelect.append(option)
 })
 sizeSelect.value=format.size?String(format.size):''
 sizeSelect.onchange=()=>updateFieldFormat(fieldKey,'size',sizeSelect.value,targets)
 sizeLabel.append(sizeSelect)
 targets.filter(Boolean).forEach(target=>applyFieldFormatToElement(target,format))
 toolbar.append(fontLabel,styleLabel,sizeLabel)
 if(allowEquations&&textarea){
  const equationLabel=document.createElement('label')
  equationLabel.textContent='Equações prontas'
  const equationSelect=document.createElement('select')
  equationSelect.setAttribute('aria-label','Escolher equação pronta')
  const placeholder=document.createElement('option')
  placeholder.value='';placeholder.textContent='Escolha uma equação…';equationSelect.append(placeholder)
  EQUATION_PRESETS.forEach(group=>{
   const optgroup=document.createElement('optgroup');optgroup.label=group.group
   group.items.forEach(equation=>{
    const option=document.createElement('option')
    option.value=equation.value;option.textContent=equation.label;optgroup.append(option)
   })
   equationSelect.append(optgroup)
  })
  const insert=document.createElement('button')
  insert.type='button';insert.className='field-equation-insert';insert.textContent='Inserir equação'
  insert.disabled=true
  equationSelect.onchange=()=>{insert.disabled=!equationSelect.value}
  insert.onclick=()=>{
   const formula=equationSelect.value
   if(!formula)return
   const value=String(textarea.value||'')
   const start=Number.isInteger(textarea.selectionStart)?textarea.selectionStart:value.length
   const end=Number.isInteger(textarea.selectionEnd)?textarea.selectionEnd:start
   const before=value.slice(0,start),after=value.slice(end)
   const prefix=before&&!before.endsWith('\n')?'\n':''
   const suffix=after&&!after.startsWith('\n')?'\n':''
   const next=before+prefix+formula+suffix+after
   const cursor=(before+prefix+formula).length
   textarea.value=next
   if(onValueChange)onValueChange(next)
   textarea.focus();textarea.setSelectionRange(cursor,cursor)
   equationSelect.value='';insert.disabled=true
   message('Equação adicionada ao campo. Você ainda pode editar a fórmula.')
  }
  equationLabel.append(equationSelect)
  toolbar.append(equationLabel,insert)
 }
 return toolbar
}
async function api(path,b,timeoutMs=0){
 const isFormData=typeof FormData!=='undefined'&&b instanceof FormData
 const r=await fetch('/'+path,{
  ...(b?{method:'POST',...(isFormData?{}:{headers:{'Content-Type':'application/json'}}),body:isFormData?b:JSON.stringify(b)}:{}),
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
 try{await fn()}catch(e){console.error('BuroKratos editor action failed',e);message(e?.message||'Não foi possível concluir a ação.')}finally{busy=false;$('generate').disabled=me.left===0||!me.ai}}
}
function status(){
 const greeting=$('accountGreeting')
 const firstName=String(me.name||'').trim().split(/\s+/)[0]
 greeting.textContent='Olá, '+(firstName||'usuário')
 const balance=$('orbBalance')
 balance.replaceChildren()
 if(me.email&&Number.isInteger(me.left)){
  const coin=document.createElement('span')
  coin.className='orb-coin'
  coin.setAttribute('aria-hidden','true')
  coin.textContent='Ω'
  const label=document.createElement('span')
  label.textContent=me.left+' '+(me.left===1?'orb':'orbs')
  balance.append(coin,label)
 }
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
 document.title=(title.value||'Novo documento')+' — BuroKratos'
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
 $('toggleNomenclature').textContent=open?'Fechar configuração':(nomenclatureParts.length?'Editar nomenclatura':'Criar nomenclatura')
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
renderImageManager()
$('documentFont').addEventListener('change',()=>{
 documentFont=$('documentFont').value
 applyDocumentFormatting();preview()
})
;['documentPageSize','documentOrientation','marginTop','marginRight','marginBottom','marginLeft'].forEach(id=>{
 $(id).addEventListener('change',updateDocumentLayoutFromControls)
})
$('includeContents').addEventListener('change',preview)
setDocumentLayout(null)
updateNomenclatureToggle()
function addImageOption(select,value,label){
 const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option)
}
function currentHeadings(){
 const deletedLines=new Set(structuredSections.filter(section=>section.deleted).map(section=>section.headingLineIndex))
 return templateHeadings(t.value).filter(heading=>!deletedLines.has(heading.lineIndex))
}
function populateDocxAnchorOptions(select,value='end'){
 select.replaceChildren()
 addImageOption(select,'start','Início do documento')
 currentHeadings().forEach(heading=>{
  const label=heading.field?String(v[heading.field]||heading.text):heading.text
  addImageOption(select,heading.id,'Depois de: '+label)
 })
 addImageOption(select,'end','Final do documento')
 select.value=Array.from(select.options).some(option=>option.value===value)?value:'end'
}
function renderDocxElementManager(){
 const list=$('docxElementList');if(!list)return
 list.replaceChildren()
 const items=docxInsertions.filter(item=>item.type==='table'||item.type==='box')
 if(!items.length){
  const empty=document.createElement('p');empty.className='docx-element-status';empty.textContent='Nenhuma tabela ou quadro inserido ainda.'
  list.append(empty);return
 }
 items.forEach((item,index)=>{
  const card=document.createElement('article');card.className='docx-element-card'
  const head=document.createElement('div');head.className='docx-element-card-head'
  const name=document.createElement('strong');name.textContent=(item.type==='table'?'Tabela aberta':'Quadro fechado')+' '+(index+1)
  const summary=document.createElement('small')
  summary.textContent=item.type==='table'?(item.rows?.length||0)+' linhas · '+(item.rows?.[0]?.length||0)+' colunas':String(item.text||'').slice(0,90)
  head.append(name,summary);card.append(head)
  const controls=document.createElement('div');controls.className='docx-element-card-controls'
  const anchorLabel=document.createElement('label');anchorLabel.textContent='Posição no documento'
  const anchor=document.createElement('select');populateDocxAnchorOptions(anchor,item.anchor||'end')
  anchor.onchange=()=>{
   item.anchor=anchor.value;pageMode.disabled=anchor.value==='start'
   if(pageMode.disabled){item.newPage=false;pageMode.value='flow'}
   preview()
  }
  anchorLabel.append(anchor)
  const pageLabel=document.createElement('label');pageLabel.textContent='Página'
  const pageMode=document.createElement('select')
  addImageOption(pageMode,'flow','Fluxo automático')
  addImageOption(pageMode,'new','Iniciar em nova página')
  pageMode.value=item.newPage?'new':'flow'
  pageMode.disabled=anchor.value==='start'
  if(pageMode.disabled){item.newPage=false;pageMode.value='flow'}
  pageMode.onchange=()=>{item.newPage=pageMode.value==='new';preview()}
  pageLabel.append(pageMode)
  const widthLabel=document.createElement('label');widthLabel.textContent='Largura'
  const width=document.createElement('select')
  for(const option of [['40','40%'],['60','60%'],['80','80%'],['100','100% da área útil']])addImageOption(width,option[0],option[1])
  width.value=String(item.width||100)
  width.onchange=()=>{item.width=Number(width.value);preview()}
  widthLabel.append(width)
  controls.append(anchorLabel,pageLabel,widthLabel);card.append(controls)
  const actions=document.createElement('div');actions.className='docx-element-card-actions'
  const edit=document.createElement('button');edit.type='button';edit.textContent='Editar conteúdo'
  edit.onclick=()=>openDocxElementBuilder(item.type,item)
  const remove=document.createElement('button');remove.type='button';remove.textContent='Remover'
  remove.onclick=()=>{
   docxInsertions=docxInsertions.filter(entry=>entry.id!==item.id)
   renderDocxElementManager();preview()
  }
  actions.append(edit,remove);card.append(actions);list.append(card)
 })
}
function renderImageManager(){
 const list=$('imageList');if(!list)return
 list.replaceChildren()
 const hs=currentHeadings()
 $('imageStatus').textContent=documentImages.length
  ?documentImages.length+' imagem(ns) adicionada(s). Elas ficam no dispositivo e não são enviadas à IA.'
  :hs.length
   ?hs.length+' título(s) detectado(s). Adicione imagens e escolha em qual seção cada uma deve aparecer.'
   :'Nenhum título detectado ainda. Você também pode posicionar imagens no início ou no final do documento.'
 documentImages.forEach((image,index)=>{
  const card=document.createElement('article');card.className='image-item'
  const thumbnail=document.createElement('img');thumbnail.className='image-thumbnail';thumbnail.src=image.url;thumbnail.alt=''
  const details=document.createElement('div');details.className='image-details'
  const name=document.createElement('strong');name.textContent=image.filename
  const hint=document.createElement('small');hint.textContent='Imagem '+(index+1)
  details.append(name,hint)
  const remove=document.createElement('button');remove.type='button';remove.className='image-remove';remove.textContent='Remover'
  remove.setAttribute('aria-label','Remover imagem '+image.filename)
  remove.onclick=()=>{
   URL.revokeObjectURL(image.url)
   documentImages=documentImages.filter(item=>item.id!==image.id)
   renderImageManager();preview()
  }
  const replace=document.createElement('button');replace.type='button';replace.className='image-replace';replace.textContent='Trocar imagem'
  const picker=document.createElement('input');picker.type='file';picker.accept='image/png,image/jpeg';picker.hidden=true
  replace.onclick=()=>picker.click()
  picker.onchange=()=>{
   const file=picker.files?.[0];picker.value=''
   if(!file)return
   if(!['image/png','image/jpeg'].includes(file.type)){message('Use uma imagem PNG ou JPG.');return}
   if(file.size>10*1024*1024){message('Cada imagem deve ter no máximo 10 MB.');return}
   URL.revokeObjectURL(image.url)
   image.file=file;image.filename=safeImageFilename(file.name);image.url=URL.createObjectURL(file)
   renderImageManager();preview();message('Imagem substituída. As opções de posição, tamanho e alinhamento foram mantidas.')
  }
  const actions=document.createElement('div');actions.className='image-item-actions';actions.append(replace,remove,picker)
  const top=document.createElement('div');top.className='image-item-top';top.append(thumbnail,details,actions)
  const controls=document.createElement('div');controls.className='image-controls'
  const positionLabel=document.createElement('label');positionLabel.textContent='Posição no documento'
  const position=document.createElement('select')
  addImageOption(position,'start','Início do documento')
  hs.forEach(h=>addImageOption(position,h.id,'Depois de: '+(h.field?String(v[h.field]||h.text):h.text)))
  addImageOption(position,'end','Final do documento')
  position.value=hs.some(h=>h.id===image.anchor)||image.anchor==='start'||image.anchor==='end'?image.anchor:'end'
  image.anchor=position.value
  const pageLabel=document.createElement('label');pageLabel.textContent='Página'
  const pageMode=document.createElement('select')
  addImageOption(pageMode,'flow','Fluxo automático')
  addImageOption(pageMode,'new','Iniciar em nova página')
  pageMode.value=image.newPage?'new':'flow'
  const syncImagePageMode=()=>{
   pageMode.disabled=position.value==='start'
   if(pageMode.disabled){image.newPage=false;pageMode.value='flow'}
  }
  position.onchange=()=>{image.anchor=position.value;syncImagePageMode();preview()}
  pageMode.onchange=()=>{image.newPage=pageMode.value==='new';preview()}
  syncImagePageMode()
  pageLabel.append(pageMode)
  const alignmentLabel=document.createElement('label');alignmentLabel.textContent='Alinhamento'
  const alignment=document.createElement('select')
  addImageOption(alignment,'left','Esquerda')
  addImageOption(alignment,'center','Centralizada')
  addImageOption(alignment,'right','Direita')
  alignment.value=image.alignment||'center'
  alignment.onchange=()=>{image.alignment=alignment.value;preview()}
  alignmentLabel.append(alignment)
  const widthLabel=document.createElement('label');widthLabel.textContent='Largura'
  const width=document.createElement('select')
  addImageOption(width,'30','Pequena · 30%')
  addImageOption(width,'50','Média · 50%')
  addImageOption(width,'70','Grande · 70%')
  addImageOption(width,'90','Muito grande · 90%')
  addImageOption(width,'100','Largura total')
  width.value=String(image.width||70)
  width.onchange=()=>{image.width=Number(width.value);preview()}
  widthLabel.append(width)
  controls.append(positionLabel,pageLabel,alignmentLabel,widthLabel)
  card.append(top,controls);list.append(card)
 })
}
function appendImagePreview(paper,image){
 const figure=document.createElement('figure');figure.className='paper-image align-'+(image.alignment||'center')
 figure.style.width=Math.max(10,Math.min(100,Number(image.width)||70))+'%'
 const img=document.createElement('img');img.src=image.url;img.alt=image.filename
 const caption=document.createElement('figcaption');caption.textContent=image.filename
 figure.append(img,caption)
 if(paper)paper.append(figure)
 return figure
}
function createContentsPreview(){
 const hs=templateHeadings(t.value)
 if(!$('includeContents')?.checked||!hs.length)return []
 const heading=document.createElement('h2');heading.className='paper-toc-heading';heading.textContent='Sumário'
 const items=[heading]
 hs.forEach(item=>{
  const row=document.createElement('p');row.className='paper-toc-entry paper-toc-level-'+item.level
  row.textContent=String(item.field?(v[item.field]||'[INFORMAR]'):item.text)
  items.push(row)
 })
 return items
}
function createAutoPreviewPage(pageNumber){
 const pageWidth=Math.max(1,Number(documentPage.width)||11906)/15
 const pageHeight=Math.max(1,Number(documentPage.height)||16838)/15
 const cmToPx=value=>Math.max(0,Math.min(20,Number(value)||0))*96/2.54
 const page=document.createElement('article')
 page.className='paper paper-auto-page'
 page.setAttribute('aria-label','Página '+pageNumber)
 page.style.width=pageWidth+'px'
 page.style.maxWidth='none'
 page.style.height=pageHeight+'px'
 page.style.minHeight=pageHeight+'px'
 page.style.margin='0'
 page.style.boxSizing='border-box'
 const pagePadding=[documentMargins.top,documentMargins.right,documentMargins.bottom,documentMargins.left].map(cmToPx)
 page.style.padding=pagePadding.map(value=>value+'px').join(' ')
 ;['top','right','bottom','left'].forEach((side,index)=>page.style.setProperty('--page-padding-'+side,pagePadding[index]+'px'))
 page.style.fontFamily='"'+documentFont.replace(/["\\]/g,'')+'",sans-serif'
 const content=document.createElement('div')
 content.className='paper-auto-page-content'
 page.append(content)
 return {page,content}
}
async function paginatePreviewBlocks(blocks,version){
 const images=blocks.flatMap(block=>Array.from(block?.querySelectorAll?.('img')||[]))
 await Promise.all(images.map(img=>{
  if(typeof img.decode==='function')return img.decode().catch(()=>{})
  if(img.complete)return Promise.resolve()
  return new Promise(resolve=>{
   img.addEventListener('load',resolve,{once:true})
   img.addEventListener('error',resolve,{once:true})
  })
 }))
 if(version!==previewRenderVersion)return
 const paper=$('paper'),pages=[]
 let current=null
 const addPage=()=>{
  const created=createAutoPreviewPage(pages.length+1)
  pages.push(created.page);paper.append(created.page);current=created.content
  return current
 }
 const fits=content=>content.scrollHeight<=content.clientHeight+1
 const isTextBlock=node=>node?.nodeType===1&&(/^(?:DIV|H[1-6])$/.test(node.tagName))&&!node.children.length
 const appendSplitText=(block)=>{
  let remaining=String(block.textContent||'')
  while(remaining.length){
   const whitespace=[...remaining.matchAll(/\s+/g)].map(match=>match.index+match[0].length)
   const boundaries=[...new Set((whitespace.length?whitespace:[...Array(remaining.length)].map((_,index)=>index+1)).concat(remaining.length))].sort((a,b)=>a-b)
   let low=0,high=boundaries.length,best=0
   const fitsPrefix=end=>{
    const probe=block.cloneNode(false);probe.textContent=remaining.slice(0,end)
    current.append(probe);const result=fits(current);probe.remove()
    return result
   }
   while(low<high){
    const middle=Math.floor((low+high)/2),end=boundaries[middle]
    if(fitsPrefix(end)){best=end;low=middle+1}else high=middle
   }
   if(!best&&current.childElementCount){addPage();continue}
   if(!best)best=1
   const part=block.cloneNode(false);part.textContent=remaining.slice(0,best);current.append(part)
   remaining=remaining.slice(best)
   if(remaining.length)addPage()
  }
 }
 addPage()
 for(const block of blocks){
  if(!block)continue
  current.append(block)
  if(fits(current))continue
  current.removeChild(block)
  if(current.childElementCount){
   addPage();current.append(block)
   if(fits(current))continue
   current.removeChild(block)
  }
  if(isTextBlock(block))appendSplitText(block)
  else current.append(block)
 }
 if(!pages.length)addPage()
 paper.classList.add('paper-pages')
 paper.replaceChildren(...pages)
 const total=pages.length
 previewPageIndex=Math.max(0,Math.min(total-1,previewPageIndex))
 const select=$('previewPage');select.replaceChildren()
 pages.forEach((page,index)=>{
  const option=document.createElement('option');option.value=String(index);option.textContent=String(index+1);select.append(option)
  page.hidden=index!==previewPageIndex
 })
 select.value=String(previewPageIndex)
 $('previewPagination').hidden=false
 $('pageCount').textContent='de '+total
 $('previousPage').disabled=previewPageIndex===0
 $('nextPage').disabled=previewPageIndex>=total-1
 $('addPage').hidden=true
 fitVisibleDocxPage()
}
function preview(){
 const heading=$('docHeading');if(heading)heading.textContent=title.value||'Novo documento'
 if(docxTemplateState){
  if(previewDebounceTimer)clearTimeout(previewDebounceTimer)
  const version=++previewRenderVersion
  previewStagingNodes.forEach(node=>node.remove());previewStagingNodes.clear()
  const frame=$('paper').closest('.paper-frame'),paper=$('paper')
  paper.closest('.workspace')?.classList.add('docx-preview-workspace')
  $('previewPagination').hidden=false
  $('addPage').hidden=false
  paper.classList.remove('paper-pages')
  paper.classList.add('docx-preview');frame.classList.add('docx-preview-frame')
  previewDebounceTimer=setTimeout(()=>{
   previewDebounceTimer=null
   renderOriginalDocxPreview(version)
  },240)
  return
 }
 if(previewDebounceTimer){clearTimeout(previewDebounceTimer);previewDebounceTimer=null}
 const version=++previewRenderVersion
 previewStagingNodes.forEach(node=>node.remove());previewStagingNodes.clear()
 const paper=$('paper');paper.replaceChildren();paper.classList.remove('paper-pages')
 paper.closest('.workspace')?.classList.remove('docx-preview-workspace')
 paper.closest('.paper-frame')?.classList.remove('docx-preview-frame')
 paper.classList.remove('docx-preview')
 const sourceText=structuredSections.length?buildStructuredTemplate(true):t.value
 const lines=String(sourceText??'').split('\n'),hs=templateHeadings(sourceText),byLine=new Map(hs.map(h=>[h.lineIndex,h]))
 const activeSections=structuredSections.filter(section=>!section.deleted)
 const sectionByHeadingLine=new Map()
 if(structuredSections.length){
  hs.forEach((heading,index)=>{
   const section=activeSections[index]
   if(section){
    heading.id=section.headingId||'heading-'+section.headingLineIndex
    sectionByHeadingLine.set(heading.lineIndex,section)
   }
  })
 }
 const blocks=[]
 const appendImages=anchor=>documentImages.filter(image=>image.anchor===anchor).forEach(image=>blocks.push(appendImagePreview(null,image)))
 appendImages('start')
 let activeHeading=null,activeFontKey=null,tocInserted=false
 const contents=createContentsPreview()
 lines.forEach((line,index)=>{
  const current=byLine.get(index)
  if(current&&activeHeading)appendImages(activeHeading.id)
  if(current){
   activeHeading=current
   const mappedSection=sectionByHeadingLine.get(index)
   activeFontKey=mappedSection?.key||current.field||null
  }
  const match=line.match(/^(#{1,6})\s+(.*)$/)
  const placeholderField=!match?line.match(/\{\{([^{}]+)\}\}/)?.[1]:null
  const fontKey=placeholderField||activeFontKey
  const format=fontKey?fieldFormatting[fontKey]||{}:{}
  const el=document.createElement(match?'h'+match[1].length:'div')
  applyFieldFormatToElement(el,format)
  el.textContent=fill(match?match[2]:line,v)||'\u00a0';blocks.push(el)
  if(contents.length&&!tocInserted&&match&&match[1].length===1){blocks.push(...contents);tocInserted=true}
 })
 if(contents.length&&!tocInserted)blocks.unshift(...contents)
 if(activeHeading)appendImages(activeHeading.id)
 appendImages('end')
 const valid=new Set(['start','end',...hs.map(h=>h.id)])
 documentImages.filter(image=>!valid.has(image.anchor)).forEach(image=>blocks.push(appendImagePreview(null,image)))
 $('hint').textContent='Paginação automática: as páginas são criadas conforme o conteúdo, o tamanho do papel e as margens do documento.'
 applyDocumentFormatting()
 return paginatePreviewBlocks(blocks,version).catch(error=>{
  if(version!==previewRenderVersion)return
  console.error('BuroKratos automatic pagination failed',error)
  message('Não foi possível calcular a prévia paginada. O arquivo Word ainda será paginado automaticamente ao abrir no editor de documentos.')
 })
}
function sectionHeadingId(section){
 return section.headingId||'heading-'+section.headingLineIndex
}
function removeStructuredSection(section){
 const label=String(v[section.titleField]??section.label).trim()||section.label
 if(!confirm('Excluir o campo "'+label+'" e todo o conteúdo associado até o próximo título?'))return
 const oldAnchor=sectionHeadingId(section)
 const position=structuredSections.indexOf(section)
 const nextSection=structuredSections.slice(position+1).find(item=>!item.deleted)
 const nextAnchor=nextSection?sectionHeadingId(nextSection):'end'
 documentImages.forEach(image=>{if(image.anchor===oldAnchor)image.anchor=nextAnchor})
 docxInsertions=docxInsertions
  .filter(item=>item.key!==section.titleField&&item.headingId!==oldAnchor)
  .map(item=>item.anchor===oldAnchor?{...item,anchor:nextAnchor}:item)
 section.deleted=true
 delete v[section.key]
 if(section.titleField)delete v[section.titleField]
 render()
 renderImageManager()
 preview()
 message('Campo "'+label+'" excluído. O conteúdo associado também será removido da exportação.')
}
function removeUnstructuredHeadingField(heading){
 const label=String(v[heading.field]??heading.text).trim()||heading.text
 if(!confirm('Excluir o campo "'+label+'" e todo o conteúdo associado até o próximo título?'))return
 const lines=String(t.value??'').split('\n')
 const nextHeading=templateHeadings(t.value).find(item=>item.lineIndex>heading.lineIndex)
 const endIndex=nextHeading?nextHeading.lineIndex:lines.length
 lines.splice(heading.lineIndex,endIndex-heading.lineIndex)
 t.value=lines.join('\n').replace(/\n{3,}/g,'\n\n').replace(/^\n+|\n+$/g,'')
 delete v[heading.field]
 docxInsertions=docxInsertions.filter(item=>item.key!==heading.field)
 dirty=true
 scan()
 mode(false)
 message('Campo "'+label+'" excluído do modelo.')
}
function render(){
 $('inputs').replaceChildren()
 const values=Object.create(null)
 if(structuredSections.length){
  const activeSections=structuredSections.filter(section=>!section.deleted)
  if(!activeSections.length){
   const empty=document.createElement('p')
   empty.className='section-fields-empty'
   empty.textContent='Nenhum campo restante. Use “Adicionar título” para criar um novo campo.'
   $('inputs').append(empty)
   v=values;preview();return
  }
  activeSections.forEach(section=>{
   const card=document.createElement('article');card.className='section-field-card section-level-'+section.level
   const heading=document.createElement('div');heading.className='section-field-heading'
   const level=document.createElement('span');level.className='section-field-level';level.textContent='TÍTULO '+section.level
   const titleInput=document.createElement('input');titleInput.className='section-title-input';titleInput.type='text';titleInput.maxLength=120
   titleInput.value=values[section.titleField]=Object.hasOwn(v,section.titleField)?v[section.titleField]:section.label
   titleInput.placeholder='Nome do campo'
   titleInput.setAttribute('aria-label','Título do campo')
   titleInput.oninput=()=>{values[section.titleField]=titleInput.value;v=values;preview()}
   const remove=document.createElement('button');remove.type='button';remove.className='section-field-delete';remove.textContent='Excluir'
   remove.setAttribute('aria-label','Excluir campo '+section.label)
   remove.onclick=()=>removeStructuredSection(section)
   heading.append(level,titleInput,remove)
   const input=document.createElement('textarea');input.id='field-'+section.key
   input.value=values[section.key]=Object.hasOwn(v,section.key)?v[section.key]:section.initial||''
   input.rows=Math.min(10,Math.max(3,Math.ceil(input.value.length/58),String(input.value??'').split('\n').length))
   input.placeholder='Preencha o conteúdo de '+section.label+'…'
   input.setAttribute('aria-label','Conteúdo de '+section.label)
   input.oninput=()=>{values[section.key]=input.value;v=values;preview()}
   const tools=createFieldTools(section.key,{
    targets:[titleInput,input],textarea:input,
    onValueChange:next=>{values[section.key]=next;v=values;preview()}
   })
   card.append(heading,tools,input);$('inputs').append(card)
  })
  v=values;preview();return
 }
 const headingsByField=new Map(templateHeadings(t.value).filter(heading=>heading.field).map(heading=>[heading.field,heading]))
 for(const k of fields(t.value)){
  const headingInfo=headingsByField.get(k)
  if(headingInfo){
   const card=document.createElement('article');card.className='section-field-card section-level-'+headingInfo.level
   const heading=document.createElement('div');heading.className='section-field-heading'
   const level=document.createElement('span');level.className='section-field-level';level.textContent='TÍTULO '+headingInfo.level
   const titleInput=document.createElement('input');titleInput.className='section-title-input';titleInput.type='text';titleInput.maxLength=120
   titleInput.value=values[k]=Object.hasOwn(v,k)?v[k]:String(headingInfo.text).replace(/^Título [123] - /,'')
   titleInput.setAttribute('aria-label','Título do campo')
   titleInput.oninput=()=>{values[k]=titleInput.value;v=values;preview()}
   const remove=document.createElement('button');remove.type='button';remove.className='section-field-delete';remove.textContent='Excluir'
   remove.setAttribute('aria-label','Excluir campo '+headingInfo.text)
   remove.onclick=()=>removeUnstructuredHeadingField(headingInfo)
   heading.append(level,titleInput,remove)
   const tools=createFieldTools(k,{targets:[titleInput],allowEquations:false})
   card.append(heading,tools);$('inputs').append(card)
   continue
  }
  const card=document.createElement('article');card.className='section-field-card section-generic-field-card'
  const label=document.createElement('label');label.className='generic-field-label'
  label.textContent=k.replaceAll('_',' ');label.htmlFor='field-'+k
  const input=document.createElement('textarea');input.id='field-'+k
  input.value=values[k]=Object.hasOwn(v,k)?v[k]:''
  input.rows=Math.min(7,Math.max(2,Math.ceil(input.value.length/50),String(input.value??'').split('\n').length))
  input.oninput=()=>{values[k]=input.value;v=values;preview()}
  const tools=createFieldTools(k,{
   targets:[input],textarea:input,
   onValueChange:next=>{values[k]=next;v=values;preview()}
  })
  card.append(label,tools,input);$('inputs').append(card)
 }
 v=values;preview()
}
function mode(code){
 $('inputs').hidden=code;$('code').hidden=!code
 $('edit').classList.toggle('on',!code);$('source').classList.toggle('on',code)
}
let raw='',id='',originalId='',dirty=false
function buildStructuredTemplate(withValues=false){
 const lines=String(t.value??'').split('\n'),byHeading=new Map(structuredSections.map(section=>[section.headingLineIndex,section])),output=[]
 for(let index=0;index<lines.length;index++){
  const section=byHeading.get(index)
  if(!section){output.push(lines[index]);continue}
  if(section.deleted){index=section.bodyEndLine;continue}
  const headingLine=lines[index]
  if(section.titleField){
   const marker=headingLine.match(/^(\s*#{1,3}\s+)/)
   output.push(marker?marker[1]+(withValues?(String(v[section.titleField]??'').trim()||section.label):'{{'+section.titleField+'}}'):headingLine)
  }else output.push(headingLine)
  output.push(withValues?(String(v[section.key]??'').trim()||'[INFORMAR]'):'{{'+section.key+'}}')
  if(section.bodyEndLine>=index+1)index=section.bodyEndLine
 }
 return output.join('\n')
}
function scan(){
 if(structuredSections.length){
  raw=t.value;originalId=id;dirty=false
  const previousValues={...v},nextValues={}
  structuredSections.filter(section=>!section.deleted).forEach(section=>{
   nextValues[section.key]=Object.hasOwn(previousValues,section.key)?previousValues[section.key]:section.initial||''
   if(section.titleField)nextValues[section.titleField]=Object.hasOwn(previousValues,section.titleField)?previousValues[section.titleField]:section.label
  })
  v=nextValues
  if(docxTemplateState)docxTemplateState.edits=[]
  $('restore').hidden=true
  render()
  $('found').textContent=structuredSections.filter(section=>!section.deleted).length+' campo(s) detectado(s) automaticamente pelos títulos do documento (níveis 1, 2 e 3).'
  renderImageManager()
  return
 }
 raw=t.value;originalId=id;dirty=false
 const previousValues={...v}
 const {template,edits,values:detectedValues={}}=detect(raw)
 if(docxTemplateState&&raw===docxTemplateState.sourceText){
  docxTemplateState.edits=edits.map(edit=>{
   const paragraph=docxTemplateState.paragraphs.find(item=>item.rawStart!==null&&edit.at>=item.rawStart&&edit.at+edit.length<=item.rawEnd)
   return paragraph?{...edit,paragraphIndex:paragraph.index,localStart:edit.at-paragraph.rawStart+(paragraph.xmlOffset||0)}:null
  }).filter(Boolean)
 }
 t.value=template
 v=Object.fromEntries(fields(template).map(key=>[key,Object.hasOwn(previousValues,key)?previousValues[key]:(detectedValues[key]||'')]))
 $('restore').hidden=!edits.length
 render()
 const n=fields(template).length,headingCount=templateHeadings(template).length
 $('found').textContent=(n>40?'Mais de 40 campos. Reduza o modelo antes de gerar.':n+' campo(s) identificado(s).')+(headingCount?' '+headingCount+' título(s) transformado(s) em campos (níveis 1, 2 e 3).':'')
 renderImageManager()
}
$('restore').onclick=()=>{t.value=raw;id=originalId;dirty=true;$('restore').hidden=true;$('found').textContent='Modelo original restaurado.';preview()}
$('scan').onclick=()=>{if(dirty)scan();mode(false)}
$('edit').onclick=$('scan').onclick
$('source').onclick=()=>mode(true)
$('showHeadingCreator').onclick=()=>{
 $('headingCreator').hidden=false
 $('newHeadingText').focus()
}
$('cancelHeading').onclick=()=>{$('headingCreator').hidden=true;$('newHeadingText').value=''}
$('insertHeading').onclick=()=>{
 const label=$('newHeadingText').value.trim(),level=Math.max(1,Math.min(3,Number($('headingLevel').value)||1))
 if(!label){$('newHeadingText').focus();message('Informe o texto do título.');return}
 const base='Título '+level+' - '+label.replace(/[{}]/g,'').slice(0,45)
 let key=base,suffix=2
 while(fields(t.value).includes(key))key=base+' '+suffix++
 const line='\n\n'+'#'.repeat(level)+' {{'+key+'}}'
 t.value=t.value.trimEnd()+line+'\n'
 v[key]=label
 dirty=true
 let addedHeadingId=null
 if(structuredSections.length){
  const headingLineIndex=String(t.value??'').split('\n').findIndex(item=>item==='#'.repeat(level)+' {{'+key+'}}')
  addedHeadingId='heading-'+headingLineIndex
  const nextSectionNumber=structuredSections.reduce((max,item)=>Math.max(max,Number(String(item.key).match(/^secao_(\d+)$/)?.[1]||0)),0)+1
  structuredSections.push({key:'secao_'+nextSectionNumber,label,level,headingLineIndex,bodyStartLine:headingLineIndex+1,bodyEndLine:headingLineIndex,initial:'',headingParagraphIndex:null,paragraphIndexes:[],titleField:key,headingId:addedHeadingId})
 }
 if(docxTemplateState)docxInsertions.push({type:'heading',key,level,headingId:addedHeadingId||null})
 scan();mode(false)
 if(docxTemplateState&&!addedHeadingId){
  const inserted=docxInsertions[docxInsertions.length-1]
  inserted.headingId=templateHeadings(t.value).find(item=>item.field===key)?.id||null
 }
 $('headingCreator').hidden=true;$('newHeadingText').value=''
 renderImageManager();preview()
 message(docxTemplateState?'Título inserido no Word original como Título '+level+'. Você pode alterar o texto no campo correspondente.':'Título adicionado como campo editável.')
}
function load(text,name){
 t.value=text;v={};fieldFormatting=Object.create(null);$('undo').hidden=true;scan();mode(!(structuredSections.length||fields(t.value).length))
 $('templateStatus').textContent='Template carregado: '+name
}
t.value=''
v={};raw='';id='';originalId='';dirty=false;structuredSections=[];docxTemplateState=null;templateLoaded=false
$('aiMaterialsPanel').hidden=true
$('aiMaterialsPanel').setAttribute('aria-hidden','true')
$('templateUpload').required=true
$('inputs').replaceChildren()
mode(false)
setDocumentLayout(null)
preview()
$('templateStatus').textContent='O template é obrigatório. Importe um arquivo para começar; a ajuda com IA é opcional.'
function replace(){return !Object.values(v).some(Boolean)||confirm('Substituir o template e os campos atuais?')}
t.oninput=()=>{dirty=true;$('found').textContent='Volte aos campos para detectar alterações.';id='';$('undo').hidden=true;render();renderImageManager()}
title.addEventListener('input',preview)

function promotePlainTextHeadings(source){
 const known=/^(?:objetivo|objetivos|introdução|contexto|justificativa|metodologia|procedimento|procedimentos|materiais(?: e ferramentas)?|resultados|conclusão|conclusões|considerações finais|recomendações|evidências|decisões|encaminhamentos|participantes|pauta|anexos|referências|observações|resumo|sumário|assinaturas?)$/iu
 const lines=String(source||'').replace(/\r\n?/g,'\n').split('\n')
 return lines.map((line,index)=>{
  const value=line.trim()
  if(!value||/^#{1,6}\s+/.test(value)||value.startsWith('{{'))return line
  const letters=value.replace(/[^\p{L}]/gu,'')
  const uppercase=letters.length>=4&&letters===letters.toLocaleUpperCase('pt-BR')
  const numbered=/^\d+(?:\.\d+)*[.)]?\s+[\p{Lu}]/u.test(value)
  const previousBlank=index===0||!lines[index-1].trim()
  const nextBlank=index===lines.length-1||!lines[index+1].trim()
  if(known.test(value)||numbered||(previousBlank&&nextBlank&&value.length<=90&&uppercase&&!/[.!?;:]$/.test(value)))return '## '+value
  return line
 }).join('\n')
}
function htmlToTemplateText(source){
 const parsed=new DOMParser().parseFromString(source,'text/html')
 parsed.querySelectorAll('script,style,noscript').forEach(node=>node.remove())
 function walk(node){
  if(node.nodeType===3)return node.nodeValue||''
  if(node.nodeType!==1)return ''
  const tag=node.tagName.toLowerCase()
  if(/^h[1-6]$/.test(tag))return '\n'+'#'.repeat(Number(tag[1]))+' '+node.textContent.trim()+'\n'
  if(tag==='p')return '\n'+node.textContent.trim()+'\n'
  if(tag==='li')return '\n- '+node.textContent.trim()+'\n'
  if(tag==='tr')return '\n'+Array.from(node.children).map(cell=>cell.textContent.trim()).filter(Boolean).join(' | ')+'\n'
  if(tag==='br')return '\n'
  const result=Array.from(node.childNodes).map(walk).join('')
  return ['div','section','article','ul','ol','table','tbody','thead'].includes(tag)?'\n'+result+'\n':result
 }
 const text=walk(parsed.body).replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim()
 return promotePlainTextHeadings(text)
}
async function readPdfTemplate(file){
 message('Lendo o PDF e identificando títulos e margens pela formatação…')
 const pdfjs=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs')
 pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs'
 const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise,pages=[]
 let layout=null
 for(let pageNumber=1;pageNumber<=pdf.numPages;pageNumber++){
  const page=await pdf.getPage(pageNumber),content=await page.getTextContent(),lines=[]
  const view=page.view||[0,0,595,842],pageWidth=Math.abs(view[2]-view[0]),pageHeight=Math.abs(view[3]-view[1])
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,detectedFont=''
  for(const item of content.items){
   if(!item.str?.trim())continue
   const matrix=item.transform||[1,0,0,12,0,0],y=matrix[5]||0,x=matrix[4]||0,size=Math.abs(matrix[3])||12
   let line=lines.find(candidate=>Math.abs(candidate.y-y)<=2)
   if(!line){line={y,parts:[],size:0,bold:false};lines.push(line)}
   line.parts.push({x,text:item.str});line.size=Math.max(line.size,size)
   if(/bold|semibold|demi/i.test(String(item.fontName||'')))line.bold=true
   if(pageNumber===1){
    minX=Math.min(minX,x);maxX=Math.max(maxX,x+Math.max(0,Number(item.width)||0))
    minY=Math.min(minY,y-size*.25);maxY=Math.max(maxY,y+size*.9)
    const family=content.styles?.[item.fontName]?.fontFamily
    if(!detectedFont&&family)detectedFont=String(family).replace(/["']/g,'').trim()
   }
  }
  lines.sort((a,b)=>b.y-a.y)
  lines.forEach(line=>line.text=line.parts.sort((a,b)=>a.x-b.x).map(part=>part.text).join(' ').replace(/\s+/g,' ').trim())
  pages.push(lines.filter(line=>line.text))
  if(pageNumber===1){
   const pointsToCm=value=>Math.max(.5,Math.min(6,value/28.3464567))
   const valid=Number.isFinite(minX)&&Number.isFinite(maxX)&&Number.isFinite(minY)&&Number.isFinite(maxY)
   const font=/arial/i.test(detectedFont)?'Arial':/times/i.test(detectedFont)?'Times New Roman':/calibri/i.test(detectedFont)?'Calibri':/cambria/i.test(detectedFont)?'Cambria':/georgia/i.test(detectedFont)?'Georgia':/verdana/i.test(detectedFont)?'Verdana':/serif/i.test(detectedFont)?'Georgia':'Arial'
   layout={
    source:'Margens estimadas a partir do conteúdo do PDF',
    font,
    page:{width:Math.round(pageWidth*20),height:Math.round(pageHeight*20)},
    margins:valid?{
     left:pointsToCm(minX-view[0]),
     right:pointsToCm(view[2]-maxX),
     top:pointsToCm(view[3]-maxY),
     bottom:pointsToCm(minY-view[1])
    }:{top:2.5,right:2.5,bottom:2.5,left:2.5}
   }
  }
 }
 const sizes=pages.flat().map(line=>line.size).filter(size=>size>0).sort((a,b)=>a-b)
 const median=sizes.length?sizes[Math.floor(sizes.length/2)]:12
 const text=pages.map(lines=>lines.map(line=>{
  const short=line.text.length<=110&&!/[.!?;:]$/.test(line.text)
  const styledHeading=short&&(line.size>=median*1.18||(line.bold&&line.text.length<=85))
  if(styledHeading)return (line.size>=median*1.55?'# ':line.size>=median*1.3?'## ':'### ')+line.text
  return line.text
 }).join('\n')).join('\n\n')
 return {text:promotePlainTextHeadings(text),layout}
}
async function readDocxMaterial(file){
 message('Lendo o Word e extraindo o conteúdo para as anotações…')
 const module=await import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm')
 const JSZip=module.default||module
 const zip=await JSZip.loadAsync(await file.arrayBuffer())
 const documentXml=zip.file('word/document.xml')
 if(!documentXml)throw Error('O arquivo Word não contém o documento principal. Salve novamente como .docx e tente outra vez.')
 const text=extractDocxParagraphText(await documentXml.async('text'))
 if(!text.trim())throw Error('Não foi encontrado texto no documento Word.')
 return promotePlainTextHeadings(text)
}
async function readLocalDocument(file){
 const ext=fileExtension(file)
 if(ext==='docx')return await readDocxMaterial(file)
 if(ext==='pdf')return (await readPdfTemplate(file)).text
 if(ext==='html'||ext==='htm')return htmlToTemplateText(await file.text())
 return promotePlainTextHeadings(await file.text())
}
async function readDocxTemplate(file){
 const module=await import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm')
 const JSZip=module.default||module
 const fileBuffer=await file.arrayBuffer()
 const zip=await JSZip.loadAsync(fileBuffer)
 const readXml=async path=>{
  const entry=zip.file(path)
  if(!entry)return null
  const xml=new DOMParser().parseFromString(await entry.async('text'),'application/xml')
  if(xml.getElementsByTagName('parsererror').length)throw Error('O Word contém um XML inválido.')
  return xml
 }
 const doc=await readXml('word/document.xml')
 if(!doc)throw Error('Não foi possível localizar o conteúdo principal do Word.')
 const styles=await readXml('word/styles.xml')
 const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
 const elements=(xml,name)=>xml?Array.from(xml.getElementsByTagName('*')).filter(node=>node.localName===name):[]
 const attribute=(node,name)=>node?.getAttributeNS(ns,name)||node?.getAttribute('w:'+name)||node?.getAttribute(name)||''
 const styleById=new Map()
 for(const style of elements(styles,'style')){
  const id=attribute(style,'styleId')
  if(!id)continue
  const name=elements(style,'name')[0]
  const outline=elements(style,'outlineLvl')[0]
  styleById.set(id,{
   name:attribute(name,'val'),
   outline:attribute(outline,'val'),
   basedOn:attribute(elements(style,'basedOn')[0],'val')
  })
 }
 const headingLevel=(paragraph)=>{
  const pPr=elements(paragraph,'pPr')[0]
  const pStyle=elements(pPr,'pStyle')[0]
  const id=attribute(pStyle,'val')
  const ownOutline=attribute(elements(pPr,'outlineLvl')[0],'val')
  let level=Number.isInteger(Number(ownOutline))&&ownOutline!==''?Number(ownOutline)+1:0
  let styleId=id,depth=0
  while(styleId&&depth++<8){
   const style=styleById.get(styleId)
   if(!style)break
   const name=String(style.name||'')+' '+styleId
   const match=name.match(/(?:heading|t[ií]tulo)\s*([1-3])|(?:heading|t[ií]tulo)([1-3])/i)
   if(match){level=Number(match[1]||match[2]);break}
   if(style.outline!==''&&Number.isInteger(Number(style.outline))){level=Number(style.outline)+1;break}
   styleId=style.basedOn
  }
  return level>=1&&level<=3?level:0
 }
 const paragraphNodes=elements(doc,'p')
 const paragraphRecords=[]
 let template=''
 for(let index=0;index<paragraphNodes.length;index++){
  const paragraph=paragraphNodes[index],chunks=[]
  for(const node of Array.from(paragraph.getElementsByTagName('*'))){
   if(node.localName==='t')chunks.push(node.textContent||'')
   else if(node.localName==='tab')chunks.push('\t')
   else if(node.localName==='br'||node.localName==='cr')chunks.push('\n')
  }
  const sourceText=chunks.join('')
  const text=sourceText.replace(/\s+$/,'').trim()
  const level=headingLevel(paragraph)
  const xmlOffset=Math.max(0,sourceText.indexOf(text))
  let inTable=false
  for(let ancestor=paragraph.parentNode;ancestor&&ancestor!==doc;ancestor=ancestor.parentNode){if(ancestor.localName==='tbl'){inTable=true;break}}
  const record={index,text,level,xmlOffset,rawStart:null,rawEnd:null,inTable}
  paragraphRecords.push(record)
  if(!text)continue
  if(template)template+='\n\n'
  if(level)template+='#'.repeat(level)+' '
  record.rawStart=template.length
  template+=text
  record.rawEnd=template.length
 }
 if(!template.trim())throw Error('O Word não contém texto que possa ser importado.')
 let headingCount=(template.match(/^#{1,3}\s/gm)||[]).length
 if(!headingCount){
  try{
   const mammoth=await import('https://cdn.jsdelivr.net/npm/mammoth@1.9.0/+esm')
   const mapped=await mammoth.convertToHtml({arrayBuffer:await file.arrayBuffer()},{
    styleMap:[
     "p[style-name='Heading 1'] => h1:fresh","p[style-name='Heading 2'] => h2:fresh",
     "p[style-name='Heading 3'] => h3:fresh","p[style-name='Título 1'] => h1:fresh",
     "p[style-name='Título 2'] => h2:fresh","p[style-name='Título 3'] => h3:fresh"
    ]
   })
   const fallback=htmlToTemplateText(mapped.value)
   if((fallback.match(/^#{1,3}\s/gm)||[]).length>headingCount)template=fallback
  }catch{}
 }
 template=promotePlainTextHeadings(template)
 let searchFrom=0
 for(const record of paragraphRecords){
  if(!record.text)continue
  const found=template.indexOf(record.text,searchFrom)
  if(found>=0){record.rawStart=found;record.rawEnd=found+record.text.length;searchFrom=record.rawEnd}
 }
 headingCount=(template.match(/^#{1,3}\s/gm)||[]).length
 for(const record of paragraphRecords){
  if(record.level||record.rawStart===null)continue
  const lineStart=template.lastIndexOf('\n',record.rawStart-1)+1
  const lineEnd=template.indexOf('\n',record.rawStart)
  const line=template.slice(lineStart,lineEnd<0?template.length:lineEnd)
  const marker=line.match(/^(#{1,3})\s+/)
  if(marker)record.level=marker[1].length
 }
 const sections=sectionFields(template)
 const templateLines=String(template??'').split('\n'),lineOffsets=[]
 let lineOffset=0
 templateLines.forEach((line,index)=>{lineOffsets[index]=lineOffset;lineOffset+=line.length+1})
 const sectionHeadingRecords=sections.map(section=>{
  const line=templateLines[section.headingLineIndex]||''
  const prefix=line.match(/^#{1,3}\s+/)?.[0].length||0
  const expectedStart=(lineOffsets[section.headingLineIndex]??-1)+prefix
  return paragraphRecords.find(record=>!record.inTable&&record.rawStart===expectedStart)||null
 })
 const mappedSections=sections.filter((section,index)=>Boolean(sectionHeadingRecords[index]))
 mappedSections.forEach((section,index)=>{
  const heading=sectionHeadingRecords[sections.indexOf(section)]
  const next=sectionHeadingRecords.slice(sections.indexOf(section)+1).find(Boolean)
  const bodyRecords=paragraphRecords.filter(record=>record.index>heading.index&&(!next||record.index<next.index)&&!record.inTable)
  section.headingParagraphIndex=heading.index
  section.paragraphIndexes=bodyRecords.filter(record=>record.text.trim()).map(record=>record.index)
  section.initial=bodyRecords.map(record=>record.text).filter(Boolean).join('\n\n').trim()
 })
 const pgMar=elements(doc,'pgMar')[0],pgSz=elements(doc,'pgSz')[0]
 const rawPageWidth=Number(attribute(pgSz,'w'))||11906
 const rawPageHeight=Number(attribute(pgSz,'h'))||16838
 const readMarginTwips=side=>{
  const raw=attribute(pgMar,side)
  return raw!==''&&Number.isFinite(Number(raw))?Math.max(0,Number(raw)):1440
 }
 const rawLeftMargin=readMarginTwips('left')
 const rawRightMargin=readMarginTwips('right')
 const rawTopMargin=readMarginTwips('top')
 const rawBottomMargin=readMarginTwips('bottom')
 const printableWidthTwips=Math.max(1,rawPageWidth-rawLeftMargin-rawRightMargin)
 const printableHeightTwips=Math.max(1,rawPageHeight-rawTopMargin-rawBottomMargin)
 const normalStyle=[...styleById.entries()].find(([id,style])=>/^normal$/i.test(id)||/^normal$/i.test(style.name))?.[0]
 const normalRPr=normalStyle?elements([...elements(styles,'style')].find(style=>attribute(style,'styleId')===normalStyle),'rFonts')[0]:null
 const defaultsRPr=elements(styles,'rFonts')[0]
 const documentRPr=elements(doc,'rFonts')[0]
 const fontNode=normalRPr||defaultsRPr||documentRPr
 const font=attribute(fontNode,'ascii')||attribute(fontNode,'hAnsi')||''
 const layout={
  source:'Margens e configuração de página extraídas do modelo Word',
  font,
  page:{width:rawPageWidth,height:rawPageHeight},
  contentWidthTwips:printableWidthTwips,
  contentHeightTwips:printableHeightTwips,
  margins:{
   top:cmFromTwips(attribute(pgMar,'top'),2.54),
   right:cmFromTwips(attribute(pgMar,'right'),2.54),
   bottom:cmFromTwips(attribute(pgMar,'bottom'),2.54),
   left:cmFromTwips(attribute(pgMar,'left'),2.54)
  }
 }
 return {text:template,layout,headingCount,paragraphs:paragraphRecords,sections:mappedSections,buffer:fileBuffer}
}
async function readTemplateDocument(file){
 const ext=fileExtension(file)
 if(ext==='pdf')return await readPdfTemplate(file)
 if(ext==='docx')return await readDocxTemplate(file)
 const text=await readLocalDocument(file)
 return {text,layout:{source:'Margens padrão do editor'}}
}
$('templateUpload').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 try{
  if(!replace())return
  const imported=await readTemplateDocument(file)
  if(!imported.text.trim())throw Error('Não foi possível extrair texto deste arquivo. PDFs digitalizados precisam de OCR.')
  structuredSections=imported.buffer?(Array.isArray(imported.sections)?imported.sections:[]):sectionFields(imported.text)
  docxTemplateState=imported.buffer?{buffer:imported.buffer,paragraphs:imported.paragraphs||[],sections:structuredSections,sourceText:imported.text,edits:[],contentWidthTwips:imported.layout?.contentWidthTwips||null,contentHeightTwips:imported.layout?.contentHeightTwips||null}:null
  docxPageBreaks=0;previewPageIndex=0
  documentImages.forEach(image=>{if(image.url)URL.revokeObjectURL(image.url)});documentImages=[]
  docxInsertions=[];editingDocxInsertionId=null;$('docxElements').hidden=!docxTemplateState;$('docxElementBuilder').hidden=true;$('docxElementStatus').textContent='Nenhum elemento novo adicionado.';renderDocxElementManager()
  setDocumentLayout(imported.layout)
  load(imported.text,file.name.replace(/\.[^.]+$/,''))
  templateLoaded=true
  $('aiMaterialsPanel').hidden=false
  $('aiMaterialsPanel').setAttribute('aria-hidden','false')
  $('templateStatus').textContent='Template carregado: '+file.name+'. A ajuda com IA é opcional.'
  renderImageManager();preview()
  const count=templateHeadings(t.value).length
  message(docxTemplateState
   ?'Modelo Word importado: '+count+' título(s) identificado(s). A exportação mantém o Word original e inclui os novos elementos sem ultrapassar as margens.'
   :'Modelo importado: '+count+' título(s) identificado(s). A estrutura foi extraída para edição.')
 }catch(err){message(err.message||'Falha ao ler o template.')}
 finally{$('templateUpload').value=''}
}
$('imagesUpload').onchange=e=>{
 const selected=Array.from(e.target.files||[]);e.target.value=''
 if(!selected.length)return
 if(documentImages.length+selected.length>12){message('Você pode adicionar até 12 imagens por documento.');return}
 const invalid=selected.find(file=>!['image/png','image/jpeg'].includes(file.type))
 if(invalid){message('Use imagens PNG ou JPG para compatibilidade com Word e PDF.');return}
 const tooLarge=selected.find(file=>file.size>10*1024*1024)
 if(tooLarge){message('Cada imagem deve ter no máximo 10 MB.');return}
 const existing=new Set(documentImages.map(image=>image.filename.toLowerCase()))
 selected.forEach(file=>{
  const original=safeImageFilename(file.name),dot=original.lastIndexOf('.'),base=dot>0?original.slice(0,dot):original,extension=dot>0?original.slice(dot):'.png'
  let filename=original,count=2
  while(existing.has(filename.toLowerCase()))filename=base+'-'+count+++extension
  existing.add(filename.toLowerCase())
  documentImages.push({id:createNomenclatureId(),filename,file,url:URL.createObjectURL(file),anchor:templateHeadings(t.value).at(-1)?.id||'end',alignment:'center',width:70})
 })
 renderImageManager();preview()
 message(selected.length+' imagem(ns) adicionada(s). A prévia e o DOCX manterão a imagem dentro da área útil das margens.')
}
function renderDocxTableEditor(){
 const grid=$('docxTableGrid');grid.replaceChildren()
 const rows=pendingTableRows.length?pendingTableRows:[['']]
 const table=document.createElement('table')
 rows.forEach((row,rowIndex)=>{
  const tr=document.createElement('tr')
  row.forEach((value,columnIndex)=>{
   const td=document.createElement('td'),input=document.createElement('input')
   input.type='text';input.maxLength=500;input.value=String(value??'')
   input.setAttribute('aria-label','Linha '+(rowIndex+1)+', coluna '+(columnIndex+1))
   input.oninput=()=>{pendingTableRows[rowIndex][columnIndex]=input.value}
   td.append(input);tr.append(td)
  })
  const action=document.createElement('td'),remove=document.createElement('button')
  remove.type='button';remove.className='docx-table-remove-row';remove.textContent='×'
  remove.disabled=rows.length===1
  remove.setAttribute('aria-label','Remover linha '+(rowIndex+1))
  remove.onclick=()=>{if(pendingTableRows.length>1){pendingTableRows.splice(rowIndex,1);renderDocxTableEditor()}}
  action.append(remove);tr.append(action);table.append(tr)
 })
 grid.append(table)
 $('addTableRow').disabled=pendingTableRows.length>=40
 const columnCount=Math.max(0,...pendingTableRows.map(row=>row.length))
 $('addTableColumn').disabled=columnCount>=8
 $('removeTableColumn').disabled=columnCount<=1
}
$('addTableRow').onclick=()=>{
 if(pendingTableRows.length>=40)return
 const columns=Math.max(1,...pendingTableRows.map(row=>row.length))
 pendingTableRows.push(Array(columns).fill(''));renderDocxTableEditor()
}
$('addTableColumn').onclick=()=>{
 const columns=Math.max(0,...pendingTableRows.map(row=>row.length))
 if(columns>=8)return
 pendingTableRows.forEach(row=>row.push(''));renderDocxTableEditor()
}
$('removeTableColumn').onclick=()=>{
 const columns=Math.max(0,...pendingTableRows.map(row=>row.length))
 if(columns<=1)return
 pendingTableRows.forEach(row=>row.pop());renderDocxTableEditor()
}
function openDocxElementBuilder(type,item=null){
 if(!docxTemplateState){message('Envie primeiro um modelo Word (.docx) para inserir tabelas ou quadros sem reconstruir o documento original.');return}
 pendingDocxElementType=type
 editingDocxInsertionId=item?.id||null
 const table=type==='table'
 $('docxElementTitle').textContent=(editingDocxInsertionId?'Editar ':'Adicionar ')+(table?'tabela aberta':'quadro fechado')
 $('docxElementHelp').textContent=table
  ?'Edite cada célula separadamente. Adicione linhas e colunas; a tabela continua automaticamente nas páginas seguintes quando necessário.'
  :'Digite o texto do quadro. Ele pode continuar em outra página se ultrapassar o espaço disponível.'
 $('docxElementWidthLabel').hidden=false
 $('docxElementContent').value=item?.source||(table?(item?.rows||[['Cabeçalho 1','Cabeçalho 2'],['Conteúdo 1','Conteúdo 2']]).map(row=>row.join('\t')).join('\n'):'Digite aqui o conteúdo do quadro.')
 $('docxElementWidth').value=String(item?.width||100)
 populateDocxAnchorOptions($('docxElementAnchor'),item?.anchor||'end')
 $('docxElementPageMode').value=item?.newPage?'new':'flow'
 $('docxElementPageMode').disabled=$('docxElementAnchor').value==='start'
 if($('docxElementPageMode').disabled)$('docxElementPageMode').value='flow'
 $('docxElementAnchor').onchange=()=>{
  $('docxElementPageMode').disabled=$('docxElementAnchor').value==='start'
  if($('docxElementPageMode').disabled)$('docxElementPageMode').value='flow'
 }
 $('docxElementContentLabel').hidden=table
 $('docxTableEditor').hidden=!table
 if(table){
  pendingTableRows=(item?.rows?.length?item.rows.map(row=>row.slice()):[['Cabeçalho 1','Cabeçalho 2'],['Conteúdo 1','Conteúdo 2']])
  renderDocxTableEditor()
 }else{
  pendingTableRows=[]
  $('docxElementContent').value=item?.text||'Digite aqui o conteúdo do quadro.'
 }
 $('docxElementBuilder').hidden=false
 if(table)$('docxTableGrid').querySelector('input')?.focus()
 else $('docxElementContent').focus()
}
$('addOpenTable').onclick=()=>openDocxElementBuilder('table')
$('addClosedBox').onclick=()=>openDocxElementBuilder('box')
$('cancelDocxElement').onclick=()=>{$('docxElementBuilder').hidden=true;pendingDocxElementType=null;editingDocxInsertionId=null}
$('insertDocxElement').onclick=()=>{
 if(!docxTemplateState||!pendingDocxElementType){message('Envie um modelo Word antes de inserir este elemento.');return}
 const isTable=pendingDocxElementType==='table'
 const source=isTable?'':$('docxElementContent').value.trim()
 if(!isTable&&!source){$('docxElementContent').focus();message('Digite o conteúdo do quadro.');return}
 let item={id:editingDocxInsertionId||createNomenclatureId(),type:pendingDocxElementType,source,anchor:$('docxElementAnchor').value||'end',newPage:!$('docxElementPageMode').disabled&&$('docxElementPageMode').value==='new',width:Math.max(20,Math.min(100,Number($('docxElementWidth').value)||100))}
 if(isTable){
  const rows=pendingTableRows.map(row=>row.map(cell=>String(cell??'').trim()))
  const columns=Math.max(0,...rows.map(row=>row.length))
  if(!rows.length||!columns||rows.length>40||columns>8){message('A tabela aceita até 40 linhas e 8 colunas.');return}
  if(!rows.some(row=>row.some(cell=>cell))){message('Preencha pelo menos uma célula da tabela.');return}
  rows.forEach(row=>{while(row.length<columns)row.push('')})
  item.rows=rows
  item.source=rows.map(row=>row.join('|')).join('\n')
 }else item.text=source
 if(editingDocxInsertionId){
  const index=docxInsertions.findIndex(entry=>entry.id===editingDocxInsertionId)
  if(index>=0)docxInsertions[index]=item
  else docxInsertions.push(item)
 }else docxInsertions.push(item)
 $('docxElementStatus').textContent=docxInsertions.filter(entry=>entry.type==='table').length+' tabela(s) aberta(s) e '+docxInsertions.filter(entry=>entry.type==='box').length+' quadro(s) fechado(s) adicionados.'
 $('docxElementBuilder').hidden=true;pendingDocxElementType=null;editingDocxInsertionId=null
 renderDocxElementManager();preview()
 message('Elemento salvo. Ele pode ser editado, reposicionado ou removido; o Word cria novas páginas conforme o conteúdo ocupar o espaço disponível.')
}
function appendNotes(text,label){
 if(!text.trim())throw Error('Não foi encontrado texto nesse arquivo.')
 const existing=$('notes').value.trim()
 const combined=existing?(existing+'\n\n--- '+label+' ---\n'+text):text
 if(combined.length>100000)throw Error('As anotações ultrapassam 100 mil caracteres. Reduza o texto ou anexe um documento de referência.')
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
async function waitForManusTask(taskId,kind){
 while(true){
  const result=await api('ai/status?task='+encodeURIComponent(taskId))
  if(result.state==='completed'||result.state==='failed'){
   if(Number.isInteger(result.left)){me.left=result.left;status()}
   if(result.state==='failed')throw Error(result.error||'A tarefa da Manus não foi concluída.')
   return result
  }
  if(kind==='transcription')$('notesStatus').textContent=result.progress||'A Manus está transcrevendo o áudio…'
  else message(result.progress||'A Manus está organizando as informações e preenchendo os campos…')
  await new Promise(resolve=>setTimeout(resolve,2500))
 }
}
async function transcribe(file,name){
 if(file.size>25*1024*1024)throw Error('O áudio ultrapassa 25 MB. Reduza ou divida o arquivo.')
 const form=new FormData();form.append('file',file,name)
 const response=await fetch('/transcribe',{method:'POST',body:form,credentials:'same-origin',cache:'no-store'})
 const data=await response.json().catch(()=>({}))
 if(response.status===401){location.replace('/entrar?login=expired');throw Error('Sua sessão expirou.')}
 if(!response.ok)throw Error(data.error||'Não foi possível enviar o áudio para a Manus.')
 me.left=data.left;status()
 const completed=await waitForManusTask(data.taskId,'transcription')
 return completed.text
}
$('notesUpload').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 if(busy)return
 busy=true
 try{
  const ext=fileExtension(file)
  const isVideo=file.type.startsWith('video/')||['mp4','mov','m4v','mpeg'].includes(ext)
  if(!isVideo&&(['mp3','wav','m4a','aac','ogg','webm','mpga'].includes(ext)||file.type.startsWith('audio/'))){
   check();if(!confirm('Transcrever este áudio custa 10 orbs. Continuar?'))return;$('notesStatus').textContent='Enviando áudio para transcrição…'
   const text=await transcribe(file,file.name)
   appendNotes(text,'Transcrição de '+file.name)
   message('Áudio transcrito. Revise a transcrição e clique em Organizar e preencher.')
  }else if(isVideo){
   check();if(!confirm('Transcrever o áudio deste vídeo custa 10 orbs. Continuar?'))return;$('notesStatus').textContent='Preparando o áudio do vídeo…'
   const audio=await extractVideoAudio(file)
   const transcript=await transcribe(audio,file.name.replace(/\.[^.]+$/,'')+'.webm')
   appendNotes(transcript,'Transcrição do vídeo '+file.name)
   message('Áudio do vídeo transcrito. Revise o texto antes de preencher.')
  }else{
   if(file.size>MAX_AI_REFERENCE_FILE_BYTES)throw Error('Cada documento de referência pode ter até 25 MB.')
   let text=''
   try{text=await readLocalDocument(file)}catch(readError){
    if(['pdf','docx','txt','md','html','htm'].includes(ext)){
     addAiReferenceFile(file)
     $('notesStatus').textContent='Arquivo original anexado. O conteúdo completo será enviado à Manus somente quando você clicar em Organizar e preencher.'
     message('Documento anexado para análise direta da IA, sem copiar o conteúdo para o campo de anotações.')
     return
    }
    throw readError
   }
   const existing=$('notes').value.trim()
   const combined=existing?(existing+'\n\n--- Conteúdo de '+file.name+' ---\n'+text):text
   if(!text.trim()||combined.length>AI_INLINE_MATERIAL_LIMIT){
    addAiReferenceFile(file)
    $('notesStatus').textContent='Arquivo original anexado ('+file.name+'). O documento completo será enviado à Manus quando você solicitar o preenchimento.'
    message('Documento grande anexado diretamente para análise da IA. O conteúdo integral não será cortado.')
   }else{
    appendNotes(text,'Conteúdo de '+file.name)
    message('Material adicionado às anotações. Você pode editar o texto antes de enviar.')
   }
  }
 }catch(err){console.error('BuroKratos material upload failed',err);$('notesStatus').textContent='Não foi possível adicionar este material.';message(err?.message||'Falha ao processar arquivo.')}
 finally{busy=false;$('notesUpload').value=''}
}
const payload=()=>({template:structuredSections.length?buildStructuredTemplate(false):t.value,raw:dirty?t.value:raw,values:v,title:title.value,titleBase:titleBase.value,includeToday:$('includeToday').checked,nomenclatureSelections})
$('generate').onclick=guard(async()=>{
 if(!templateLoaded)throw Error('Importe um template para começar. A ajuda com IA é opcional.')
 if(dirty)scan()
 requireDocumentName()
 check()
 const notes=$('notes').value.trim()
 if(!notes&&!aiReferenceFiles.length&&!Object.values(v).some(x=>String(x||'').trim()))throw Error('As anotações são opcionais. Para preencher com IA, adicione material ou preencha ao menos um campo.')
 const original=JSON.stringify(payload())
 $('generate').disabled=true;message('Enviando a solicitação para a Manus…')
 let task
 if(aiReferenceFiles.length||notes.length>AI_INLINE_MATERIAL_LIMIT){
  const form=new FormData()
  form.append('payload',JSON.stringify({...payload(),notes}))
  aiReferenceFiles.forEach(file=>form.append('files',file,file.name))
  task=await api('ai',form)
 }else{
  task=await api('ai',{...payload(),notes})
 }
 me.left=task.left;status()
 const result=await waitForManusTask(task.taskId,'generation')
 aiReferenceFiles=[]
 renderAiReferenceFiles()
 $('notesStatus').textContent='Materiais enviados e processados. Você pode anexar novos arquivos para outra solicitação.'
 if(original!==JSON.stringify(payload())&&!confirm('O documento mudou durante a geração. Aplicar as sugestões?'))return
 previous=v;v=result.values;previewPageIndex=0;render();mode(false);$('undo').hidden=false
 await refreshPreviewAfterAI()
 message('Preenchimento concluído. As páginas foram recalculadas automaticamente. Confira o documento antes de salvar.')
})
$('undo').onclick=()=>{v=previous;render();$('undo').hidden=true;message('Geração desfeita.')}
function replaceDocxTextRange(nodes,start,end,replacement){
 if(!nodes.length)return
 const lengths=nodes.map(node=>(node.textContent||'').length)
 const total=lengths.reduce((sum,value)=>sum+value,0)
 start=Math.max(0,Math.min(total,Number(start)||0))
 end=Math.max(start,Math.min(total,Number(end)||0))
 if(start===end){
  let cursor=0
  for(let i=0;i<nodes.length;i++){
   const next=cursor+lengths[i]
   if(start<next||(start===next&&i===nodes.length-1)){
    const value=nodes[i].textContent||''
    nodes[i].textContent=value.slice(0,start-cursor)+replacement+value.slice(start-cursor)
    if(/^\s|\s$/.test(nodes[i].textContent))nodes[i].setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')
    return
   }
   cursor=next
  }
  return
 }
 let cursor=0,startIndex=nodes.length-1,startOffset=lengths.at(-1),endIndex=nodes.length-1,endOffset=lengths.at(-1)
 for(let i=0;i<nodes.length;i++){
  const next=cursor+lengths[i]
  if(start<next){startIndex=i;startOffset=start-cursor;break}
  cursor=next
 }
 cursor=0
 for(let i=0;i<nodes.length;i++){
  const next=cursor+lengths[i]
  if(end<=next){endIndex=i;endOffset=end-cursor;break}
  cursor=next
 }
 const first=nodes[startIndex],last=nodes[endIndex]
 if(startIndex===endIndex){
  const value=first.textContent||''
  first.textContent=value.slice(0,startOffset)+replacement+value.slice(endOffset)
  if(/^\s|\s$/.test(first.textContent))first.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')
  return
 }
 const firstText=first.textContent||''
 first.textContent=firstText.slice(0,startOffset)+replacement
 for(let i=startIndex+1;i<endIndex;i++)nodes[i].textContent=''
 const lastText=last.textContent||''
 last.textContent=lastText.slice(endOffset)
 if(/^\s|\s$/.test(first.textContent))first.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')
}
function insertLastRenderedPageBreakAt(paragraph,offset,xml,W){
 const contentNodes=Array.from(paragraph.getElementsByTagName('*')).filter(node=>['t','br','tab'].includes(node.localName))
 let cursor=0
 for(const contentNode of contentNodes){
  const value=contentNode.localName==='t'?(contentNode.textContent||''):(contentNode.localName==='br'?'\\n':'\\t')
  const next=cursor+value.length
  if(offset<=next){
   const local=Math.max(0,Math.min(value.length,offset-cursor))
   let run=contentNode.parentNode
   while(run&&run!==paragraph&&run.localName!=='r')run=run.parentNode
   if(!run)return false
   const marker=xml.createElementNS(W,'w:lastRenderedPageBreak')
   if(contentNode.localName!=='t'){run.insertBefore(marker,local===0?contentNode:contentNode.nextSibling);return true}
   if(local===0){run.insertBefore(marker,contentNode);return true}
   if(local===value.length){run.insertBefore(marker,contentNode.nextSibling);return true}
   const tail=xml.createElementNS(W,'w:t')
   tail.textContent=value.slice(local)
   if(/^\\s|\\s$/.test(tail.textContent))tail.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')
   contentNode.textContent=value.slice(0,local)
   run.insertBefore(marker,contentNode.nextSibling)
   run.insertBefore(tail,marker.nextSibling)
   return true
  }
  cursor=next
 }
 return false
}
function addAutoPageBreakMarkers(xml,body,docxState){
 const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
 const pageWidth=Math.max(1,Number(documentPage.width)||11906)
 const pageHeight=Math.max(1,Number(documentPage.height)||16838)
 const marginLeft=Math.round((Number(documentMargins.left)||2.5)*567)
 const marginRight=Math.round((Number(documentMargins.right)||2.5)*567)
 const marginTop=Math.round((Number(documentMargins.top)||2.5)*567)
 const marginBottom=Math.round((Number(documentMargins.bottom)||2.5)*567)
 const contentWidth=Math.max(1,pageWidth-marginLeft-marginRight)
 const contentHeight=Math.max(1,pageHeight-marginTop-marginBottom)
 const capacity=estimateDocxPageCapacity({contentWidthTwips:contentWidth,contentHeightTwips:contentHeight,fontSizeHalfPoints:24})
 const markers=Array.from(body.getElementsByTagName('*')).filter(node=>node.localName==='lastRenderedPageBreak')
 markers.forEach(node=>node.parentNode?.removeChild(node))
 const paragraphs=Array.from(body.getElementsByTagName('*')).filter(node=>node.localName==='p')
 let usedLines=0,inserted=0
 for(const paragraph of paragraphs){
  const contentNodes=Array.from(paragraph.getElementsByTagName('*')).filter(node=>['t','br','tab'].includes(node.localName))
  const text=contentNodes.map(node=>node.localName==='t'?(node.textContent||''):node.localName==='br'?'\\n':'\\t').join('')
  const pageBreakBefore=Array.from(paragraph.getElementsByTagName('*')).some(node=>node.localName==='pageBreakBefore')
  const manualBreak=Array.from(paragraph.getElementsByTagName('*')).some(node=>node.localName==='br'&&(node.getAttributeNS(W,'type')||node.getAttribute('w:type'))==='page')
  if(pageBreakBefore)usedLines=0
  const drawingCount=Array.from(paragraph.getElementsByTagName('*')).filter(node=>node.localName==='drawing').length
  if(!text.trim()){
   if(drawingCount){
    const imageHeightTwips=Array.from(paragraph.getElementsByTagName('*')).filter(node=>node.localName==='extent').reduce((sum,node)=>sum+(Number(node.getAttribute('cy'))||0)/635,0)
    usedLines+=imageHeightTwips>0?Math.max(4,Math.ceil(imageHeightTwips/300)):Math.max(4,Math.ceil(capacity.linesPerPage*.18))
   }
   else if(!manualBreak)usedLines+=.35
   if(manualBreak)usedLines=0
   continue
  }
  const breaks=calculateDocxPageBreakOffsets(text,capacity,usedLines)
  for(const offset of breaks.offsets.slice().sort((a,b)=>b-a)){
   if(insertLastRenderedPageBreakAt(paragraph,offset,xml,W))inserted++
  }
  usedLines=breaks.linesUsed+.35
  if(manualBreak||Array.from(paragraph.getElementsByTagName('*')).some(node=>node.localName==='sectPr'))usedLines=0
 }
 return inserted
}
function applyOriginalDocxPageLayout(xml,body,W){
 const wa=(node,name,value)=>node.setAttributeNS(W,'w:'+name,String(value))
 const sections=Array.from(xml.getElementsByTagName('*')).filter(node=>node.localName==='sectPr')
 if(!sections.length){
  const section=xml.createElementNS(W,'w:sectPr')
  body.appendChild(section);sections.push(section)
 }
 const insertOrdered=(section,name,precedence)=>{
  let node=Array.from(section.children||[]).find(child=>child.localName===name)
  if(!node){
   node=xml.createElementNS(W,'w:'+name)
   const before=Array.from(section.children||[]).find(child=>precedence.includes(child.localName))
   section.insertBefore(node,before||null)
  }
  return node
 }
 const pageWidth=Math.max(1,Math.round(Number(documentPage.width)||11906))
 const pageHeight=Math.max(1,Math.round(Number(documentPage.height)||16838))
 const twips=value=>Math.round(Math.max(0,Math.min(20,Number(value)||0))*567)
 sections.forEach(section=>{
  const pageSize=insertOrdered(section,'pgSz',['pgMar','cols','titlePg','textDirection','docGrid'])
  wa(pageSize,'w',pageWidth);wa(pageSize,'h',pageHeight)
  if(pageWidth>pageHeight)wa(pageSize,'orient','landscape')
  else{pageSize.removeAttributeNS(W,'orient');pageSize.removeAttribute('w:orient')}
  const pageMargins=insertOrdered(section,'pgMar',['cols','titlePg','textDirection','docGrid'])
  ;[['top',documentMargins.top],['right',documentMargins.right],['bottom',documentMargins.bottom],['left',documentMargins.left]].forEach(([side,value])=>wa(pageMargins,side,twips(value)))
 })
}
async function buildOriginalDocxBlob(){
 const module=await import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm')
 const JSZip=module.default||module
 const zip=await JSZip.loadAsync(docxTemplateState.buffer.slice(0))
 const entry=zip.file('word/document.xml')
 if(!entry)throw Error('O arquivo Word original não contém word/document.xml.')
 const xml=new DOMParser().parseFromString(await entry.async('text'),'application/xml')
 if(xml.getElementsByTagName('parsererror').length)throw Error('Não foi possível editar a estrutura XML do Word original.')
 const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
 const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
 const REL='http://schemas.openxmlformats.org/package/2006/relationships'
 const CT='http://schemas.openxmlformats.org/package/2006/content-types'
 const WP='http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'
 const A='http://schemas.openxmlformats.org/drawingml/2006/main'
 const PIC='http://schemas.openxmlformats.org/drawingml/2006/picture'
 const el=(ns,name)=>xml.createElementNS(ns,name)
 const wa=(node,name,value)=>node.setAttributeNS(W,'w:'+name,String(value))
 const children=(node,name)=>Array.from(node?.children||[]).filter(child=>child.localName===name)
 const setParagraphFont=(paragraph,format={})=>{
  if(!paragraph||!format||typeof format!=='object')return
  const runs=Array.from(paragraph.getElementsByTagName('*')).filter(node=>node.localName==='r')
  runs.forEach(run=>{
   let properties=children(run,'rPr')[0]
   if(!properties){properties=el(W,'w:rPr');run.insertBefore(properties,run.firstChild)}
   if(FIELD_FONT_FAMILIES.includes(format.family)){
    let fonts=children(properties,'rFonts')[0]
    if(!fonts){fonts=el(W,'w:rFonts');properties.insertBefore(fonts,properties.firstChild)}
    ;['ascii','hAnsi','eastAsia','cs'].forEach(attribute=>wa(fonts,attribute,format.family))
   }
   const style=FIELD_FONT_STYLES.find(item=>item.value===format.style)
   if(style){
    ;[['b',style.bold],['bCs',style.bold],['i',style.italic],['iCs',style.italic]].forEach(([tag,enabled])=>{
     let node=children(properties,tag)[0]
     if(!node){node=el(W,'w:'+tag);properties.appendChild(node)}
     wa(node,'val',enabled?'1':'0')
    })
    let underline=children(properties,'u')[0]
    if(!underline){underline=el(W,'w:u');properties.appendChild(underline)}
    wa(underline,'val',style.underline?'single':'none')
   }
   if(Number.isFinite(Number(format.size))&&Number(format.size)>=1&&Number(format.size)<=200){
    const halfPoints=Math.round(Number(format.size)*2)
    ;['sz','szCs'].forEach(tag=>{
     let node=children(properties,tag)[0]
     if(!node){node=el(W,'w:'+tag);properties.appendChild(node)}
     wa(node,'val',halfPoints)
    })
   }
  })
 }
 const paragraphNodes=Array.from(xml.getElementsByTagName('*')).filter(node=>node.localName==='p')
 const editsByParagraph=new Map()
 for(const edit of docxTemplateState.edits||[]){
  if(!editsByParagraph.has(edit.paragraphIndex))editsByParagraph.set(edit.paragraphIndex,[])
  editsByParagraph.get(edit.paragraphIndex).push(edit)
 }
 for(let index=0;index<paragraphNodes.length;index++){
  const paragraph=paragraphNodes[index]
  const nodes=Array.from(paragraph.getElementsByTagName('*')).filter(node=>node.localName==='t')
  if(!nodes.length)continue
  const edits=(editsByParagraph.get(index)||[]).slice().sort((a,b)=>b.localStart-a.localStart)
  for(const edit of edits){
   const value=String(v[edit.key]??'').trim()||'[INFORMAR]'
   replaceDocxTextRange(nodes,edit.localStart,edit.localStart+edit.length,String(edit.prefix||'')+value+String(edit.suffix||''))
  }
  const current=nodes.map(node=>node.textContent||'').join('')
  const tokens=Array.from(current.matchAll(/\{\{([\p{L}][\p{L}\d_ -]{0,59})\}\}/gu))
  for(const token of tokens.reverse()){
   const value=String(v[token[1]]??'').trim()||'[INFORMAR]'
   replaceDocxTextRange(nodes,token.index,token.index+token[0].length,value)
  }
  const selectedFormat=edits.map(edit=>fieldFormatting[edit.key]).find(Boolean)||tokens.map(token=>fieldFormatting[token[1]]).find(Boolean)
  if(selectedFormat)setParagraphFont(paragraph,selectedFormat)
 }
 const body=Array.from(xml.getElementsByTagName('*')).find(node=>node.localName==='body')
 if(!body)throw Error('Não foi possível localizar a área principal do Word.')
 let section=children(body,'sectPr')[0]||null
 if(!section){
  const lastParagraph=Array.from(body.getElementsByTagName('*')).reverse().find(node=>node.localName==='p')
  const pPr=lastParagraph&&children(lastParagraph,'pPr')[0]
  section=pPr&&children(pPr,'sectPr')[0]||null
  if(section){section.parentNode.removeChild(section);body.appendChild(section)}
 }
 const insertBodyNode=node=>body.insertBefore(node,section||null)
 const insertAfter=(reference,node)=>{
  if(!reference?.parentNode)return insertBodyNode(node)
  reference.parentNode.insertBefore(node,reference.nextSibling)
 }
 const topLevelNode=node=>{
  let current=node
  while(current?.parentNode&&current.parentNode!==body)current=current.parentNode
  return current?.parentNode===body?current:null
 }
 const addedHeadingNodes=new Map(),afterAnchor=new Map()
 const makePageBreakParagraph=()=>{
  const paragraph=el(W,'w:p'),run=el(W,'w:r'),br=el(W,'w:br')
  wa(br,'type','page');run.appendChild(br);paragraph.appendChild(run)
  return paragraph
 }
 const resolveAnchorNode=anchorId=>{
  if(!anchorId||anchorId==='start'||anchorId==='end')return null
  if(addedHeadingNodes.has(anchorId))return topLevelNode(addedHeadingNodes.get(anchorId))
  const heading=templateHeadings(t.value).find(item=>item.id===anchorId)
  if(!heading)return null
  const edit=heading.field?(docxTemplateState.edits||[]).find(item=>item.key===heading.field):null
  let paragraph=edit?paragraphNodes[edit.paragraphIndex]:null
  if(!paragraph){
   const candidate=String(heading.field?(v[heading.field]||heading.text):heading.text||'').trim()
   paragraph=paragraphNodes.find(node=>Array.from(node.getElementsByTagName('*')).filter(child=>child.localName==='t').map(child=>child.textContent||'').join('').trim()===candidate)||null
  }
  return paragraph?topLevelNode(paragraph):null
 }
 const insertPlacedNode=(item,node)=>{
  const anchorId=item.anchor||'end'
  let cursor=null
  if(anchorId==='start'){
   cursor=afterAnchor.get('start')||null
   if(cursor)insertAfter(cursor,node)
   else{
    const first=Array.from(body.children).find(child=>child!==section)
    body.insertBefore(node,first||section||null)
   }
   afterAnchor.set('start',node)
  }else{
   const anchor=resolveAnchorNode(anchorId)
   cursor=afterAnchor.get(anchorId)||anchor
   if(cursor){
    if(item.newPage){const pageBreak=makePageBreakParagraph();insertAfter(cursor,pageBreak);cursor=pageBreak}
    insertAfter(cursor,node)
   }else{
    if(item.newPage)insertBodyNode(makePageBreakParagraph())
    insertBodyNode(node)
   }
   afterAnchor.set(anchorId,node)
  }
  if(item.headingId)addedHeadingNodes.set(item.headingId,node)
  if(item.id)addedHeadingNodes.set(item.id,node)
  return node
 }
 const makeTextParagraph=(text,bold=false)=>{
  const paragraph=el(W,'w:p'),run=el(W,'w:r')
  if(bold){const rPr=el(W,'w:rPr'),b=el(W,'w:b');rPr.appendChild(b);run.appendChild(rPr)}
  const lines=String(text??'').split(/\r?\n/)
  lines.forEach((line,index)=>{
   if(index){const br=el(W,'w:br');run.appendChild(br)}
   const node=el(W,'w:t');node.textContent=line
   if(/^\s|\s$/.test(line))node.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')
   run.appendChild(node)
  })
  paragraph.appendChild(run)
  return paragraph
 }
 const setParagraphText=(paragraph,value)=>{
   let textNodes=Array.from(paragraph.getElementsByTagName('*')).filter(node=>node.localName==='t')
   if(!textNodes.length){const run=el(W,'w:r'),text=el(W,'w:t');run.appendChild(text);paragraph.appendChild(run);textNodes=[text]}
   const current=textNodes.map(node=>node.textContent||'').join('')
   replaceDocxTextRange(textNodes,0,current.length,String(value??''))
  }
  for(const section of docxTemplateState.sections||[]){
   if(section.deleted)continue
   const headingParagraph=paragraphNodes[section.headingParagraphIndex]
   if(headingParagraph&&section.titleField){
    const headingValue=String(v[section.titleField]??section.label).trim()||section.label
    setParagraphText(headingParagraph,headingValue)
   }
   const sectionFormat=fieldFormatting[section.key]||{}
   if(Object.keys(sectionFormat).length){
    setParagraphFont(headingParagraph,sectionFormat)
    ;(section.paragraphIndexes||[]).forEach(index=>setParagraphFont(paragraphNodes[index],sectionFormat))
   }
   const value=String(v[section.key]??'').trim()||'[INFORMAR]'
   const pieces=value.split(/\n+/).map(part=>part.trim()).filter(Boolean)
   const targets=(section.paragraphIndexes||[]).map(index=>paragraphNodes[index]).filter(Boolean)
   if(targets.length){
    const output=pieces.length?pieces:['[INFORMAR]']
    output.forEach((part,index)=>{
     if(index<targets.length)setParagraphText(targets[index],part)
     else{
      const clone=targets.at(-1).cloneNode(true)
      setParagraphText(clone,part)
      insertAfter(topLevelNode(targets.at(-1)),clone)
      targets.push(clone)
     }
    })
    for(let index=output.length;index<targets.length;index++)setParagraphText(targets[index],'')
   }else{
    const heading=paragraphNodes[section.headingParagraphIndex]
    const anchor=heading&&topLevelNode(heading)
    if(anchor&&value){
     const paragraph=makeTextParagraph(value)
     setParagraphFont(paragraph,sectionFormat)
     insertAfter(anchor,paragraph)
    }
   }
  }
  const deletedOriginalSections=(docxTemplateState.sections||[])
   .filter(item=>item.deleted&&Number.isInteger(item.headingParagraphIndex))
   .sort((a,b)=>a.headingParagraphIndex-b.headingParagraphIndex)
  for(const deletedSection of deletedOriginalSections){
   const startNode=topLevelNode(paragraphNodes[deletedSection.headingParagraphIndex])
   if(!startNode?.parentNode)continue
   const nextActive=(docxTemplateState.sections||[])
    .filter(item=>!item.deleted&&Number.isInteger(item.headingParagraphIndex)&&item.headingParagraphIndex>deletedSection.headingParagraphIndex)
    .sort((a,b)=>a.headingParagraphIndex-b.headingParagraphIndex)[0]
   const endNode=nextActive?topLevelNode(paragraphNodes[nextActive.headingParagraphIndex]):section
   const topLevel=Array.from(body.children)
   const startIndex=topLevel.indexOf(startNode)
   const endIndex=endNode?topLevel.indexOf(endNode):topLevel.length
   if(startIndex<0)continue
   for(const node of topLevel.slice(startIndex,endIndex<0?topLevel.length:endIndex)){
    const keepsSectionProperties=node.localName==='sectPr'||Array.from(node.getElementsByTagName('*')).some(child=>child.localName==='sectPr')
    if(!keepsSectionProperties)node.remove()
   }
  }
  const stylesEntry=zip.file('word/styles.xml')
 const stylesXml=stylesEntry?new DOMParser().parseFromString(await stylesEntry.async('text'),'application/xml'):null
 const headingStyleId=level=>{
  if(!stylesXml)return ''
  const styles=Array.from(stylesXml.getElementsByTagName('*')).filter(node=>node.localName==='style')
  for(const style of styles){
   const styleId=style.getAttributeNS(W,'styleId')||style.getAttribute('w:styleId')||''
   const nameNode=Array.from(style.getElementsByTagName('*')).find(node=>node.localName==='name')
   const name=nameNode?.getAttributeNS(W,'val')||nameNode?.getAttribute('w:val')||''
   const combined=styleId+' '+name
   const match=combined.match(/(?:heading|t[ií]tulo)\s*([1-3])|(?:heading|t[ií]tulo)([1-3])/i)
   if(match&&Number(match[1]||match[2])===level)return styleId
  }
  return ''
 }
 const makeHeadingParagraph=item=>{
  const paragraph=el(W,'w:p'),pPr=el(W,'w:pPr'),styleId=headingStyleId(item.level)
  if(styleId){const pStyle=el(W,'w:pStyle');wa(pStyle,'val',styleId);pPr.appendChild(pStyle)}
  else{const outline=el(W,'w:outlineLvl');wa(outline,'val',Math.max(0,item.level-1));pPr.appendChild(outline)}
  paragraph.appendChild(pPr)
  const run=el(W,'w:r')
  if(!styleId){
   const rPr=el(W,'w:rPr'),bold=el(W,'w:b'),size=el(W,'w:sz')
   wa(size,'val',item.level===1?32:item.level===2?28:24);rPr.append(bold,size);run.appendChild(rPr)
  }
  const text=el(W,'w:t');text.textContent=String(v[item.key]??item.text??'Título').trim()||'Título'
  run.appendChild(text);paragraph.appendChild(run)
  return paragraph
 }
 const pageWidthTwips=Math.max(1,Number(documentPage.width)||11906)
 const marginLeftTwips=Math.round((Number(documentMargins.left)||2.5)*567)
 const marginRightTwips=Math.round((Number(documentMargins.right)||2.5)*567)
 const contentWidthTwips=Math.max(1,pageWidthTwips-marginLeftTwips-marginRightTwips)
 const makeTableNode=(rows,widthPercent,closed)=>{
  const columnCount=Math.max(1,...rows.map(row=>row.length))
  const widthTwips=Math.max(1,Math.min(contentWidthTwips,Math.round(contentWidthTwips*Math.max(20,Math.min(100,widthPercent||100))/100)))
  const baseWidth=Math.floor(widthTwips/columnCount)
  const table=el(W,'w:tbl'),properties=el(W,'w:tblPr'),tableWidth=el(W,'w:tblW')
  wa(tableWidth,'w',widthTwips);wa(tableWidth,'type','dxa');properties.appendChild(tableWidth)
  const layout=el(W,'w:tblLayout');wa(layout,'type','fixed');properties.appendChild(layout)
  if(widthPercent<100){const alignment=el(W,'w:jc');wa(alignment,'val','center');properties.appendChild(alignment)}
  const borders=el(W,'w:tblBorders')
  const borderNames=['top','left','bottom','right','insideH','insideV']
  for(const name of borderNames){
   const border=el(W,'w:'+name)
   const visible=closed?['top','left','bottom','right'].includes(name):['top','bottom','insideH'].includes(name)
   wa(border,'val',visible?'single':'nil')
   if(visible){wa(border,'sz',closed?10:(name==='insideH'?4:8));wa(border,'space',0);wa(border,'color',closed?'333333':'777777')}
   borders.appendChild(border)
  }
  properties.appendChild(borders)
  const margins=el(W,'w:tblCellMar')
  for(const name of ['top','left','bottom','right']){
   const side=el(W,'w:'+name);wa(side,'w',name==='left'||name==='right'?120:90);wa(side,'type','dxa');margins.appendChild(side)
  }
  properties.appendChild(margins)
  table.appendChild(properties)
  const grid=el(W,'w:tblGrid')
  for(let col=0;col<columnCount;col++){const column=el(W,'w:gridCol');column.setAttributeNS(W,'w:w',String(col===columnCount-1?widthTwips-baseWidth*(columnCount-1):baseWidth));grid.appendChild(column)}
  table.appendChild(grid)
  rows.forEach((row,rowIndex)=>{
   const tr=el(W,'w:tr')
   if(!closed&&rowIndex===0){
    const trPr=el(W,'w:trPr'),repeatHeader=el(W,'w:tblHeader')
    wa(repeatHeader,'val','true');trPr.appendChild(repeatHeader);tr.appendChild(trPr)
   }
   row.forEach((value,colIndex)=>{
    const cell=el(W,'w:tc'),tcPr=el(W,'w:tcPr'),cellWidth=el(W,'w:tcW')
    wa(cellWidth,'w',colIndex===columnCount-1?widthTwips-baseWidth*(columnCount-1):baseWidth);wa(cellWidth,'type','dxa');tcPr.appendChild(cellWidth)
    if(!closed&&rowIndex===0){const shading=el(W,'w:shd');wa(shading,'fill','F2F2F2');wa(shading,'val','clear');tcPr.appendChild(shading)}
    cell.appendChild(tcPr)
    const values=String(value??'').split(/\r?\n/)
    values.forEach(line=>cell.appendChild(makeTextParagraph(line,!closed&&rowIndex===0)))
    tr.appendChild(cell)
   })
   while(children(tr,'tc').length<columnCount){
    const cell=el(W,'w:tc'),tcPr=el(W,'w:tcPr'),cellWidth=el(W,'w:tcW')
    wa(cellWidth,'w',baseWidth);wa(cellWidth,'type','dxa');tcPr.appendChild(cellWidth);cell.appendChild(tcPr);cell.appendChild(makeTextParagraph(''))
    tr.appendChild(cell)
   }
   table.appendChild(tr)
  })
  return table
 }
 for(const item of docxInsertions){
  let node=null
  if(item.type==='heading'){
   node=makeHeadingParagraph(item)
   if(item.headingId)addedHeadingNodes.set(item.headingId,node)
  }else if(item.type==='table'){
   node=makeTableNode(item.rows||[['']],Number(item.width)||100,false)
  }else if(item.type==='box'){
   node=makeTableNode([[item.text||'']],Number(item.width)||100,true)
  }
  if(node){
   if(item.type==='heading'){
    const matchingSection=(docxTemplateState.sections||[]).find(section=>section.titleField===item.key)
    setParagraphFont(node,fieldFormatting[matchingSection?.key||item.key]||{})
   }
   insertPlacedNode(item,node)
  }
 }
 for(const section of docxTemplateState.sections||[]){
  if(section.paragraphIndexes?.length||!section.headingId)continue
  const heading=addedHeadingNodes.get(section.headingId)
  const value=String(v[section.key]??'').trim()||'[INFORMAR]'
  if(heading&&value){
   const paragraph=makeTextParagraph(value)
   setParagraphFont(paragraph,fieldFormatting[section.key]||{})
   insertAfter(topLevelNode(heading),paragraph)
  }
 }
 let relXml=null,relRoot=null,relationships=[],nextRel=1
 let contentXml=null,contentRoot=null
 let imageNumber=1,docPrNumber=1
 if(documentImages.length){
  const relEntry=zip.file('word/_rels/document.xml.rels')
  relXml=relEntry?new DOMParser().parseFromString(await relEntry.async('text'),'application/xml')
   :new DOMParser().parseFromString('<Relationships xmlns="'+REL+'"></Relationships>','application/xml')
  relRoot=relXml.documentElement
  relationships=Array.from(relRoot.getElementsByTagName('*')).filter(node=>node.localName==='Relationship')
  const usedIds=new Set(relationships.map(node=>node.getAttribute('Id')))
  const contentEntry=zip.file('[Content_Types].xml')
  if(!contentEntry)throw Error('O Word original não contém [Content_Types].xml para registrar as imagens.')
  contentXml=new DOMParser().parseFromString(await contentEntry.async('text'),'application/xml')
  contentRoot=contentXml.documentElement
  const contentDefaults=Array.from(contentRoot.getElementsByTagName('*')).filter(node=>node.localName==='Default')
  const existingMedia=Object.keys(zip.files).filter(path=>/^word\/media\/image\d+\.(?:png|jpg|jpeg)$/i.test(path))
  imageNumber=existingMedia.reduce((max,path)=>Math.max(max,Number(path.match(/image(\d+)/i)?.[1]||0)),0)+1
  const existingDocPr=Array.from(xml.getElementsByTagName('*')).filter(node=>node.localName==='docPr')
  docPrNumber=existingDocPr.reduce((max,node)=>Math.max(max,Number(node.getAttribute('id'))||0),0)+1
  const relForImage=async image=>{
   const extension=image.file.type==='image/png'?'png':'jpg'
   const filename='image'+imageNumber+'.'+extension;imageNumber++
   const relationshipId=(()=>{let id;do{id='rId'+nextRel++}while(usedIds.has(id));usedIds.add(id);return id})()
   const relationship=relXml.createElementNS(REL,'Relationship')
   relationship.setAttribute('Id',relationshipId)
   relationship.setAttribute('Type',R+'/image')
   relationship.setAttribute('Target','media/'+filename)
   relRoot.appendChild(relationship)
   if(!contentDefaults.some(node=>(node.getAttribute('Extension')||'').toLowerCase()===extension)){
    const def=contentXml.createElementNS(CT,'Default')
    def.setAttribute('Extension',extension);def.setAttribute('ContentType',extension==='png'?'image/png':'image/jpeg')
    contentRoot.appendChild(def)
    contentDefaults.push(def)
   }
   zip.file('word/media/'+filename,await image.file.arrayBuffer())
   return relationshipId
  }
  const makeImageParagraph=async image=>{
   const bitmap=await createImageBitmap(image.file)
   const imageWidthRatio=Math.max(.1,Math.min(1,(Number(image.width)||70)/100))
   const maxWidthEmu=contentWidthTwips*635*imageWidthRatio
   let cx=Math.max(1,Math.round(maxWidthEmu))
   let cy=Math.max(1,Math.round(cx*bitmap.height/bitmap.width))
   const contentHeightTwips=Math.max(1,(Number(documentPage.height)||16838)-Math.round((documentMargins.top+documentMargins.bottom)*567))
   const maxHeightEmu=contentHeightTwips*635
   if(cy>maxHeightEmu){const factor=maxHeightEmu/cy;cx=Math.max(1,Math.round(cx*factor));cy=Math.max(1,Math.round(cy*factor))}
   bitmap.close?.()
   const relationshipId=await relForImage(image)
   const paragraph=el(W,'w:p'),pPr=el(W,'w:pPr'),align=el(W,'w:jc')
   wa(align,'val',image.alignment==='left'?'left':image.alignment==='right'?'right':'center')
   pPr.appendChild(align);paragraph.appendChild(pPr)
   const run=el(W,'w:r'),drawing=el(W,'w:drawing'),inline=el(WP,'wp:inline')
   for(const side of ['distT','distB','distL','distR'])inline.setAttribute(side,'0')
   const extent=el(WP,'wp:extent');extent.setAttribute('cx',String(cx));extent.setAttribute('cy',String(cy));inline.appendChild(extent)
   const docPr=el(WP,'wp:docPr');docPr.setAttribute('id',String(docPrNumber++));docPr.setAttribute('name',image.filename||'Imagem');docPr.setAttribute('descr',image.filename||'Imagem');inline.appendChild(docPr)
   const frame=el(WP,'wp:cNvGraphicFramePr'),locks=el(A,'a:graphicFrameLocks');locks.setAttribute('noChangeAspect','1');frame.appendChild(locks);inline.appendChild(frame)
   const graphic=el(A,'a:graphic'),graphicData=el(A,'a:graphicData');graphicData.setAttribute('uri',PIC)
   const picture=el(PIC,'pic:pic'),nonVisual=el(PIC,'pic:nvPicPr'),nonVisualProps=el(PIC,'pic:cNvPr')
   nonVisualProps.setAttribute('id','0');nonVisualProps.setAttribute('name',image.filename||'Imagem');nonVisual.appendChild(nonVisualProps);nonVisual.appendChild(el(PIC,'pic:cNvPicPr'));picture.appendChild(nonVisual)
   const fill=el(PIC,'pic:blipFill'),blip=el(A,'a:blip');blip.setAttributeNS(R,'r:embed',relationshipId);fill.appendChild(blip)
   const stretch=el(A,'a:stretch');stretch.appendChild(el(A,'a:fillRect'));fill.appendChild(stretch);picture.appendChild(fill)
   const shape=el(PIC,'pic:spPr'),transform=el(A,'a:xfrm'),offset=el(A,'a:off'),pictureExtent=el(A,'a:ext')
   offset.setAttribute('x','0');offset.setAttribute('y','0');pictureExtent.setAttribute('cx',String(cx));pictureExtent.setAttribute('cy',String(cy));transform.append(offset,pictureExtent);shape.appendChild(transform)
   const geometry=el(A,'a:prstGeom');geometry.setAttribute('prst','rect');geometry.appendChild(el(A,'a:avLst'));shape.appendChild(geometry);picture.appendChild(shape)
   graphicData.appendChild(picture);graphic.appendChild(graphicData);inline.appendChild(graphic);drawing.appendChild(inline);run.appendChild(drawing);paragraph.appendChild(run)
   return paragraph
  }
  for(const image of documentImages){
   const node=await makeImageParagraph(image)
   insertPlacedNode({anchor:image.anchor||'end',newPage:Boolean(image.newPage)},node)
  }
  zip.file('word/_rels/document.xml.rels',new XMLSerializer().serializeToString(relXml))
  zip.file('[Content_Types].xml',new XMLSerializer().serializeToString(contentXml))
 }
 if(docxPageBreaks>0){
  for(let i=0;i<docxPageBreaks;i++){
   const paragraph=el(W,'w:p'),run=el(W,'w:r'),br=el(W,'w:br')
   wa(br,'type','page');run.appendChild(br);paragraph.appendChild(run)
   const blank=makeTextParagraph('\u00a0')
   insertBodyNode(paragraph);insertBodyNode(blank)
  }
 }
 applyOriginalDocxPageLayout(xml,body,W)
 const autoPageBreaks=addAutoPageBreakMarkers(xml,body,docxTemplateState)
 docxTemplateState.lastAutoPageBreakCount=autoPageBreaks
 zip.file('word/document.xml',new XMLSerializer().serializeToString(xml))
 return await zip.generateAsync({type:'blob',compression:'DEFLATE'})
}
function fitDocxPreviewPage(page){
 if(!page)return
 const frame=$('paper').closest('.paper-frame')
 page.style.zoom='1'
 const width=Math.max(1,page.offsetWidth||page.getBoundingClientRect().width)
 const availableWidth=Math.max(220,frame.clientWidth-24)
 const scale=Math.max(.25,Math.min(previewZoom,availableWidth/width))
 page.style.zoom=String(scale)
 const label=$('previewZoomLabel')
 if(label)label.textContent=Math.round(scale*100)+'%'
}
function fitVisibleDocxPage(){
 const selector=docxTemplateState
  ?'.docx-wrapper > .docx, .docx-wrapper section.docx, section.docx'
  :'.paper-auto-page'
 const pages=Array.from($('paper').querySelectorAll(selector))
 const page=pages[previewPageIndex]
 if(page)fitDocxPreviewPage(page)
}
async function renderOriginalDocxPreview(version){
 const paper=$('paper'),frame=paper.closest('.paper-frame'),workspace=paper.closest('.workspace')
 let stage=null
 if(version!==previewRenderVersion)return
 workspace?.classList.add('docx-preview-workspace')
 $('previewPagination').hidden=false
 paper.classList.add('docx-preview');frame.classList.add('docx-preview-frame')
 try{
  const blob=await buildOriginalDocxBlob()
  if(version!==previewRenderVersion)return
  const module=await import('https://cdn.jsdelivr.net/npm/docx-preview@0.3.6/+esm')
  const renderAsync=module.renderAsync||module.default?.renderAsync||module.default
  if(typeof renderAsync!=='function')throw Error('Não foi possível iniciar a visualização do Word.')
  stage=document.createElement('div')
  stage.className='docx-preview-stage'
  stage.style.width=Math.max(240,frame.clientWidth-28)+'px'
  frame.append(stage);previewStagingNodes.add(stage)
  await renderAsync(await blob.arrayBuffer(),stage,undefined,{className:'docx',inWrapper:true,ignoreWidth:false,ignoreHeight:false,breakPages:true,ignoreLastRenderedPageBreak:false,renderHeaders:true,renderFooters:true,renderFootnotes:true,renderEndnotes:true})
  if(version!==previewRenderVersion){stage.remove();previewStagingNodes.delete(stage);return}
  const pages=Array.from(stage.querySelectorAll('.docx-wrapper > .docx, .docx-wrapper section.docx, section.docx'))
  const unique=[...new Set(pages)]
  if(!unique.length)throw Error('O Word foi aberto, mas não foi possível identificar as páginas da prévia.')
  const select=$('previewPage');select.replaceChildren()
  unique.forEach((page,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=String(index+1);select.append(option)})
  previewPageIndex=Math.max(0,Math.min(unique.length-1,previewPageIndex))
  unique.forEach(page=>{page.hidden=false;page.style.zoom='1'})
  fitDocxPreviewPage(unique[previewPageIndex])
  select.value=String(previewPageIndex)
  unique.forEach((page,index)=>page.hidden=index!==previewPageIndex)
  $('pageCount').textContent='de '+unique.length
  $('previousPage').disabled=previewPageIndex===0
  $('nextPage').disabled=previewPageIndex>=unique.length-1
  $('addPage').disabled=false
  paper.replaceChildren(...Array.from(stage.childNodes))
  stage.remove();previewStagingNodes.delete(stage)
  fitVisibleDocxPage()
 }catch(error){
  if(stage){stage.remove();previewStagingNodes.delete(stage)}
  if(version!==previewRenderVersion)return
  $('hint').textContent='Não foi possível renderizar a prévia completa: '+(error.message||'erro de leitura')+'. O DOCX original continua preservado na exportação.'
  $('pageCount').textContent='Prévia indisponível'
  $('previousPage').disabled=true;$('nextPage').disabled=true
  $('addPage').disabled=false
 }
}
async function refreshPreviewAfterAI(){
 if(docxTemplateState){
  if(previewDebounceTimer){clearTimeout(previewDebounceTimer);previewDebounceTimer=null}
  const version=++previewRenderVersion
  previewStagingNodes.forEach(node=>node.remove());previewStagingNodes.clear()
  await renderOriginalDocxPreview(version)
  return
 }
 await preview()
}
function changePreviewPage(value){
 const selector=docxTemplateState
  ?'.docx-wrapper > .docx, .docx-wrapper section.docx, section.docx'
  :'.paper-auto-page'
 const pages=Array.from($('paper').querySelectorAll(selector))
 if(!pages.length)return
 previewPageIndex=Math.max(0,Math.min(pages.length-1,Number(value)||0))
 pages.forEach((page,index)=>{page.hidden=index!==previewPageIndex;if(index===previewPageIndex)fitDocxPreviewPage(page)})
 $('previewPage').value=String(previewPageIndex)
 $('previousPage').disabled=previewPageIndex===0
 $('nextPage').disabled=previewPageIndex>=pages.length-1
}
window.addEventListener('resize',fitVisibleDocxPage)
$('previewPage').onchange=()=>changePreviewPage($('previewPage').value)
function changePreviewZoom(delta){
 previewZoom=Math.max(.65,Math.min(1.8,Math.round((previewZoom+delta)*100)/100))
 fitVisibleDocxPage()
}
$('zoomOut').onclick=()=>changePreviewZoom(-.1)
$('zoomIn').onclick=()=>changePreviewZoom(.1)
$('zoomReset').onclick=()=>{previewZoom=1;fitVisibleDocxPage()}
$('previousPage').onclick=()=>changePreviewPage(previewPageIndex-1)
$('nextPage').onclick=()=>changePreviewPage(previewPageIndex+1)
$('addPage').onclick=()=>{
 if(!docxTemplateState){message('A opção de adicionar página está disponível para modelos Word importados (.docx).');return}
 docxPageBreaks++;previewPageIndex=Number($('previewPage').value)||0
 preview();message('Nova página adicionada ao final do documento. O cabeçalho, o rodapé e as configurações da seção original serão mantidos.')
}
async function exportOriginalDocx(){
 const blob=await buildOriginalDocxBlob()
 const url=URL.createObjectURL(blob),anchor=document.createElement('a')
 anchor.download=safeDocumentFilename(title.value)+'.docx';anchor.href=url;anchor.click()
 setTimeout(()=>URL.revokeObjectURL(url),1500)
}
$('pdf').onclick=()=>{if(dirty)scan();requireDocumentName();if(docxTemplateState){message('A prévia do editor não reproduz todos os recursos do Word. Para gerar um PDF fiel ao modelo, baixe o DOCX original preenchido e salve como PDF pelo Word ou LibreOffice.');return}window.print()}
$('docx').onclick=guard(async()=>{
 if(dirty)scan()
 requireDocumentName()
 if(docxTemplateState){
  await exportOriginalDocx()
  message('Documento Word exportado a partir do arquivo original. Formatação, tabelas, imagens, cabeçalhos, rodapés e estrutura originais foram preservados; os novos elementos foram inseridos dentro das margens.')
  return
 }
 const {Document,Packer,Paragraph,TextRun,ImageRun,HeadingLevel,AlignmentType}=await import('https://cdn.jsdelivr.net/npm/docx@9.21.0/+esm')
 const exportSource=structuredSections.length?buildStructuredTemplate(true):t.value
 const lines=String(exportSource??'').split('\n'),hs=templateHeadings(exportSource),byLine=new Map(hs.map(h=>[h.lineIndex,h]))
 const exportSections=structuredSections.filter(section=>!section.deleted)
 const sectionByHeadingLine=new Map()
 if(structuredSections.length)hs.forEach((heading,index)=>{if(exportSections[index])sectionByHeadingLine.set(heading.lineIndex,exportSections[index])})
 const children=[],contentsMarker={insertContents:true}
 const buildImageParagraphs=async anchor=>{
  const blocks=[]
  for(const image of documentImages.filter(item=>item.anchor===anchor)){
   const bitmap=await createImageBitmap(image.file)
   const limit=560*Math.max(.1,Math.min(1,Number(image.width||70)/100))
   const factor=Math.min(limit/bitmap.width,620/bitmap.height)
   const width=Math.max(1,Math.round(bitmap.width*factor)),height=Math.max(1,Math.round(bitmap.height*factor))
   bitmap.close?.()
   const type=image.file.type==='image/png'?'png':'jpg'
   const data=await image.file.arrayBuffer()
   const alignment=image.alignment==='left'?AlignmentType.LEFT:image.alignment==='right'?AlignmentType.RIGHT:AlignmentType.CENTER
   blocks.push(new Paragraph({children:[new ImageRun({data,type,transformation:{width,height}})],alignment,spacing:{before:160,after:220}}))
  }
  return blocks
 }
 const buildContentsParagraphs=()=>{
  const output=[new Paragraph({
   children:[new TextRun({text:'Sumário',font:documentFont,bold:true,size:30})],
   heading:HeadingLevel.HEADING_1,spacing:{before:260,after:160,keepNext:true}
  })]
  hs.forEach(item=>{
   const line=lines[item.lineIndex]||'',match=line.match(/^(#{1,6})\s+(.*)$/)
   const label=match?fill(match[2],v).trim():String(item.field?(v[item.field]||item.text):item.text)
   output.push(new Paragraph({
    children:[new TextRun({text:label,font:documentFont,size:item.level===1?24:item.level===2?22:20})],
    indent:{left:(item.level-1)*360},
    spacing:{after:80}
   }))
  })
  return output
 }
 const resolved=await buildImageParagraphs('start')
 let activeHeading=null,activeFieldKey=null,tocInserted=false
 lines.forEach((line,index)=>{
  const current=byLine.get(index)
  if(current&&activeHeading)children.push({imageAnchor:activeHeading.id})
  if(current){
   activeHeading=current
   const mappedSection=sectionByHeadingLine.get(index)
   activeFieldKey=mappedSection?.key||current.field||null
  }
  const heading=line.match(/^(#{1,6})\s+(.*)$/)
  const placeholderField=!heading?line.match(/\{\{([^{}]+)\}\}/)?.[1]:null
  const fieldFormat=fieldFormatting[placeholderField||activeFieldKey]||{}
  const fieldFont=FIELD_FONT_FAMILIES.includes(fieldFormat.family)?fieldFormat.family:documentFont
  const fieldStyle=FIELD_FONT_STYLES.find(item=>item.value===fieldFormat.style)
  const fieldSize=Number(fieldFormat.size)>0?Math.round(Number(fieldFormat.size)*2):null
  const fieldRunStyle={
   font:fieldFont,
   ...(fieldSize?{size:fieldSize}:{}),
   ...(fieldStyle?{bold:fieldStyle.bold,italics:fieldStyle.italic,...(fieldStyle.underline?{underline:{color:'000000'}}:{})}:{})
  }
  const text=fill(heading?heading[2]:line,v).trim()
  if(!text){children.push(new Paragraph({text:'',spacing:{after:100}}));return}
  if(heading){
   const level=Math.min(3,Number(heading[1].length))
   const style=HeadingLevel['HEADING_'+level]
   const fontSize=level===1?36:level===2?32:28
   children.push(new Paragraph({
    children:[new TextRun({text,...fieldRunStyle,bold:fieldStyle?fieldStyle.bold:true,size:fieldSize||fontSize})],
    heading:style,spacing:{before:level===1?300:240,after:120,keepNext:true}
   }))
   if($('includeContents').checked&&!tocInserted&&level===1){
    children.push(contentsMarker);tocInserted=true
   }
  }else if(/^[-•]\s+/.test(text)){
   children.push(new Paragraph({
    children:[new TextRun({text:text.replace(/^[-•]\s+/,''),...fieldRunStyle,size:fieldSize||24})],
    bullet:{indent:360},spacing:{after:80}
   }))
  }else{
   String(text??'').split('\n').forEach(paragraph=>children.push(new Paragraph({
    children:[new TextRun({text:paragraph,...fieldRunStyle,size:fieldSize||24})],
    spacing:{after:120,line:300}
   })))
  }
 })
 if($('includeContents').checked&&!tocInserted)children.unshift(contentsMarker)
 if(activeHeading)children.push({imageAnchor:activeHeading.id})
 children.push({imageAnchor:'end'})
 for(const child of children){
  if(child.imageAnchor){resolved.push(...await buildImageParagraphs(child.imageAnchor));continue}
  if(child.insertContents){resolved.push(...buildContentsParagraphs());continue}
  resolved.push(child)
 }
 const twips=value=>Math.round(Math.max(.5,Math.min(6,Number(value)||2.5))*567)
 const doc=new Document({
  title:title.value,
  sections:[{properties:{page:{
   margin:{
    top:twips(documentMargins.top),right:twips(documentMargins.right),
    bottom:twips(documentMargins.bottom),left:twips(documentMargins.left)
   },
   size:{width:documentPage.width,height:documentPage.height}
  }},children:resolved}]
 })
 const blob=await Packer.toBlob(doc),url=URL.createObjectURL(blob),a=document.createElement('a')
 a.download=safeDocumentFilename(title.value)+'.docx';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)
 message('Documento Word exportado'+(documentImages.length?' com '+documentImages.length+' imagem(ns).':'')+($('includeContents').checked?' e sumário automático.':'.'))
})

status()
try{
 me=await api('me',null,15000);me.loaded=true;status()
 const saved=sessionStorage.getItem('draft')
 if(saved){const d=JSON.parse(saved);sessionStorage.removeItem('draft');load(d.raw??d.template,'Rascunho recuperado');titleBase.value=d.titleBase||'';$('includeToday').checked=Boolean(d.includeToday);nomenclatureSelections=d.nomenclatureSelections||{};renderNomenclatureFields();updateDocumentName();v=d.values||{};render();$('notes').value=d.notes||''}
 message(me.email?'Importe um template para começar. A ajuda com IA é opcional.':'Entre com seu e-mail para usar o editor.')
}catch(e){me={loaded:true,email:null,ai:false,left:null};status();message(e.message)}

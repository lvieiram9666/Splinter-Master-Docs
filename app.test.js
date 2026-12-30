import test from 'node:test'
import assert from 'node:assert/strict'
import {quota,day} from './quota.js'
import {fields,fill,headings,safeImageFilename,sectionFields} from './model.js'
import {buildDocumentName,safeDocumentFilename,normalizeNomenclature} from './nomenclature.js'
import {detect} from './detect.js'
import {extractDocxParagraphText} from './docx-material.js'
import {estimateDocxPageCapacity,calculateDocxPageBreakOffsets} from './docx-pagination.js'
test('campos repetidos, acentos e lacunas',()=>{
 assert.deepEqual(fields('{{ação}} {{ação}} {{Setor 1}}'),['ação','Setor 1'])
 assert.equal(fill('{{x}} - {{y}}',{x:'A'}),'A - [INFORMAR]')
})
test('nomenclatura salva campos e apresenta somente as opções selecionadas',()=>{
 const parts=normalizeNomenclature([
  {id:'setor',name:'Setor',elements:[{id:'s1',value:'Financeiro'},{id:'s2',value:'Contabilidade'},{id:'s3',value:' '}]},
  {id:'unidade',name:'Unidade',elements:[{id:'u1',value:'Rio de Janeiro'}]},
  {id:'vazio',name:'',elements:[{id:'v1',value:'Ignorar'}]}
 ])
 assert.equal(parts.length,2)
 assert.deepEqual(parts[0].elements.map(x=>x.value),['Financeiro','Contabilidade'])
 assert.equal(buildDocumentName('Relatório mensal',parts,{}),'Relatório mensal')
 assert.equal(buildDocumentName('Relatório mensal',parts,{setor:'Financeiro'}),'Relatório mensal - Setor Financeiro')
 assert.equal(buildDocumentName('Relatório mensal',parts,{setor:'Financeiro',unidade:'Rio de Janeiro'}),'Relatório mensal - Setor Financeiro - Unidade Rio de Janeiro')
 assert.equal(buildDocumentName('',parts,{setor:'Opção inválida'}),'')
 assert.equal(buildDocumentName('Relatório mensal',parts,{},true,new Date('2026-12-27T12:00:00-03:00')),'Relatório mensal - Data 27/12/2026')
 assert.equal(buildDocumentName('Relatório mensal',parts,{setor:'Financeiro'},true,new Date('2026-12-27T12:00:00-03:00')),'Relatório mensal - Data 27/12/2026 - Setor Financeiro')
})
test('reconhece automaticamente títulos estruturados em vários níveis',()=>{
 const source='# Relatório\n\n## Objetivo\n{{objetivo}}\n### Resultados\n{{resultados}}'
 assert.deepEqual(headings(source).map(item=>({level:item.level,text:item.text})),[
  {level:1,text:'Relatório'},{level:2,text:'Objetivo'},{level:3,text:'Resultados'}
 ])
 assert.equal(headings(source)[1].id,'heading-2')
 const open=String.fromCharCode(123,123),close=String.fromCharCode(125,125)
 const detected=detect(source)
 assert.ok(detected.template.includes('# '+open+'Título 1 - Relatório'+close))
 assert.ok(detected.template.includes('## '+open+'Título 2 - Objetivo'+close))
 assert.ok(detected.template.includes('### '+open+'Título 3 - Resultados'+close))
 assert.equal(detected.values['Título 1 - Relatório'],'Relatório')
 assert.equal(detected.values['Título 2 - Objetivo'],'Objetivo')
 assert.equal(detected.values['Título 3 - Resultados'],'Resultados')
 assert.equal(headings(detected.template)[2].field,'Título 3 - Resultados')
})
test('cria campos de preenchimento a partir de títulos e separa o conteúdo de cada seção',()=>{
 const source='# Relatório geral\nTexto de abertura\n\n## Objetivo\nDefinir escopo.\nDescrever finalidade.\n\n### Resultados\nDados apurados.\n\n## Conclusão\n';
 const result=sectionFields(source)
 assert.equal(result.length,4)
 assert.deepEqual(result.map(section=>section.label),['Relatório geral','Objetivo','Resultados','Conclusão'])
 assert.deepEqual(result.map(section=>section.level),[1,2,3,2])
 assert.deepEqual(result.map(section=>section.key),['secao_1','secao_2','secao_3','secao_4'])
 assert.equal(result[0].initial,'Texto de abertura')
 assert.equal(result[1].initial,'Definir escopo.\nDescrever finalidade.')
 assert.equal(result[2].initial,'Dados apurados.')
 assert.equal(result[3].initial,'')
 assert.equal(result[3].initial,'')
 const titleField=sectionFields('# {{titulo}}\nTexto do corpo\n#### Nota não mapeada\n')
 assert.equal(titleField.length,1)
 assert.equal(titleField[0].titleField,'titulo')
})

test('nome de arquivo de imagem remove caminhos e caracteres inseguros',()=>{
 assert.equal(safeImageFilename('../minha foto 01.jpg'),'minha-foto-01.jpg')
})
test('nome exportado é seguro para arquivos locais',()=>{
 assert.equal(safeDocumentFilename('Setor/Financeiro: 2026'),'Setor-Financeiro- 2026')
 assert.equal(safeDocumentFilename('   '),'documento')
})
test('virada em Brasília',()=>{
 assert.equal(day(new Date('2026-12-26T02:59:59Z')),'2026-12-25')
 assert.equal(day(new Date('2026-12-26T03:00:00Z')),'2026-12-26')
})
test('dois usos diários equivalem a vinte orbs com reservas simultâneas e isolamento por usuário',async()=>{
 const q=quota(':memory:')
 const results=await Promise.allSettled(Array.from({length:3},()=>q.use('a',async()=>true)))
 assert.equal(results.filter(result=>result.status==='fulfilled').length,2)
 assert.equal(results[2].reason.status,429)
 assert.equal(q.left('a'),0)
 await assert.rejects(q.use('b',async()=>{throw Error()}))
 assert.equal(q.left('b'),20)
})
import {models} from './model.js'
test('asteriscos distintos e campos nomeados',()=>{
 assert.equal(detect('Nome: * Data: *\n*Cargo*\n*Autor\nNome: *').template,'Nome: {{Nome}} Data: {{Data}}\n{{Cargo}}\n{{Autor}}\nNome: {{Nome 2}}')
})
test('sem asteriscos e com dados existentes',()=>{
 const r=detect('Nome:\nSetor: _____\nData: __/__/____\nLocal: Rio\nObjetivo\n\nResultados\n')
 assert.deepEqual(fields(r.template),['Nome','Setor','Data','Objetivo','Resultados'])
 assert.ok(r.template.includes('Local: Rio'))
 assert.equal(detect('Texto já pronto.').template,'Texto já pronto.\n\n{{Conteúdo}}')
})
test('preserva modelos e transforma os títulos em campos editáveis',()=>{
 for(const model of Object.values(models)){
  const result=detect(model)
  const converted=headings(result.template).filter(item=>item.field?.startsWith('Título '))
  assert.ok(converted.length>0)
  for(const item of converted)assert.ok(result.values[item.field])
 }
 const sample='* item\n**negrito**\n2 * 3\n{{nome}}'
 assert.equal(detect(sample).template,sample)
})
import {readFileSync} from 'node:fs'

test('módulos do editor permanecem publicados como assets do navegador',()=>{
 const ignored=readFileSync(new URL('./.assetsignore',import.meta.url),'utf8').split(String.fromCharCode(10)).map(line=>line.trim())
 for(const file of ['model.js','detect.js','docx-material.js','docx-pagination.js']) assert.equal(ignored.includes(file),false,file+' não pode ser ignorado: o app.js importa esse módulo no navegador')
 const html=readFileSync(new URL('./editor.html',import.meta.url),'utf8')
 const landing=readFileSync(new URL('./index.html',import.meta.url),'utf8')
 const app=readFileSync(new URL('./app.js',import.meta.url),'utf8')
 assert.ok(html.includes('src="/app.js'))
 assert.ok(html.includes('id="login" class="logout-link" href="/logout">Sair</a>'))
 assert.ok(landing.includes('id="loginLink" class="login-link button button-primary" href="/entrar">Entrar</a>'))
 assert.ok(readFileSync(new URL('./style.css',import.meta.url),'utf8').includes('.site-header .login-link:hover'))
 assert.doesNotMatch(landing,/comparison-icon/)
 const workflow=landing.slice(landing.indexOf('<section class="section workflow-section"'),landing.indexOf('<section class="section product-section"'))
 assert.equal((workflow.match(/<svg /g)||[]).length,4)
 assert.ok(workflow.includes('step-icon step-purple')&&workflow.includes('step-icon step-blue')&&workflow.includes('step-icon step-green')&&workflow.includes('step-icon step-ink'))
 assert.doesNotMatch(workflow,/[▤◉✳✓]/)
 assert.ok(readFileSync(new URL('./style.css',import.meta.url),'utf8').includes('.step-icon svg'))
 assert.equal(landing.includes('id="headerCta"'),false)
 assert.equal(landing.includes('Criar documento'),false)
 assert.ok(html.includes('id="imagesUpload"')&&html.includes('id="imageList"'))
 assert.ok(html.includes('id="documentFont"'))
 assert.ok(html.includes('id="documentPageSize"')&&html.includes('id="documentOrientation"'))
 assert.ok(html.includes('id="marginTop"')&&html.includes('id="marginRight"')&&html.includes('id="marginBottom"')&&html.includes('id="marginLeft"'))
 assert.ok(html.includes('id="includeContents"'))
 assert.ok(html.includes('id="headingCreator"')&&html.includes('id="showHeadingCreator"'))
 assert.ok(html.includes('id="headingLevel"')&&html.includes('id="newHeadingText"'))
 assert.ok(html.includes('id="documentPrintStyle"'))
 assert.ok(app.includes('function createContentsPreview'))
 assert.ok(app.indexOf('let documentImages=[]')<app.indexOf('\nrenderImageManager()\n$(\'documentFont\')'))
 assert.ok(app.includes('async function readDocxTemplate(file)'))
 assert.ok(app.includes('headingLevel(paragraph)'))
 assert.ok(app.includes('async function readTemplateDocument(file)'))
 assert.ok(app.includes('const imported=await readTemplateDocument(file)'))
 assert.ok(app.includes('async function readDocxTemplate(file)'))
 assert.ok(app.includes('setDocumentLayout(imported.layout)'))
 assert.ok(app.includes('function updateDocumentLayoutFromControls()'))
 assert.ok(app.includes('function applyOriginalDocxPageLayout(xml,body,W)'))
 assert.ok(app.includes('applyOriginalDocxPageLayout(xml,body,W)'))
 assert.match(app,/function applyOriginalDocxPageLayout\(xml,body,W\)\{\s*const wa=\(node,name,value\)=>node\.setAttributeNS\(W,'w:'\+name,String\(value\)\)/)
 assert.ok(app.includes('async function exportOriginalDocx()'))
 assert.ok(app.includes('async function renderOriginalDocxPreview(version)'))
 assert.ok(app.includes('previewDebounceTimer=setTimeout'))
 assert.ok(app.includes('previewStagingNodes'))
 assert.ok(app.includes('paper.replaceChildren(...Array.from(stage.childNodes))'))
 assert.doesNotMatch(app.slice(app.indexOf('async function renderOriginalDocxPreview(version)'),app.indexOf('function changePreviewPage(value)')),/paper\.replaceChildren\(\)/)
 const editorCss=readFileSync(new URL('./editor.css',import.meta.url),'utf8')
 assert.ok(editorCss.includes('#inputs.inputs{'))
 assert.ok(editorCss.includes('grid-template-columns:minmax(0,1fr)'))
 assert.ok(editorCss.includes('.docx-preview-stage'))
 assert.ok(app.includes('renderHeaders:true,renderFooters:true'))
 assert.ok(app.includes("$('addPage').onclick"))
 assert.ok(app.includes("docxInsertions.push({type:'heading'"))
 assert.ok(app.includes("async function buildOriginalDocxBlob()"))
 assert.ok(app.includes("const makeImageParagraph=async image=>"))
 assert.ok(app.includes("const makeTableNode=(rows,widthPercent,closed)=>"))
 assert.ok(app.includes("function openDocxElementBuilder(type,item=null)"))
 assert.ok(app.includes("$('addOpenTable').onclick"))
 assert.ok(app.includes("$('addClosedBox').onclick"))
 assert.ok(app.includes("contentWidthTwips*635"))
 assert.ok(app.includes('const imageWidthRatio=Math.max(.1,Math.min(1,(Number(image.width)||70)/100))'))
 assert.ok(app.includes('contentWidthTwips:printableWidthTwips'))
 assert.ok(app.includes('contentWidthTwips:imported.layout?.contentWidthTwips||null'))
 assert.ok(app.includes('const contentWidth=Math.max(1,pageWidth-marginLeft-marginRight)'))
 assert.ok(app.includes('contentHeightTwips:printableHeightTwips'))
 assert.ok(app.includes('const readMarginTwips=side=>'))
 assert.ok(app.includes('Math.max(0,Number(raw))'))
 assert.ok(app.includes('const contentHeight=Math.max(1,pageHeight-marginTop-marginBottom)'))
 assert.ok(app.includes('function renderDocxElementManager()'))
 assert.ok(app.includes('function renderDocxTableEditor()'))
 assert.ok(app.includes("if(table)$('docxTableGrid').querySelector('input')?.focus()"))
 assert.ok(app.includes("$('addTableRow').onclick"))
 assert.ok(app.includes("$('addTableColumn').onclick"))
 assert.ok(app.includes("$('removeTableColumn').onclick"))
 assert.ok(html.includes('id="removeTableColumn"'))
 assert.ok(app.includes('image-replace'))
 assert.ok(html.includes('id="docxTableEditor"')&&html.includes('id="docxTableGrid"'))
 assert.ok(html.includes('id="addTableRow"')&&html.includes('id="addTableColumn"'))

 assert.ok(app.includes('function populateDocxAnchorOptions(select,value='))
 assert.ok(app.includes('editingDocxInsertionId'))
 assert.ok(app.includes("item.newPage"))
 assert.ok(app.includes("image.newPage"))
 assert.ok(app.includes('function fitDocxPreviewPage(page)'))
 assert.ok(app.includes('previewZoom'))
 assert.ok(app.includes('Math.min(previewZoom,availableWidth/width)'))
 assert.ok(app.includes('frame.clientWidth-24'))
 assert.ok(app.includes('function changePreviewZoom(delta)'))
 assert.ok(app.includes('let previewZoom=1.15'))
 assert.ok(app.includes('const scale=Math.max(.25,Math.min(previewZoom,availableWidth/width))'))
 assert.ok(html.includes('id="zoomOut"')&&html.includes('id="zoomIn"')&&html.includes('id="zoomReset"'))
 assert.ok(readFileSync(new URL('./editor.css',import.meta.url),'utf8').includes('grid-template-columns:minmax(290px,.72fr) minmax(0,1.28fr)'))
 assert.ok(readFileSync(new URL('./editor.css',import.meta.url),'utf8').includes('.workspace.docx-preview-workspace > .preview-panel'))
 assert.ok(readFileSync(new URL('./editor.css',import.meta.url),'utf8').includes('overflow:visible'))
 assert.ok(app.includes('window.addEventListener(\'resize\',fitVisibleDocxPage)'))
 assert.ok(app.includes("repeatHeader=el(W,'w:tblHeader')"))
 assert.ok(html.includes('id="docxElementAnchor"')&&html.includes('id="docxElementPageMode"'))
 assert.ok(html.includes('id="docxElementList"'))
 assert.ok(readFileSync(new URL('./editor.css',import.meta.url),'utf8').includes('.docx-element-card-controls'))

 assert.ok(app.includes('const rows=pendingTableRows.map(row=>row.map(cell=>String(cell??\'\').trim()))'))
 assert.ok(!app.includes("if(documentImages.length)throw Error('Para manter o modelo Word original intacto"))
 assert.ok(html.includes('id="docxElements"'))
 assert.ok(html.includes('id="addOpenTable"')&&html.includes('id="addClosedBox"'))
 assert.ok(html.includes('id="docxElementContent"')&&html.includes('id="docxElementWidth"'))
 assert.ok(readFileSync(new URL('./editor.css',import.meta.url),'utf8').includes('.docx-elements'))
 assert.ok(html.includes('id="previewPage"')&&html.includes('id="addPage"'))
 assert.ok(readFileSync(new URL('./editor.css',import.meta.url),'utf8').includes('.preview-pagination'))
 assert.ok(app.includes("docxTemplateState=imported.buffer?"))
 assert.ok(app.includes("zip.file('word/document.xml'"))
 assert.ok(app.includes("if(docxTemplateState){\n  await exportOriginalDocx()"))
 assert.ok(app.includes('top:twips(documentMargins.top)'))
 assert.ok(app.includes('font:documentFont'))
 assert.ok(readFileSync(new URL('./editor.css',import.meta.url),'utf8').includes('var(--document-font'))
 assert.ok(html.includes('Adicionar imagem'))
 assert.ok(html.includes('id="docx"')&&html.includes('Baixar DOCX'))
 assert.ok(!html.includes('id="tex"')&&!html.includes('id="saveLocal"'))
 assert.ok(app.includes('mammoth.convertToHtml'))
 assert.ok(app.includes('readPdfTemplate'))
 assert.ok(app.includes('documentImages')&&app.includes('renderImageManager'))
 assert.ok(app.includes("anchor:templateHeadings(t.value).at(-1)?.id||'end'"))
 assert.ok(!app.includes("tex(t.value")&&!app.includes("saveLocal"))
 assert.ok(html.includes('id="titleBase"')&&html.includes('required'))
 assert.ok(html.includes('id="title"')&&html.includes('readonly'))
 assert.ok(html.includes('id="includeToday"')&&html.includes('data de hoje'))
 assert.ok(html.includes('Adicionar campo'))
 assert.ok(html.includes('<strong>Nomenclatura</strong>'))
 assert.ok(html.includes('Campos da nomenclatura'))
 assert.ok(html.includes('Configure a nomenclatura'))
 assert.ok(html.includes('A nomenclatura é composta por campos.'))
 assert.equal(html.includes('Adicionar parte'),false)
 assert.equal(app.includes("number.textContent='Parte '"),false)
 assert.ok(app.includes('O nome do documento é obrigatório.'))
 assert.ok(html.includes('id="toggleNomenclature"'))
 assert.ok(html.includes('id="addNomenclaturePart"'))
 assert.ok(html.includes('id="saveNomenclature"'))
 assert.ok(html.includes('id="nomenclatureSelectionPanel"'))
 assert.ok(html.includes('id="nomenclatureFields"'))
 assert.ok(html.includes('id="editNomenclature"'))
 assert.ok(app.includes("select=document.createElement('select')"))
 assert.ok(app.includes("localStorage.setItem(NOMENCLATURE_STORAGE_KEY"))
 assert.equal(html.includes('id="kind"'),false)
 assert.equal(html.includes('Tipo de documento'),false)
 assert.equal(ignored.includes('nomenclature.js'),false)
 for(const file of ['./model.js','./detect.js','./nomenclature.js']) assert.ok(app.includes(file),'app.js deve importar '+file)
})

import worker from './worker.js'
test('editor and login routes never redirect in a browser without a session',async()=>{
 const served=[]
 const env={ASSETS:{fetch:async request=>{
  const path=new URL(request.url).pathname
  served.push(path)
  return new Response('asset:'+path,{status:200,headers:{'content-type':'text/html'}})
 }}}
 for(const path of ['/editor','/editor.html','/entrar']){
  const response=await worker.fetch(new Request('https://splinter.example'+path),env)
  assert.equal(response.status,200)
  assert.equal(response.headers.get('location'),null)
  assert.equal(await response.text(),'asset:/login.html')
 }
 assert.deepEqual(served,['/login.html','/login.html','/login.html'])
})

test('logout clears the browser cookie even when Supabase cannot delete the session',async()=>{
 const originalFetch=globalThis.fetch
 let calls=0
 globalThis.fetch=async()=>{
  calls++
  return new Response('temporarily unavailable',{status:503})
 }
 try{
  const response=await worker.fetch(new Request('https://splinter.example/logout',{
   method:'POST',
   headers:{
    origin:'https://splinter.example',
    cookie:'sid=cc5cd97e-965e-41c3-adfe-a419e81977eb',
    'content-type':'application/json'
   },
   body:'{}'
  }),{
   SUPABASE_URL:'https://project.supabase.co',
   SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test'
  })
  assert.equal(response.status,200)
  assert.equal(calls,1)
  assert.match(response.headers.get('set-cookie')||'',/Max-Age=0/)
  assert.match(response.headers.get('set-cookie')||'',/Expires=Thu, 01 Jan 1970/)
  assert.deepEqual(await response.json(),{ok:true})
 }finally{
  globalThis.fetch=originalFetch
 }
})


test('logout by browser navigation expires the cookie and returns to login',async()=>{
 const originalFetch=globalThis.fetch
 globalThis.fetch=async()=>new Response('temporarily unavailable',{status:503})
 try{
  const response=await worker.fetch(new Request('https://splinter.example/logout',{
   headers:{cookie:'sid=cc5cd97e-965e-41c3-adfe-a419e81977eb'}
  }),{
   SUPABASE_URL:'https://project.supabase.co',
   SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test'
  })
  assert.equal(response.status,302)
  assert.equal(response.headers.get('location'),'https://splinter.example/entrar?login=logout')
  assert.match(response.headers.get('set-cookie')||'',/Max-Age=0/)
 }finally{
  globalThis.fetch=originalFetch
 }
})


test('retired login routes return to email login without a Supabase lookup',async()=>{
 const originalFetch=globalThis.fetch
 let calls=0
 globalThis.fetch=async()=>{calls++;throw Error('unexpected database request')}
 try{
  for(const path of ['/login','/callback']){
   const response=await worker.fetch(new Request('https://splinter.example'+path),{})
   assert.equal(response.status,302)
   assert.equal(response.headers.get('location'),'https://splinter.example/entrar')
  }
  assert.equal(calls,0)
 }finally{globalThis.fetch=originalFetch}
})

test('marca BuroKratos e identidade visual ômega estão aplicadas',()=>{
 const home=readFileSync(new URL('./index.html',import.meta.url),'utf8')
 const login=readFileSync(new URL('./login.html',import.meta.url),'utf8')
 const editor=readFileSync(new URL('./editor.html',import.meta.url),'utf8')
 const logo=readFileSync(new URL('./logo.svg',import.meta.url),'utf8')
 const landingCss=readFileSync(new URL('./style.css',import.meta.url),'utf8')
 const editorCss=readFileSync(new URL('./editor.css',import.meta.url),'utf8')
 for(const page of [home,login,editor]){
  assert.ok(page.includes('BuroKratos'))
  assert.equal(/Splinter|Master Docs/.test(page),false)
 }
 assert.ok(logo.includes('Símbolo ômega isolado'))
 assert.ok(logo.includes('warRed'))
 const heroStart=home.indexOf('<section class="hero">')
 const heroEnd=home.indexOf('</section>',heroStart)
 const hero=home.slice(heroStart,heroEnd)
 assert.equal(home.includes('Materiais organizados'),false)
 assert.equal(home.includes('class="hero-visual"'),false)
 assert.ok(hero.includes('class="hero-copy"'))
 assert.ok(landingCss.includes('justify-content:center'))
 assert.ok(landingCss.includes('background:linear-gradient(145deg,#e05d51'))
 assert.equal(logo.includes('M74 205 175 30'),false)
 assert.equal(logo.includes('M77 202 173 36'),false)
 assert.ok(landingCss.includes('--purple:#a8322b'))
 assert.ok(landingCss.includes('background:#171412'))
 assert.ok(editorCss.includes('--purple:#a8322b'))
})


test('títulos importados viram campos renomeáveis com identificadores sem colisão',()=>{
 const first=sectionFields('## Introdução\nTexto\n## Resultados\nConclusão')
 assert.deepEqual(first.map(section=>section.titleField),['titulo_secao_1','titulo_secao_2'])
 const occupied=sectionFields('## Introdução\n{{titulo_secao_1}}')
 assert.equal(occupied[0].titleField,'titulo_secao_1_2')
 const named=sectionFields('# {{titulo}}\nTexto')
 assert.equal(named[0].titleField,'titulo')
})
test('o editor oferece renomear e excluir títulos e aplica remoção ao DOCX original',()=>{
 const app=readFileSync(new URL('./app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('./editor.css',import.meta.url),'utf8')
 assert.ok(app.includes('function removeStructuredSection(section)'))
 assert.ok(app.includes('function removeUnstructuredHeadingField(heading)'))
 assert.ok(app.includes('setParagraphText(headingParagraph,headingValue)'))
 assert.ok(app.includes('const deletedOriginalSections='))
 assert.ok(app.includes('function currentHeadings()'))
 assert.ok(css.includes('.section-field-delete'))
})


test('cada campo oferece fonte própria e equações prontas editáveis',()=>{
 const app=readFileSync(new URL('./app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('./editor.css',import.meta.url),'utf8')
 assert.ok(app.includes('function createFieldTools(fieldKey'))
 assert.ok(app.includes('const FIELD_FONT_FAMILIES='))
 assert.ok(app.includes('const EQUATION_PRESETS='))
 assert.ok(app.includes('Equação do 2º grau'))
 assert.ok(app.includes('Teorema de Pitágoras'))
 assert.ok(app.includes('Lei de Ohm'))
 assert.ok(app.includes('insert.onclick='))
 assert.ok(app.includes('const setParagraphFont='))
 assert.ok(app.includes('setParagraphFont(headingParagraph,sectionFormat)'))
 assert.ok(app.includes('fieldFormatting[placeholderField||activeFieldKey]'))
 assert.ok(css.includes('.field-tools'))
 assert.ok(css.includes('.field-equation-insert'))
})


test('cada campo permite tipo, estilo e tamanho de fonte em pontos',()=>{
 const app=readFileSync(new URL('./app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('./editor.css',import.meta.url),'utf8')
 assert.ok(app.includes('const FIELD_FONT_STYLES='))
 assert.ok(app.includes("label:'Negrito'"))
 assert.ok(app.includes("label:'Itálico'"))
 assert.ok(app.includes("label:'Sublinhado'"))
 assert.ok(app.includes('const FIELD_FONT_SIZES='))
 assert.ok(app.includes("textContent=size+' pt'"))
 assert.ok(app.includes("target.style.fontSize=format.size?Number(format.size)+'pt':''"))
 assert.ok(app.includes("['b',style.bold]"))
 assert.ok(app.includes("['i',style.italic]"))
 assert.ok(app.includes("wa(node,'val',halfPoints)"))
 assert.ok(css.includes('grid-template-columns:repeat(3,minmax(0,1fr))'))
})


test('20 orbs e dois usos diários são aplicados no editor e no banco',()=>{
 const migration=readFileSync(new URL('./supabase/migrations/20261230134509_daily_ai_quota_two_uses.sql',import.meta.url),'utf8')
 const quotaSource=readFileSync(new URL('./quota.js',import.meta.url),'utf8')
 const editor=readFileSync(new URL('./editor.html',import.meta.url),'utf8')
 const app=readFileSync(new URL('./app.js',import.meta.url),'utf8')
 const ignored=readFileSync(new URL('./.assetsignore',import.meta.url),'utf8').split(String.fromCharCode(10)).map(line=>line.trim())
 assert.match(migration,/action_count < 2/)
 assert.match(migration,/return \(2 - used\) \* 10/)
 assert.match(migration,/greatest\(0, 2 - coalesce/i)
 assert.match(quotaSource,/DAILY_USES=2/)
  assert.match(quotaSource,/ORBS_PER_USE=10/)
 assert.ok(editor.includes('<span>10 orbs</span>'))
 assert.ok(app.includes('orbBalance') && app.includes("'orbs'"))
 assert.ok(ignored.includes('supabase/'))
})

test('endpoint /me informa as orbs restantes da conta',async()=>{
 const originalFetch=globalThis.fetch
 globalThis.fetch=async url=>{
  const target=String(url)
  if(target.includes('/rest/v1/app_sessions?')) return new Response(JSON.stringify([{
   user_id:'00000000-0000-4000-8000-000000000001',email:'teste@example.com',payload:{name:'Teste'}
  }]),{status:200})
  if(target.includes('/rest/v1/rpc/current_ai_actions')) return new Response('10',{status:200})
  throw Error('Requisição Supabase inesperada: '+target)
 }
 try{
  const response=await worker.fetch(new Request('https://splinter.example/me',{
   headers:{cookie:'sid=cc5cd97e-965e-41c3-adfe-a419e81977eb'}
  }),{
   SUPABASE_URL:'https://project.supabase.co',
   SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',
   MANUS_API_KEY:'manus-test-key'
  })
  assert.equal(response.status,200)
  assert.deepEqual(await response.json(),{ai:true,email:'teste@example.com',name:'Teste',left:10})
 }finally{globalThis.fetch=originalFetch}
})


test('modelo é obrigatório e o painel opcional de IA só aparece depois da importação',()=>{
 const html=readFileSync(new URL('./editor.html',import.meta.url),'utf8')
 const app=readFileSync(new URL('./app.js',import.meta.url),'utf8')
 const panel=html.indexOf('id="aiMaterialsPanel"')
 const button=html.indexOf('<div class="ai-bar">',panel)
 const panelEnd=html.indexOf('</section>',panel)
 assert.ok(html.includes('required aria-required="true"'))
 assert.ok(html.includes('template é obrigatório'))
 assert.match(html,/ajuda com IA é opcional/i)
 assert.match(html.slice(panel,panel+180),/hidden/)
 assert.ok(app.includes("$('aiMaterialsPanel').hidden=false"))
 assert.ok(app.includes("if(!templateLoaded)throw Error('Importe um template para começar. A ajuda com IA é opcional.')"))
 assert.ok(app.includes("templateLoaded=true"))
 assert.ok(panel>=0&&button>panel&&button<panelEnd,'o botão de preenchimento deve ficar dentro do painel de materiais')
 assert.ok(html.includes('Anexar material de referência'))
 assert.ok(html.includes('id="notesUpload"'))
 assert.ok(html.includes('id="notes"'))
 assert.ok(html.includes('id="notesStatus" class="source-status ai-status-sr"'))
 assert.ok(html.includes('Organizar material e preencher'))
 assert.ok(button<panelEnd,'a ação de IA pertence ao segundo bloco')
 assert.equal(html.includes('class="privacy-disclosure"'),false)
  assert.equal(html.includes('Nenhum material adicionado'),false)
  assert.equal(html.includes('PDF, DOCX, TXT, áudio ou vídeo'),false)
 assert.equal(html.includes('<summary>Materiais e anotações para a IA</summary>'),false)
})


test('custo em orbs aparece no botão e saldo fica ao lado da conta',()=>{
 const html=readFileSync(new URL('./editor.html',import.meta.url),'utf8')
 const app=readFileSync(new URL('./app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('./editor.css',import.meta.url),'utf8')
 const account=html.slice(html.indexOf('<div class="account">'),html.indexOf('</div>',html.indexOf('<div class="account">')))
 assert.ok(account.includes('id="accountGreeting"'))
 assert.ok(account.includes('class="account-greeting"'))
 assert.ok(account.includes('id="orbBalance"'))
 assert.ok(account.includes('class="orb-balance"'))
 assert.ok(account.indexOf('accountGreeting')<account.indexOf('orbBalance'))
 assert.ok(account.indexOf('orbBalance')<account.indexOf('id="login"'))
 assert.ok(app.includes("greeting.textContent='Olá, '+(firstName||'usuário')"))
 assert.ok(app.includes("label.textContent=me.left+' '+(me.left===1?'orb':'orbs')"))
 assert.equal(app.includes("$('quota')"),false)
 assert.ok(html.includes('Organizar material e preencher'))
 assert.ok(html.includes('<span>10 orbs</span>'))
 assert.ok(html.includes('class="orb-coin"'))
 assert.ok(app.includes("label.textContent=me.left+' '+(me.left===1?'orb':'orbs')"))
 assert.ok(css.includes('.account .orb-balance'))
 assert.ok(css.includes('.orb-coin'))
 assert.match(css,/\.account #orbBalance \.orb-coin\{[^}]*padding:0!important/s)
 assert.match(css,/\.account #orbBalance \.orb-coin\{[^}]*min-width:20px/s)
  assert.match(css,/\.ai-materials-panel \.ai-bar\{[^}]*justify-content:center/s)
})


test('painel de apoio da IA aparece imediatamente após importar documento modelo',()=>{
 const html=readFileSync(new URL('./editor.html',import.meta.url),'utf8')
 const importStart=html.indexOf('<section class="template-import"')
 const importEnd=html.indexOf('      </section>',importStart)+'      </section>'.length
 const formatStart=html.indexOf('<summary>Margens e layout do documento</summary>')
 const formatEnd=html.indexOf('</details>',formatStart)+'</details>'.length
 const aiStart=html.indexOf('<section id="aiMaterialsPanel"')
 const nextSection=html.indexOf('<section class="settings editor-name-settings"',aiStart)
 assert.ok(importStart>=0&&importEnd>importStart)
 assert.ok(formatStart>importEnd&&formatEnd>formatStart,'margens e layout permanecem disponíveis após importar o template')
 assert.ok(aiStart>formatEnd,'a ajuda opcional aparece depois das configurações do documento')
 assert.ok(nextSection>aiStart,'as configurações de nome vêm depois do painel de IA')
 assert.ok(html.includes('aria-label="Importar template obrigatório"'))
 assert.ok(html.includes('<strong>1. Importar template (obrigatório)</strong>'))
})


test('o botão de custo de IA está aninhado no painel de anotações e anexos',()=>{
 const html=readFileSync(new URL('./editor.html',import.meta.url),'utf8')
 const start=html.indexOf('<section id="aiMaterialsPanel"')
 const end=html.indexOf('      </section>',start)
 const panel=html.slice(start,end)
 assert.ok(panel.includes('<div class="ai-bar">'))
 assert.ok(panel.includes('id="generate"'))
 assert.ok(panel.includes('Organizar material e preencher'))
 assert.ok(panel.includes('10 orbs'))
 assert.ok(panel.includes('id="undo"'))
 assert.equal(html.indexOf('<div class="ai-bar">')<end,true)
})


test('cria tarefas privadas de preenchimento na API Manus e reserva dez orbs',async()=>{
 const originalFetch=globalThis.fetch
 const calls=[]
 globalThis.fetch=async(input,options={})=>{
  const target=String(input);calls.push({target,options})
  if(target.includes('/rest/v1/app_sessions?'))return new Response(JSON.stringify([{
   user_id:'00000000-0000-4000-8000-000000000001',email:'teste@example.com',payload:{name:'Teste'}
  }]),{status:200})
  if(target.includes('/rest/v1/rpc/consume_ai_action'))return new Response('10',{status:200})
  if(target.includes('/rest/v1/ai_tasks?select=id'))return new Response(JSON.stringify([{
   id:'10000000-0000-4000-8000-000000000001',user_id:'00000000-0000-4000-8000-000000000001',action:'generation'
  }]),{status:201,headers:{'content-type':'application/json'}})
  if(target==='https://api.manus.ai/v2/task.create'){
   const request=JSON.parse(options.body)
   assert.equal(options.headers['x-manus-api-key'],'manus-test-key')
   assert.equal(request.agent_profile,'lite')
   assert.equal(request.locale,'pt-BR')
   assert.equal(request.share_visibility,'private')
   assert.ok(Array.isArray(request.message.content))
   assert.equal(request.message.content[0].type,'text')
   assert.equal(request.message.content[0].visibility,'visible')
   assert.equal(request.clear_connectors,true)
   assert.deepEqual(request.structured_output_schema.required,['Nome'])
   return new Response(JSON.stringify({ok:true,task_id:'ManusTask12345678901234'}),{status:200})
  }
  if(target.includes('/rest/v1/ai_tasks?id=eq.'))return new Response(null,{status:204})
  throw Error('Requisição inesperada: '+target)
 }
 try{
  const response=await worker.fetch(new Request('https://splinter.example/ai',{
   method:'POST',
   headers:{origin:'https://splinter.example',cookie:'sid=cc5cd97e-965e-41c3-adfe-a419e81977eb','content-type':'application/json'},
   body:JSON.stringify({template:'{{Nome}}',values:{Nome:''},notes:'Notas sintéticas para teste'})
  }),{
   SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',MANUS_API_KEY:'manus-test-key'
  })
  assert.equal(response.status,200)
  assert.deepEqual(await response.json(),{taskId:'10000000-0000-4000-8000-000000000001',left:10})
  assert.ok(calls.some(call=>call.target.includes('/rest/v1/rpc/consume_ai_action')))
 }finally{globalThis.fetch=originalFetch}
})

test('consulta o resultado Manus e só devolve os campos à própria conta',async()=>{
 const originalFetch=globalThis.fetch
 const calls=[]
 globalThis.fetch=async(input,options={})=>{
  const target=String(input);calls.push(target)
  if(target.includes('/rest/v1/app_sessions?'))return new Response(JSON.stringify([{
   user_id:'00000000-0000-4000-8000-000000000001',email:'teste@example.com',payload:{name:'Teste'}
  }]),{status:200})
  if(target.includes('/rest/v1/ai_tasks?id=eq.')){
   return new Response(JSON.stringify([{
    id:'10000000-0000-4000-8000-000000000001',
    user_id:'00000000-0000-4000-8000-000000000001',
    action:'generation',field_keys:['Nome'],provider_task_id:'ManusTask12345678901234',
    status:'queued',result:null,refunded_at:null
   }]),{status:200})
  }
  if(target.startsWith('https://api.manus.ai/v2/task.listMessages?'))return new Response(JSON.stringify({
   ok:true,messages:[{type:'structured_output_result',structured_output_result:{success:true,value:{Nome:'João'}}}]
  }),{status:200})
  if(target.includes('/rest/v1/ai_tasks?id=eq.')&&options.method==='PATCH')return new Response(null,{status:204})
  if(target.includes('/rest/v1/rpc/current_ai_actions'))return new Response('10',{status:200})
  throw Error('Requisição inesperada: '+target)
 }
 try{
  const response=await worker.fetch(new Request('https://splinter.example/ai/status?task=10000000-0000-4000-8000-000000000001',{
   headers:{cookie:'sid=cc5cd97e-965e-41c3-adfe-a419e81977eb'}
  }),{SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',MANUS_API_KEY:'manus-test-key'})
  assert.equal(response.status,200)
  assert.deepEqual(await response.json(),{state:'completed',values:{Nome:'João'},left:10})
  assert.ok(calls.some(url=>url.includes('user_id=eq.00000000-0000-4000-8000-000000000001')))
 }finally{globalThis.fetch=originalFetch}
})

test('falhas da Manus devolvem os orbs uma única vez pelo RPC atômico',async()=>{
 const originalFetch=globalThis.fetch
 const calls=[]
 globalThis.fetch=async(input,options={})=>{
  const target=String(input);calls.push({target,options})
  if(target.includes('/rest/v1/app_sessions?'))return new Response(JSON.stringify([{
   user_id:'00000000-0000-4000-8000-000000000001',email:'teste@example.com',payload:{name:'Teste'}
  }]),{status:200})
  if(target.includes('/rest/v1/ai_tasks?id=eq.')){
   return new Response(JSON.stringify([{
    id:'10000000-0000-4000-8000-000000000001',user_id:'00000000-0000-4000-8000-000000000001',
    action:'generation',field_keys:['Nome'],status:'queued',provider_task_id:'ManusTask12345678901234',refunded_at:null
   }]),{status:200})
  }
  if(target.startsWith('https://api.manus.ai/v2/task.listMessages?'))return new Response(JSON.stringify({
   ok:true,messages:[{type:'structured_output_result',structured_output_result:{success:false,value:{Nome:''},error:'Falha simulada'}}]
  }),{status:200})
  if(target.includes('/rest/v1/ai_tasks?id=eq.')&&options.method==='PATCH')return new Response(null,{status:204})
  if(target.includes('/rest/v1/rpc/refund_ai_task'))return new Response('true',{status:200})
  if(target.includes('/rest/v1/rpc/current_ai_actions'))return new Response('20',{status:200})
  throw Error('Requisição inesperada: '+target)
 }
 try{
  const response=await worker.fetch(new Request('https://splinter.example/ai/status?task=10000000-0000-4000-8000-000000000001',{
   headers:{cookie:'sid=cc5cd97e-965e-41c3-adfe-a419e81977eb'}
  }),{SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',MANUS_API_KEY:'manus-test-key'})
  assert.equal(response.status,200)
  assert.deepEqual(await response.json(),{state:'failed',error:'Falha simulada',left:20})
  assert.equal(calls.filter(call=>call.target.includes('/rest/v1/rpc/refund_ai_task')).length,1)
 }finally{globalThis.fetch=originalFetch}
})


test('parser de material aceita entrada ausente como texto vazio sem falha de split',()=>{
 const result=detect(undefined)
 assert.equal(typeof result.template,'string')
 assert.deepEqual(result.edits,[])
})

test('extrai texto de DOCX diretamente do XML, preservando parágrafos, tabulações e quebras',()=>{
 const xml='<w:document><w:body>'+
  '<w:p><w:r><w:t>Resumo &amp; objetivo</w:t></w:r></w:p>'+
  '<w:p><w:r><w:t>Linha 1</w:t><w:tab/><w:t>coluna 2</w:t><w:br/><w:t>continuação</w:t></w:r></w:p>'+
  '<w:p><w:r><w:t>A&#231;&#227;o &#x00A9;</w:t></w:r></w:p>'+
  '</w:body></w:document>'
 assert.equal(extractDocxParagraphText(xml),'Resumo & objetivo\n\nLinha 1\tcoluna 2\ncontinuação\n\nAção ©')
 assert.equal(extractDocxParagraphText(undefined),'')
})

test('anexos grandes e anotações longas são enviados como arquivos para a Manus',async()=>{
 const originalFetch=globalThis.fetch
 const calls=[]
 let uploadCount=0
 globalThis.fetch=async(input,options={})=>{
  const target=String(input);calls.push({target,options})
  if(target.includes('/rest/v1/app_sessions?'))return new Response(JSON.stringify([{
   user_id:'00000000-0000-4000-8000-000000000001',email:'teste@example.com',payload:{name:'Teste'}
  }]),{status:200})
  if(target.includes('/rest/v1/rpc/consume_ai_action'))return new Response('10',{status:200})
  if(target.includes('/rest/v1/ai_tasks?select=id'))return new Response(JSON.stringify([{
   id:'10000000-0000-4000-8000-000000000001',user_id:'00000000-0000-4000-8000-000000000001',action:'generation'
  }]),{status:201,headers:{'content-type':'application/json'}})
  if(target==='https://api.manus.ai/v2/file.upload'){
   const request=JSON.parse(options.body)
   uploadCount++
   return new Response(JSON.stringify({ok:true,file:{id:'ManusFileId'+uploadCount,filename:request.filename},upload_url:'https://upload.manus.test/'+uploadCount}),{status:200})
  }
  if(target.startsWith('https://upload.manus.test/')){
   assert.equal(options.method,'PUT')
   assert.ok(options.body)
   return new Response(null,{status:200})
  }
  if(target.includes('https://api.manus.ai/v2/file.detail?file_id=')){
   const fileId=new URL(target).searchParams.get('file_id')
   return new Response(JSON.stringify({ok:true,file:{id:fileId,status:'uploaded',content_type:'application/pdf'}}),{status:200})
  }
  if(target==='https://api.manus.ai/v2/task.create'){
   const request=JSON.parse(options.body)
   const parts=request.message.content
   assert.equal(parts.filter(part=>part.type==='file').length,2)
   assert.ok(parts.some(part=>part.type==='file'&&part.filename==='referencia.pdf'))
   assert.ok(parts.some(part=>part.type==='file'&&part.filename==='anotacoes-burokratos.txt'))
   assert.ok(parts.find(part=>part.type==='text').text.includes('Leia o arquivo integralmente'))
   assert.equal(parts.find(part=>part.type==='text').text.includes('A'.repeat(13000)),false)
   return new Response(JSON.stringify({ok:true,task_id:'ManusTask12345678901234'}),{status:200})
  }
  if(target.includes('/rest/v1/ai_tasks?id=eq.'))return new Response(null,{status:204})
  throw Error('Requisição inesperada: '+target)
 }
 try{
  const form=new FormData()
  form.append('payload',JSON.stringify({template:'{{Nome}}',values:{Nome:''},notes:'A'.repeat(13000)}))
  form.append('files',new Blob(['arquivo de referência'],{type:'application/pdf'}),'referencia.pdf')
  const response=await worker.fetch(new Request('https://splinter.example/ai',{
   method:'POST',
   headers:{origin:'https://splinter.example',cookie:'sid=cc5cd97e-965e-41c3-adfe-a419e81977eb'},
   body:form
  }),{
   SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',MANUS_API_KEY:'manus-test-key'
  })
  assert.equal(response.status,200)
  assert.deepEqual(await response.json(),{taskId:'10000000-0000-4000-8000-000000000001',left:10})
  assert.equal(uploadCount,2)
  assert.equal(calls.filter(call=>call.target.includes('/rest/v1/rpc/consume_ai_action')).length,1)
 }finally{globalThis.fetch=originalFetch}
})

test('prévia de documentos comuns calcula páginas automaticamente e permite navegar por elas',()=>{
 const app=readFileSync(new URL('./app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('./editor.css',import.meta.url),'utf8')
 assert.ok(app.includes('function createAutoPreviewPage(pageNumber)'))
 assert.ok(app.includes('async function paginatePreviewBlocks(blocks,version)'))
 assert.ok(app.includes('content.scrollHeight<=content.clientHeight+1'))
 assert.ok(app.includes('documentPage.width')&&app.includes('documentPage.height'))
 assert.ok(app.includes('function changePreviewPage(value)'))
 assert.ok(app.includes("'.paper-auto-page'"))
 assert.ok(app.includes("paper.classList.add('paper-pages')"))
 assert.ok(css.includes('.paper.paper-pages .paper-auto-page'))
 assert.ok(css.includes('#paper.paper-pages .paper-auto-page[hidden]{display:block!important}'))
 assert.ok(css.includes('break-after:page'))
 assert.ok(app.includes("page.style.maxWidth='none'"))
 assert.ok(css.includes('padding:var(--page-padding-top) var(--page-padding-right)'))
})

test('calcula quebras de página a partir do tamanho da folha e do volume do texto',()=>{
 const capacity=estimateDocxPageCapacity({contentWidthTwips:8918,contentHeightTwips:13958,fontSizeHalfPoints:24})
 assert.ok(capacity.charsPerLine>=60&&capacity.charsPerLine<=90)
 assert.ok(capacity.linesPerPage>=35&&capacity.linesPerPage<=55)
 assert.deepEqual(calculateDocxPageBreakOffsets('Texto curto.',capacity).offsets,[])
 const longText='palavra '.repeat(1200)
 const long=calculateDocxPageBreakOffsets(longText,capacity)
 assert.ok(long.offsets.length>=2,'um texto longo deve ganhar quebras adicionais')
 assert.ok(long.offsets.every(offset=>offset>0&&offset<longText.length))
 const continued=calculateDocxPageBreakOffsets('continuação do campo',capacity,capacity.linesPerPage)
 assert.deepEqual(continued.offsets,[0],'se a página anterior estiver cheia, o parágrafo seguinte começa em outra página')
})
test('preenchimento inteligente força a prévia DOCX a respeitar as quebras automáticas',()=>{
 const app=readFileSync(new URL('./app.js',import.meta.url),'utf8')
 const html=readFileSync(new URL('./editor.html',import.meta.url),'utf8')
 assert.ok(app.includes('function addAutoPageBreakMarkers(xml,body,docxState)'))
 assert.ok(app.includes("xml.createElementNS(W,'w:lastRenderedPageBreak')"))
 assert.ok(app.includes('ignoreLastRenderedPageBreak:false'))
 assert.ok(app.includes('previewPageIndex=0;render();mode(false)'))
 assert.ok(app.includes('await refreshPreviewAfterAI()'))
 assert.ok(app.includes('applyOriginalDocxPageLayout(xml,body,W)'))
 assert.doesNotMatch(app,/if\(!inTable\(paragraph\)\)/)
 assert.ok(app.includes('for(const offset of breaks.offsets.slice().sort((a,b)=>b-a))'))
 assert.ok(html.includes('app.js?v=20261230-burokratos-template-17'))
})

export const models={
 POP:'# {{titulo}}\nSetor: {{setor}}   •   Data: {{data}}\n\n## Objetivo\n{{objetivo}}\n\n## Materiais e ferramentas\n{{materiais}}\n\n## Procedimento\n{{procedimento}}\n\n## Responsáveis\n{{responsaveis}}',
 Ata:'# {{titulo}}\n{{data}} • {{local}}\n\n## Participantes\n{{participantes}}\n\n## Pauta\n{{pauta}}\n\n## Decisões\n{{decisoes}}\n\n## Encaminhamentos, responsáveis e prazos\n{{acoes}}',
 Relatório:'# {{titulo}}\n{{autor}} • {{data}}\n\n## Objetivo\n{{objetivo}}\n\n## Evidências\n{{evidencias}}\n\n## Resultados\n{{resultados}}\n\n## Limitações e pendências\n{{pendencias}}'
}
export function fields(t){return [...new Set(Array.from(t.matchAll(/\{\{([\p{L}][\p{L}\d_ -]{0,59})\}\}/gu),m=>m[1]))]}
export function fill(t,v){return t.replace(/\{\{([\p{L}][\p{L}\d_ -]{0,59})\}\}/gu,(_,k)=>Object.hasOwn(v,k)&&String(v[k]||'').trim()?v[k]:'[INFORMAR]')}
export function headings(t){
 return String(t||'').split('\n').flatMap((line,lineIndex)=>{
  const match=line.match(/^(#{1,6})\s+(.+?)\s*$/)
  if(!match)return []
  const label=match[2].replace(/\{\{[^{}]+\}\}/g,'Título').trim()
  return [{id:'heading-'+lineIndex,lineIndex,level:match[1].length,text:label||'Título sem nome'}]
 })
}
export function safeImageFilename(value){
 const name=String(value||'imagem.png').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/^\.+/,'').slice(0,100)
 return name||'imagem.png'
}
export function tex(t,v,images=[]){
 const esc=s=>String(s).replace(/[\\&%$#_{}~^]/g,c=>({'\\':'\\textbackslash{}','~':'\\textasciitilde{}','^':'\\textasciicircum{}'}[c]||'\\'+c)).replaceAll('•','\\textbullet{}')
 const lines=String(t||'').split('\n'),hs=headings(t),byLine=new Map(hs.map(h=>[h.lineIndex,h]))
 const placements=new Map()
 for(const image of Array.isArray(images)?images:[]){
  const anchor=image.anchor||'end'
  const safe={...image,filename:safeImageFilename(image.filename||image.name)}
  const target=anchor==='start'||anchor==='end'||hs.some(h=>h.id===anchor)?anchor:'end'
  if(!placements.has(target))placements.set(target,[])
  placements.get(target).push(safe)
 }
 const renderImages=anchor=>(placements.get(anchor)||[]).map(image=>{
  const width=Math.max(10,Math.min(100,Number(image.width)||70))/100
  const graphic='\\includegraphics[width='+width+'\\textwidth]{images/'+image.filename+'}'
  if(image.alignment==='left')return '\\par\\noindent '+graphic+'\\par'
  if(image.alignment==='right')return '\\par\\noindent\\hfill '+graphic+'\\par'
  return '\\begin{center}\n'+graphic+'\n\\end{center}'
 })
 const output=[...renderImages('start')]
 let activeHeading=null
 const headingCommands=['section','subsection','subsubsection','paragraph','subparagraph','subparagraph']
 lines.forEach((line,index)=>{
  const current=byLine.get(index)
  if(current&&activeHeading)output.push(...renderImages(activeHeading.id))
  if(current)activeHeading=current
  const heading=line.match(/^(#{1,6})\s+(.*)$/)
  if(heading){
   const content=esc(fill(heading[2],v)).replaceAll('\n',' ')
   output.push('\\'+headingCommands[heading[1].length-1]+'*{'+content+'}')
  }else{
   output.push(esc(fill(line,v)).replaceAll('\n','\n\n'))
  }
 })
 if(activeHeading)output.push(...renderImages(activeHeading.id))
 output.push(...renderImages('end'))
 const preamble=[
  '\\documentclass[12pt,a4paper]{article}',
  '\\usepackage[T1]{fontenc}',
  '\\usepackage[utf8]{inputenc}',
  '\\usepackage[margin=25mm]{geometry}',
  ...(Array.isArray(images)&&images.length?['\\usepackage{graphicx}']:[]),
  '\\setlength{\\parindent}{0pt}',
  '\\setlength{\\parskip}{6pt}',
  '\\begin{document}'
 ].join('\n')
 return preamble+'\n'+output.join('\n\n')+'\n\\end{document}\n'
}

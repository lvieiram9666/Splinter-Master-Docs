export const models={
 POP:'# {{titulo}}\nSetor: {{setor}}   •   Data: {{data}}\n\n## Objetivo\n{{objetivo}}\n\n## Materiais e ferramentas\n{{materiais}}\n\n## Procedimento\n{{procedimento}}\n\n## Responsáveis\n{{responsaveis}}',
 Ata:'# {{titulo}}\n{{data}} • {{local}}\n\n## Participantes\n{{participantes}}\n\n## Pauta\n{{pauta}}\n\n## Decisões\n{{decisoes}}\n\n## Encaminhamentos, responsáveis e prazos\n{{acoes}}',
 Relatório:'# {{titulo}}\n{{autor}} • {{data}}\n\n## Objetivo\n{{objetivo}}\n\n## Evidências\n{{evidencias}}\n\n## Resultados\n{{resultados}}\n\n## Limitações e pendências\n{{pendencias}}'
}
export function fields(t){return [...new Set(Array.from(t.matchAll(/\{\{([\p{L}][\p{L}\d_ -]{0,59})\}\}/gu),m=>m[1]))]}
export function fill(t,v){return t.replace(/\{\{([\p{L}][\p{L}\d_ -]{0,59})\}\}/gu,(_,k)=>Object.hasOwn(v,k)&&v[k].trim()?v[k]:'[INFORMAR]')}
export function tex(t,v){
 const esc=s=>s.replace(/[\\&%$#_{}~^]/g,c=>({'\\':'\\textbackslash{}','~':'\\textasciitilde{}','^':'\\textasciicircum{}'}[c]||'\\'+c)).replaceAll('•','\\textbullet{}')
 return String.raw`\documentclass[12pt,a4paper]{article}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage[margin=25mm]{geometry}
\setlength{\parindent}{0pt}
\setlength{\parskip}{6pt}
\begin{document}
`+t.split('\n').map(l=>{
 const a=esc(fill(l.replace(/^##? /,''),v)).replaceAll('\n','\n\n')
 return l.startsWith('# ')?'\\section*{'+a.replaceAll('\n',' ')+'}':l.startsWith('## ')?'\\subsection*{'+a.replaceAll('\n',' ')+'}':a
 }).join('\n\n')+'\n\\end{document}\n'
}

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
  const placeholder=match[2].match(/^\{\{([^{}]+)\}\}$/)
  const field=placeholder?placeholder[1]:null
  const label=field||match[2].replace(/\{\{[^{}]+\}\}/g,'').trim()
  return [{id:'heading-'+lineIndex,lineIndex,level:Math.min(3,match[1].length),text:label||'Título sem nome',field}]
 })
}
export function safeImageFilename(value){
 const name=String(value||'imagem.png').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/^\.+/,'').replace(/^-+/,'').slice(0,100)
 return name||'imagem.png'
}

// Converts each structured heading into a fillable section. The title labels
// the section; its body is the content users and AI can complete.
export function sectionFields(source) {
  const lines = String(source ?? '').replace(/\r\n?/g, '\n').split('\n');
  const marks = [];
  lines.forEach((line, lineIndex) => {
    const match = line.match(/^(#{1,3})\s+(.+?)\s*$/);
    if (!match) return;
    const rawLabel = match[2].trim();
    const titlePlaceholder = rawLabel.match(/^\{\{([^{}]+)\}\}$/);
    marks.push({
      lineIndex,
      level: match[1].length,
      label: titlePlaceholder ? titlePlaceholder[1] : rawLabel,
      titleField: titlePlaceholder ? titlePlaceholder[1] : null
    });
  });
  const usedTitleFields = new Set(fields(source));
  return marks.map((heading, index) => {
    const nextHeadingLine = marks[index + 1]?.lineIndex ?? lines.length;
    let titleField = heading.titleField;
    if (!titleField) {
      const base = 'titulo_secao_' + (index + 1);
      titleField = base;
      let suffix = 2;
      while (usedTitleFields.has(titleField)) titleField = base + '_' + suffix++;
    }
    usedTitleFields.add(titleField);
    const bodyEndLine = nextHeadingLine - 1;
    const initial = lines.slice(heading.lineIndex + 1, nextHeadingLine).join('\n').trim();
    return {
      key: 'secao_' + (index + 1),
      label: heading.label,
      titleField,
      level: heading.level,
      headingLineIndex: heading.lineIndex,
      bodyStartLine: heading.lineIndex + 1,
      bodyEndLine,
      initial
    };
  });
}

import {fields} from './model.js'
const known=/^(?:nome(?: completo)?|data(?: da reunião)?|local|hora|telefone|e-?mail|endereço|cpf|cargo|setor|autor|responsáveis?|participantes|pauta|objetivos?|introdução|resumo|decisões|encaminhamentos|ações|materiais(?: e ferramentas)?|procedimentos?|metodologia|resultados|conclus(?:ão|ões)|descrição|observações|assinatura|justificativa|assunto|título|prazo|contexto)$/iu
function clean(s){
 return String(s??'').replace(/^[#\s\d.)–-]+/,'').replace(/[ \t:*–-]+$/,'').replace(/[^\p{L}\d _-]+/gu,' ').trim().replace(/\s+/g,' ').slice(0,54)
}
export function detect(source){
 const text=String(source??'').replace(/\r\n?/g,'\n')
 const used=new Set(fields(text)), edits=[],values=Object.create(null)
 const lines=text.split('\n')
 let pos=0
 function add(at,length,label,prefix='',suffix='',initialValue){
  const base=clean(label)||'Campo'
  let key=base,n=1
  while(used.has(key))key=base+' '+(++n)
  used.add(key)
  edits.push({at,length,key,prefix,suffix})
  if(initialValue!==undefined)values[key]=String(initialValue)
  return key
 }
 lines.forEach((line,i)=>{
  const start=pos;pos+=line.length+1
  const raw=line.trim(),next=lines[i+1]?.trim()||'',prev=lines[i-1]?.trim()||''
  if(!raw)return
  const titleMatch=raw.match(/^(#{1,6})\s+(.+?)\s*$/)
  if(titleMatch){
   if(/\{\{[^{]+\}\}/.test(titleMatch[2]))return
   const level=Math.min(3,titleMatch[1].length)
   const original=titleMatch[2].trim()
   add(start+line.indexOf(titleMatch[2]),titleMatch[2].length,'Título '+level+' - '+(clean(original).slice(0,45)||'Sem título'),'','',original)
   return
  }
  function mark(index,len,label,pre='',post=''){
   add(start+index,len,label,pre,post)
  }
  if(/^\*[\p{L}][\p{L}\d _-]{0,53}:?$/u.test(raw)){
   mark(line.indexOf('*'),raw.length,raw.slice(1));return
  }
  let end=0
  for(const m of line.matchAll(/\{\{[\p{L}][\p{L}\d_ -]{0,59}\}\}|\*[\p{L}][\p{L}\d_ -]{0,53}\*|(?<![\p{L}\d\\*])\*+(?![\p{L}\d*])|(?<=\p{L})\*+(?=\s*$)|_{3,}|\.{4,}|\[(?:\s*|informar|preencher|a preencher|insira aqui)\]|(?:DD|__?)\/(?:MM|__?)\/(?:AAAA|____)/giu)){
   const x=m[0],left=line.slice(end,m.index),right=line.slice(m.index+x.length)
   if(x.startsWith('{{')){end=m.index+x.length;continue}
   if(x.startsWith('*')){
    if(/^\*+$/.test(x)&&((!left.trim()&&!right.trim()&&x.length>=3)||(/^\s*\d+\s*$/.test(left)&&!right.trim())))continue
    if(/^\*+$/.test(x)&&((!left.trim()&&right.trim()&&/^\s/.test(right))||(/\d\s*$/.test(left)&&/^\s*\d/.test(right))))continue
    if(/^\*[^*]+\*$/.test(x)&&((left.trim()||right.trim())&&!/:\s*$/.test(left)&&!known.test(x.slice(1,-1))))continue
   }
   const label=/^\*[^*]+\*$/.test(x)?x.slice(1,-1):clean(String(left??'').split(/[|;,]/).at(-1))||(/^(?:#|.*:$)/.test(prev)||known.test(prev)?prev:'Campo')
   mark(m.index,x.length,label,/\S$/.test(left)&&!/[([]$/.test(left)?' ':'')
   end=m.index+x.length
  }
  if(end||raw.includes('*')||fields(next).length&&/^\{\{/.test(next)||/^(?:\*+|_{3,}|\[informar\])$/i.test(next))return
  if(/^[\p{L}\d#][^:]{0,58}:$/u.test(raw)&&(!next||/^[^:]{1,58}:/.test(next)||known.test(next))){
   mark(line.length,0,raw,' ')
  }else if((known.test(clean(raw))||/^#{1,6}\s+/.test(raw)||/^\d+(?:\.\d+)*[.)]?\s+\p{L}/u.test(raw))&&(!next||known.test(clean(next))||/^##\s|^[^:]{1,45}:/.test(next))&&!raw.includes(':')){
   mark(line.length,0,raw,'\n')
  }
 })
 if(!used.size&&text.trim()){
  pos=text.trimEnd().length
  add(pos,0,'Conteúdo','\n\n')
 }
 let template='',cursor=0
 for(const e of edits){
  template+=text.slice(cursor,e.at)+e.prefix+'{{'+e.key+'}}'+e.suffix
  cursor=e.at+e.length
 }
 return {template:template+text.slice(cursor),edits,values}
}

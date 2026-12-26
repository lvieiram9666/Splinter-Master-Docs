import {detect} from './public/detect.js'
// Cada posição textual aponta para o índice UTF-16 correspondente no Docs.
export function extract(doc){
 let text=''
 const offsets=[]
 function visit(items){
  for(const a of items){
   if(a.table)for(const row of a.table.tableRows)for(const cell of row.tableCells)visit(cell.content)
   for(const e of a.paragraph?.elements||[]){
    const content=e.textRun?.content||'\ufffc'
    for(let i=0;i<content.length;i++)offsets.push(e.startIndex+i)
    text+=content
   }
  }
 }
 visit(doc.body.content)
 return {text,offsets}
}
export function plan(doc,template,values){
 const {text,offsets}=extract(doc)
 const result=detect(text)
 if(template!==result.template)throw Error('Modelo alterado')
 const edits=[...result.edits]
 for(const m of text.matchAll(/\{\{([\p{L}][\p{L}\d_ -]{0,59})\}\}/gu)){
  edits.push({at:m.index,length:m[0].length,key:m[1],prefix:'',suffix:''})
 }
 const requests=[]
 for(const e of edits.sort((a,b)=>b.at-a.at)){
  const index=offsets[e.at]
  if(!Number.isInteger(index)||!Object.hasOwn(values,e.key))throw Error('Posição inválida')
  if(e.length)requests.push({deleteContentRange:{range:{startIndex:index,endIndex:index+e.length}}})
  requests.push({insertText:{location:{index},text:e.prefix+(values[e.key].trim()||'[INFORMAR]')+e.suffix}})
 }
 return requests
}

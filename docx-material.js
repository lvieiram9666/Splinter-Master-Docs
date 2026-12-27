// Extract readable paragraph text from the main WordprocessingML document part.
// This deliberately avoids a full HTML conversion dependency for AI reference uploads.
export function extractDocxParagraphText(xml){
 const source=String(xml??'')
 const paragraphs=[]
 const pattern=/<w:p(?:\\s[^>]*)?>([\\s\\S]*?)<\\/w:p>/gi
 for(const match of source.matchAll(pattern)){
  const value=match[1]
   .replace(/<w:tab\\b[^>]*\\/>/gi,'\\t')
   .replace(/<w:br\\b[^>]*\\/>/gi,'\\n')
   .replace(/<w:cr\\b[^>]*\\/>/gi,'\\n')
   .replace(/<w:delText\\b[^>]*>[\\s\\S]*?<\\/w:delText>/gi,'')
   .replace(/<w:instrText\\b[^>]*>[\\s\\S]*?<\\/w:instrText>/gi,'')
   .replace(/<[^>]+>/g,'')
   .replace(/&amp;/g,'&')
   .replace(/&lt;/g,'<')
   .replace(/&gt;/g,'>')
   .replace(/&quot;/g,'"')
   .replace(/&apos;/g,"'")
   .replace(/&#(\\d+);/g,(_,code)=>String.fromCodePoint(Number(code)))
   .replace(/&#x([0-9a-f]+);/gi,(_,code)=>String.fromCodePoint(parseInt(code,16)))
   .replace(/\\r/g,'')
   .trim()
  if(value)paragraphs.push(value)
 }
 return paragraphs.join('\\n\\n')
}

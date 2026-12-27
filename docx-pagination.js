export function estimateDocxPageCapacity({
 contentWidthTwips=8918,
 contentHeightTwips=13958,
 fontSizeHalfPoints=24
}={}){
 const width=Math.max(1,Number(contentWidthTwips)||8918)
 const height=Math.max(1,Number(contentHeightTwips)||13958)
 const fontTwips=Math.max(100,Number(fontSizeHalfPoints)||24)*10
 const charsPerLine=Math.max(24,Math.floor(width/(fontTwips*.5)))
 const linesPerPage=Math.max(12,Math.floor(height/(fontTwips*1.25))-2)
 return {charsPerLine,linesPerPage}
}
export function calculateDocxPageBreakOffsets(value,capacity,startingLines=0){
 const text=String(value??'')
 const charsPerLine=Math.max(24,Number(capacity?.charsPerLine)||72)
 const linesPerPage=Math.max(12,Number(capacity?.linesPerPage)||44)
 let linesUsed=Math.max(0,Number(startingLines)||0)
 let cursor=0
 const offsets=[]
 while(cursor<text.length){
  if(linesUsed+1>linesPerPage){offsets.push(cursor);linesUsed=0}
  let end=Math.min(text.length,cursor+charsPerLine)
  const newline=text.indexOf('\n',cursor)
  if(newline>=0&&newline<end)end=newline+1
  else if(end<text.length){
   const space=text.lastIndexOf(' ',end)
   if(space>cursor+Math.floor(charsPerLine*.5))end=space+1
  }
  if(end<=cursor)end=Math.min(text.length,cursor+charsPerLine)
  linesUsed+=1
  cursor=end
 }
 return {offsets,linesUsed}
}

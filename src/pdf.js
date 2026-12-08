import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/build/pdf.min.mjs';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function extractPdf(file) {
 const doc=await getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
 try{
 const lines=[];
 const sizes=new Map();
 const margins=new Map();
 for(let number=1;number<=doc.numPages;number++){
   const page=await doc.getPage(number);
   const content=await page.getTextContent();
   const viewport=page.getViewport({scale:1});
   let line=null;
   for(const item of content.items){
     if(!item.str?.trim()){if(item.hasEOL)line=null;continue;}
     const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
     const size=Math.round(Math.hypot(item.transform[2],item.transform[3]))||1;
     if(!line||Math.abs(y-line.y)>size*.5){
       line={text:'',size,x,y,margin:y<viewport.height*.12,page:number};
       lines.push(line);
     }
     line.text+=(line.text?' ':'')+item.str.trim();
     line.size=Math.max(line.size,size);
     sizes.set(size,(sizes.get(size)||0)+item.str.trim().length);
     if(item.hasEOL)line=null;
   }
   page.cleanup();
 }
 for(const line of lines.filter(line=>line.margin)){
   const key=line.text.toLowerCase().replace(/\d+/g,'#');
   if(!margins.has(key))margins.set(key,new Set());
   margins.get(key).add(line.page);
 }
 const bodySize=[...sizes].sort((a,b)=>b[1]-a[1])[0]?.[0]||1;
 let lastKind;
 return lines.map((line,index)=>{
   const repeated=line.margin&&margins.get(line.text.toLowerCase().replace(/\d+/g,'#')).size>1;
   const heading=line.size>=bodySize*1.13||
     (line.text.length<70&&/[A-Z]{3}/.test(line.text)&&line.text===line.text.toUpperCase());
   const kind=repeated?'header':heading?'heading':'body';
   const prev=lines[index-1];
   const paragraph=kind!=='header'&&(!prev||kind!==lastKind||
     (prev.page===line.page&&(line.y-prev.y>1.55*bodySize||
       (line.x-prev.x>0.8*bodySize&&line.x-prev.x<4*bodySize))));
   lastKind=kind;
   return {text:line.text,kind,paragraph};
 }); }finally{await doc.destroy();}
}

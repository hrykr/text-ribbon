import './style.css';
import readerHtml from './reader.html?raw';

document.getElementById('app').innerHTML = readerHtml;

const el=id=>document.getElementById(id);
const track=el('track'), ticker=el('ticker');
let offsets=[], cursor=0, playing=false, frame=0, previous=0, wpm=0, request=0;
const total=()=>offsets.length-1;
for(const y of ['Top','Middle','Bottom']){
 for(const x of ['left','center','right'])el('position').add(new Option(y+' '+x));
}
el('position').selectedIndex=1;
function position(){
 const [y,x]=el('position').value.split(' ');
 Object.assign(ticker.style,{top:y==='Bottom'?'auto':y==='Middle'?'50%':'0',bottom:y==='Bottom'?'0':'auto',
 left:x==='right'?'auto':x==='center'?'50%':'0',right:x==='right'?'0':'auto',
 transform:'translate('+(x==='center'?'-50%':'0')+', '+(y==='Middle'?'-50%':'0')+')'});
}
let seek=null;
const trackWidth=()=>offsets.at(-1)||0;
function sizeWindow(){
 const average=trackWidth()/total();
 ticker.style.width=Math.min(trackWidth(),average*Number(el('count').value))+'px';
}
function paint(){
 track.style.transform='translate3d('+(-cursor)+'px,0,0)';
}
function pause(){
 freezePlayback();
 playing=false;seek=null;cancelAnimationFrame(frame);
 el('play').textContent=cursor>=trackWidth()?'Replay':'Play';
}

let separators=[], motion=null, pacePlan=null;
function freezePlayback(){
 if(!motion)return;
 const matrix=new DOMMatrixReadOnly(getComputedStyle(track).transform);
 cursor=Math.max(0,Math.min(trackWidth(),-matrix.m41));
 paint();motion.cancel();motion=null;
}
function preparePace(){
 const end=trackWidth(), middle=ticker.getBoundingClientRect().width/2;
 const speed=end*wpm/(60000*total());
 const points=new Set([0,end]);
 const cues=[];
 if(el('dynamic').checked){
   for(const {pixel,paragraph,period,numberEnd} of separators){
     const left=pixel-middle, right=(numberEnd??pixel)-middle;
     const radius=Math.max(paragraph?64:40,speed*(paragraph?550:380));
     if(right+radius<=0)continue;
     const cue={left,right,radius,depth:numberEnd!==undefined?0.48:paragraph?0.42:period?0.32:0.24};
     cues.push(cue);
     if(right>0&&right<end)points.add(right);
     for(let i=-4;i<=4;i++){
       const x=(i<=0?left:right)+radius*i/4;
       if(x>0&&x<end)points.add(x);
     }
   }
 }
 const pacePixels=[...points].sort((a,b)=>a-b);
 const weights=new Float64Array(pacePixels.length).fill(1);
 for(const {left,right,radius,depth} of cues){
   let lo=0,hi=pacePixels.length;
   while(lo<hi){
     const mid=(lo+hi)>>>1;
     if(pacePixels[mid]<left-radius)lo=mid+1;else hi=mid;
   }
   for(let i=lo;i<weights.length&&pacePixels[i]<right+radius;i++){
     const phase=Math.max(left-pacePixels[i],pacePixels[i]-right,0)/radius;
     const weight=1/(1-depth*(1+Math.cos(Math.PI*phase))/2);
     weights[i]=Math.max(weights[i],weight);
   }
 }
 const paceTime=[0];
 for(let i=1;i<weights.length;i++){
   paceTime.push(paceTime[i-1]+(pacePixels[i]-pacePixels[i-1])*(weights[i-1]+weights[i])/2);
 }
 const frames=pacePixels.map((pixel,i)=>{
   const frame={transform:'translate3d('+(-pixel)+'px,0,0)',offset:paceTime[i]/paceTime.at(-1)};
   if(i+1<weights.length){
     // Match velocity on both sides of every keyframe.
     const mean=(weights[i]+weights[i+1])/2;
     frame.easing='cubic-bezier(0.333333,'+mean/(3*weights[i])+',0.666667,'+(1-mean/(3*weights[i+1]))+')';
   }
   return frame;
 });
 return {frames,pacePixels,paceTime,weights,cruiseWpm:wpm*paceTime.at(-1)/end};
}
function phaseAtCursor({pacePixels,paceTime,weights}){
 // Invert just the current segment's cubic to resume at the same pixel.
 let lo=0,hi=pacePixels.length-1;
 while(hi-lo>1){
   const mid=(lo+hi)>>>1;
   if(pacePixels[mid]<=cursor)lo=mid;else hi=mid;
 }
 const target=(cursor-pacePixels[lo])/(pacePixels[hi]-pacePixels[lo]);
 const mean=(weights[lo]+weights[hi])/2;
 const y1=mean/(3*weights[lo]),y2=1-mean/(3*weights[hi]);
 let left=0,right=1;
 for(let i=0;i<40&&target>0;i++){
   const t=(left+right)/2,u=1-t;
   if(3*u*u*t*y1+3*u*t*t*y2+t*t*t<target)left=t;else right=t;
 }
 const phase=(paceTime[lo]+left*(paceTime[hi]-paceTime[lo]))/paceTime.at(-1);
 return phase;
}
function startPlayback(){
 const duration=60000*total()/wpm;
 const {frames}=pacePlan;
 const phase=phaseAtCursor(pacePlan);
 motion=track.animate(frames,{duration,fill:'both'});
 motion.currentTime=phase*duration; motion.onfinish=()=>{
   cursor=trackWidth();paint();motion.cancel();motion=null;pause();
 };
}
function refreshPlayback(){
 if(total()<=0||!wpm)return;
 const resume=Boolean(motion);
 freezePlayback();
 pacePlan=preparePace();
 const average=Number(wpm.toPrecision(4));
 const cruise=Number(pacePlan.cruiseWpm.toPrecision(4));
 el('rate').textContent=el('dynamic').checked
   ? average+' words/min average · '+cruise+' cruising'
   : average+' words/min';
 if(resume)startPlayback();
}

function tick(now){
 if(seek){
   const t=Math.max(0,Math.min(1,(now-seek.start)/150));
   const eased=1-(1-t)**3;
   cursor=seek.from+(offsets[seek.word]-seek.from)*eased;
   if(t===1)seek=null;
 }
 paint();
 if(seek)frame=requestAnimationFrame(tick);
 else if(playing)startPlayback();
}

function skip(direction){
 freezePlayback();
 let low=0,high=total();
 while(low<high){
   const mid=Math.ceil((low+high)/2);
   if(offsets[mid]<=cursor)low=mid;
   else high=mid-1;
 }
 const origin=seek?.word??low;
 const word=Math.max(0,Math.min(total()-1,origin+direction*Number(el('count').value)));
 if(seek?.word===word)return;
 seek={from:cursor,word,start:performance.now()};
 cancelAnimationFrame(frame);frame=requestAnimationFrame(tick);
 if(!playing)el('play').textContent='Play';
}
function toggle(){
 if(playing){pause();return;}
 if(cursor>=trackWidth()&&!seek)cursor=0;
 cancelAnimationFrame(frame);
 playing=true;previous=performance.now();el('play').textContent='Pause';if(seek)frame=requestAnimationFrame(tick);else startPlayback();
}

function syncSpeed(fromSlider){
 const slider=el('speed');
 if(fromSlider){
   wpm=Math.exp(Number(slider.value));el('minutes').value=Number((total()/wpm).toPrecision(8));
 }else{
   const duration=Number(el('minutes').value);
   if(!(duration>0&&Number.isFinite(total()/duration)))return;
   wpm=total()/duration;
   slider.min=Math.log(Math.min(1,wpm));slider.max=Math.log(Math.max(2000,wpm));slider.step='any';
   slider.value=Math.log(wpm);
 }
 refreshPlayback();
}
el('dynamic').onchange=refreshPlayback;
window.addEventListener('resize',refreshPlayback);
el('speed').oninput=()=>syncSpeed(true);
el('minutes').oninput=()=>syncSpeed(false);
el('minutes').onchange=()=>{if(!(Number(el('minutes').value)>0))el('minutes').value=total()/wpm;};
el('position').onchange=position;
el('count').onchange=()=>{el('count').value=Math.max(1,Math.min(100,Math.floor(+el('count').value)||1));sizeWindow();refreshPlayback();};
el('play').onclick=toggle;
document.addEventListener('keydown',e=>{
 if(ticker.hidden||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,select'))return;
 if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();if(!e.repeat)toggle();}
 if(['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();skip(e.key==='ArrowLeft'?-1:1);
 }
});
function measure(){
 const range=document.createRange(), start=track.getBoundingClientRect().left;
 const cues=[];
 offsets=[];
 for(const span of track.children){
   for(const match of span.textContent.matchAll(/\S+/gu)){
     range.setStart(span.firstChild,match.index);range.setEnd(span.firstChild,match.index+match[0].length);
     const firstWithMarker=match.index===0&&span.classList.contains('paragraph');
     const pixel=(firstWithMarker?span:range).getBoundingClientRect().left-start;
     if(firstWithMarker&&offsets.length&&!span.previousElementSibling?.classList.contains('heading')){
       cues.push({pixel,paragraph:true});
     }
     offsets.push(pixel);
     for(const mark of match[0].matchAll(/\p{Nd}+(?:[.,:/\-\u066b\u066c]\p{Nd}+)*(?:[%‰])?|[.,]+/gu)){
       const end=match.index+mark.index+mark[0].length;
       if(/\p{Nd}/u.test(mark[0])){
         range.setStart(span.firstChild,match.index+mark.index);range.setEnd(span.firstChild,end);
         const bounds=range.getBoundingClientRect();
         cues.push({pixel:bounds.left-start,numberEnd:bounds.right-start});
         continue;
       }
       if(span.classList.contains('heading')&&end===span.textContent.trimEnd().length)continue;
       range.setStart(span.firstChild,end-1);range.setEnd(span.firstChild,end);
       cues.push({pixel:range.getBoundingClientRect().right-start,period:mark[0].includes('.')});
     }
   }
 }
 offsets.push(track.getBoundingClientRect().width);
 separators=cues;
}
function textParts(content){
 const lines=content.replace(/\r\n?/g,'\n').split('\n');
 const parts=[];
 let paragraph=true;
 for(const raw of lines){
   const line=raw.trim();
   if(!line){paragraph=true;continue;}
   const markdown=line.match(/^#{1,6}\s+(.+)$/);
   const heading=Boolean(markdown)||(line.length<70&&/\p{Lu}/u.test(line)&&line===line.toUpperCase());
   parts.push({text:markdown?markdown[1]:line,kind:heading?'heading':'body',paragraph:paragraph||heading||/^\s{2,}|^\t/.test(raw)});
   paragraph=heading;
 }
 return parts;
}
async function openFile(file){
 const id=++request;pause();el('message').textContent='Opening document…';
 try{
   let parts;
   if(/\.pdf$/i.test(file.name)){
     const { extractPdf } = await import('./pdf.js');
     parts = await extractPdf(file);
   }
   else if(/\.txt$/i.test(file.name))parts=textParts(await file.text());
   else throw Error('Choose a TXT or PDF file.');
   if(id!==request)return;
   const fragment=document.createDocumentFragment();
   for(const part of parts){
     const text=part.text.trim().replace(/\s+/gu,' ');
     if(!text)continue;
     const span=document.createElement('span');span.className=part.kind;if(part.paragraph)span.classList.add('paragraph');span.textContent=text+' ';fragment.append(span);
   }
   if(!fragment.childNodes.length)throw Error('No readable text found. For scans, choose a PDF with selectable text.');
   track.replaceChildren(fragment);ticker.hidden=false;el('reader').hidden=false;el('hint').hidden=true;
   document.body.classList.add('reading');el('filename').textContent=file.name;cursor=0;
   measure();sizeWindow();position();syncSpeed(false);paint();pause();el('message').textContent='';el('play').focus();
 }catch(error){if(id===request)el('message').textContent=error.message;}
}
el('choose').onclick=()=>el('file').click();
el('file').onchange=()=>{const file=el('file').files[0];el('file').value='';if(file)openFile(file);};
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)openFile(e.dataTransfer.files[0]);};

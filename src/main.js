import './style.css';
import textRibbonHtml from './text-ribbon.html?raw';
import { showDocument, highlightPassage, renderStats } from './document-view.js';
import { applyLanguage, formatSpeed, t } from './i18n.js';

document.getElementById('app').innerHTML = textRibbonHtml;

const el=id=>document.getElementById(id);
const track=el('track'), ribbon=el('ribbon');
const timeline = el('timeline');
let offsets=[], cursor=0, playing=false, frame=0, previous=0, wpm=0, request=0;
const total=()=>offsets.length-1;
const defaultWordsPerMinute = 125;
let seek=null;
const trackWidth=()=>offsets.at(-1)||0;
let ribbonWidth = 0;
let statusKey = '';

function showStatus(key) {
  statusKey = key;
  el('message').textContent = key ? t(key) : '';
}

function renderPlayButton() {
  const finished = total() > 0 && cursor >= trackWidth() && !seek;
  el('play').textContent = t(playing ? 'pause' : finished ? 'replay' : 'play');
}

function renderSpeed() {
  if (!pacePlan) return;
  const rate = el('rate');
  const dynamic = el('dynamic').checked;
  rate.hidden = dynamic;
  const average = formatSpeed(wpm);
  rate.value = average + ' ' + t('unit');
  rate.title = dynamic ? t('average') + ': ' + rate.value : rate.value;
  rate.setAttribute('aria-label', rate.title);
  const summary = el('dynamic-rate');
  summary.hidden = !dynamic;
  if (dynamic) {
    const minimum = pacePlan.cruiseWpm / Math.max(...pacePlan.weights);
    const maximum = pacePlan.cruiseWpm / Math.min(...pacePlan.weights);
    summary.textContent = formatSpeed(wpm) + ' ' + t('avgShort') + ', ' +
      formatSpeed(minimum) + '/' + formatSpeed(maximum) + ' ' + t('minMax') + ' ' + t('unit');
    summary.title = t('average') + ': ' + rate.value + ' · ' +
      t('cruise') + ': ' + formatSpeed(pacePlan.cruiseWpm) + ' ' + t('unit');
    summary.setAttribute('aria-label', summary.title);
  }
}

function wordAt(pixel) {
  let low = 0, high = total() - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (offsets[mid] <= pixel) low = mid;
    else high = mid - 1;
  }
  return low;
}

function syncDocument(pixel) {
  if (total() <= 0) return;
  highlightPassage(wordAt(pixel), wordAt(pixel + ribbonWidth / 2), wordAt(pixel + ribbonWidth - 0.01));
}

function playbackPixel() {
  const matrix = new DOMMatrixReadOnly(getComputedStyle(track).transform);
  return Math.max(0, Math.min(trackWidth(), -matrix.m41));
}

function followPlayback() {
  syncDocument(playbackPixel());
  updateTimeline(motion.currentTime / pacePlan.duration);
  frame = requestAnimationFrame(followPlayback);
}

function sizeWindow(){
 // Allow five characters and a space per requested word, independent of the file.
 ribbon.style.width = 6 * el('count').valueAsNumber + 'ch';
}
function paint(phase){
 track.style.transform='translate3d('+(-cursor)+'px,0,0)';
 syncDocument(cursor);
 if(pacePlan)updateTimeline(phase ?? phaseAtCursor(pacePlan));
}
function pause(){
 freezePlayback();
 playing=false;seek=null;cancelAnimationFrame(frame);
 renderPlayButton();
}

let separators=[], motion=null, pacePlan=null;
function freezePlayback(){
 if(!motion)return;
 cancelAnimationFrame(frame);
 cursor=playbackPixel();
 paint(motion.currentTime / pacePlan.duration);motion.cancel();motion=null;
}
function preparePace(){
 const end=trackWidth(), middle=ribbon.getBoundingClientRect().width/2;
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
 if(cursor<=0)return 0;
 if(cursor>=trackWidth())return 1;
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
function startPlayback(phase=phaseAtCursor(pacePlan)){
 motion=pacePlan.animation;
 motion.currentTime=phase*pacePlan.duration;
 motion.play();
 motion.onfinish=()=>{
   cursor=trackWidth();paint(1);motion.cancel();motion=null;pause();
 };
 frame=requestAnimationFrame(followPlayback);
}
function refreshPlayback(){
 if(total()<=0||!wpm)return;
 const resume=Boolean(motion);
 freezePlayback();
 ribbonWidth=ribbon.getBoundingClientRect().width;
 syncDocument(cursor);
 pacePlan=preparePace();
 pacePlan.duration = 60000 * total() / wpm;
 pacePlan.animation = new Animation(new KeyframeEffect(track, pacePlan.frames, {
   duration: pacePlan.duration, fill: 'both'
 }), document.timeline);
 updateTimeline(phaseAtCursor(pacePlan));
 renderSpeed();
 if(resume)startPlayback();
}

function clockTime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const pad = value => String(value).padStart(2, '0');
  return (hours ? hours + ':' + pad(minutes) : minutes) + ':' + pad(seconds % 60);
}

function updateTimeline(phase) {
  const fraction = Math.max(0, Math.min(1, phase));
  const seconds = pacePlan.duration / 1000;
  const elapsed = clockTime(Math.floor(fraction * seconds));
  const remaining = '-' + clockTime(Math.ceil((1 - fraction) * seconds));
  timeline.value = fraction * 100;
  const elapsedLabel = el('elapsed'), remainingLabel = el('remaining');
  if (elapsedLabel.textContent !== elapsed) elapsedLabel.textContent = elapsed;
  if (remainingLabel.textContent !== remaining) remainingLabel.textContent = remaining;
 const description = t('elapsed') + ' ' + elapsed + ', ' + t('remaining') + ' ' + remaining.slice(1);
  if (timeline.getAttribute('aria-valuetext') !== description) timeline.setAttribute('aria-valuetext', description);
}

function seekTimeline(fraction) {
  const phase = Math.max(0, Math.min(1, fraction));
  const resume = playing && phase < 1;
  pause();
  // Sample the same keyframes used for playback, including all dynamic-speed cues.
  const animation = pacePlan.animation;
  animation.currentTime = phase * pacePlan.duration;
  cursor = phase === 1 ? trackWidth() : playbackPixel();
  animation.cancel();
  paint(phase);
  if (resume) {
    playing = true;
    startPlayback(phase);
  }
  renderPlayButton();
}

let resumeAfterDrag = false;
timeline.onpointerdown = event => {
  if (event.button !== 0) return;
  resumeAfterDrag = playing;
  timeline.setPointerCapture(event.pointerId);
  pause();
};
timeline.onlostpointercapture = () => {
  if (resumeAfterDrag && !playing && cursor < trackWidth()) toggle();
  resumeAfterDrag = false;
};
timeline.oninput = () => seekTimeline(timeline.valueAsNumber / 100);

function nudgeTimeline(direction) {
  const step = Math.min(5000 / pacePlan.duration, 0.05);
  seekTimeline(timeline.valueAsNumber / 100 + direction * step);
}
timeline.onkeydown = event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  nudgeTimeline(event.key === 'ArrowRight' ? 1 : -1);
};
timeline.addEventListener('wheel', event => {
  if (event.ctrlKey || !event.deltaY) return;
  event.preventDefault();
  nudgeTimeline(Math.sign(event.deltaY));
}, { passive: false });

function tick(now){
 if(seek){
   const t=Math.max(0,Math.min(1,(now-seek.start)/150));
   const eased=1-(1-t)**3;
   cursor=t===1?seek.to:seek.from+(seek.to-seek.from)*eased;
   if(t===1)seek=null;
 }
 paint();
 if(seek)frame=requestAnimationFrame(tick);
 else if(playing)startPlayback();
}

function skip(direction){
 freezePlayback();
 const origin = seek?.to ?? cursor;
 const first = wordAt(origin);
 const last = wordAt(origin + ribbonWidth - 0.01);
 // Carry the boundary word into the new passage, using the actual visible width.
 let target = direction > 0 ? offsets[last] : offsets[first + 1] - ribbonWidth;
 if ((target - origin) * direction <= 0) {
   // A word wider than the window needs more than one step to read.
   target = origin + direction * Math.max(1, ribbonWidth - 1);
 }
 const to = Math.max(0, Math.min(trackWidth(), target));
 if(seek?.to===to)return;
 seek={from:cursor,to,start:performance.now()};
 cancelAnimationFrame(frame);frame=requestAnimationFrame(tick);
 renderPlayButton();
}
function toggle(){
 if(playing){pause();return;}
 if(cursor>=trackWidth()&&!seek)cursor=0;
 cancelAnimationFrame(frame);
 playing=true;previous=performance.now();renderPlayButton();if(seek)frame=requestAnimationFrame(tick);else startPlayback();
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
el('count').onchange=()=>{el('count').value=Math.max(1,Math.min(100,Math.floor(+el('count').value)||1));sizeWindow();refreshPlayback();};
el('play').onclick=toggle;
document.addEventListener('keydown',e=>{
 if(el('player').hidden||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,select'))return;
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
 const id=++request;pause();showStatus('opening');
 try{
   let parts;
   if(/\.pdf$/i.test(file.name)){
     const { extractPdf } = await import('./pdf.js');
     parts = await extractPdf(file);
   }
   else if(/\.txt$/i.test(file.name))parts=textParts(await file.text());
   else { showStatus('unsupported'); return; }
   if(id!==request)return;
   const lines = parts.map(part => ({ ...part, text: part.text.trim().replace(/\s+/gu, ' ') }))
     .filter(part => part.text.length);
   if(!lines.length){showStatus('empty');return;}
   const fragment=document.createDocumentFragment();
   for(const part of lines){
     const span=document.createElement('span');span.className=part.kind;if(part.paragraph)span.classList.add('paragraph');span.textContent=part.text+' ';fragment.append(span);
   }
   pause();
   resumeAfterDrag=false;
   pacePlan=null;
   track.replaceChildren(fragment);el('player').hidden=false;el('reading-controls').hidden=false;el('hint').hidden=true;
   showDocument(lines);
   document.body.classList.add('reading');
   el('filename').textContent=file.name;
   el('filename').hidden=false;
   el('choose').textContent=t('change');
   cursor=0;
   measure();
   el('minutes').value = total() / defaultWordsPerMinute;
   sizeWindow();syncSpeed(false);paint();pause();showStatus('');el('play').focus();
 }catch(error){if(id===request)showStatus(error.name==='PasswordException'?'password':'failed');}
}
el('choose').onclick=()=>el('file').click();
el('file').onchange=()=>{const file=el('file').files[0];el('file').value='';if(file)openFile(file);};
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)openFile(e.dataTransfer.files[0]);};

function renderLanguage(choice) {
  applyLanguage(choice);
  el('choose').textContent = t(total() > 0 ? 'change' : 'open');
  showStatus(statusKey);
  renderPlayButton();
  renderSpeed();
  if (pacePlan) {
    renderStats();
    updateTimeline(motion ? motion.currentTime / pacePlan.duration : phaseAtCursor(pacePlan));
  }
}

el('language').onchange = event => renderLanguage(event.target.value);
renderLanguage();

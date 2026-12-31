export const DAY=86400000, TARGET=.85, threshold=-Math.log2(TARGET);
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export const dateKey=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export const shift=(days)=>{let d=new Date();d.setDate(d.getDate()+days);return dateKey(d)};
export const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
export const probability=(s,t=Date.now())=>s?(s.ok?1:.55)*2**(-Math.max(0,t-s.last)/(s.base*s.scale*DAY)):0;

// Fit a multiplier for the user's half-lives with penalized Bernoulli likelihood.
// Word-specific estimates shrink toward the fit across the user's vocabulary.
const grid=Array.from({length:49},(_,i)=>Math.exp((i-24)*.06));
function fit(xs,center,width){
 let best=center,score=-Infinity;
 for(let scale of grid){
   let ll=-.5*(Math.log(scale/center)/width)**2;
   for(let [gap,ok,initial] of xs){
     const p=clamp(initial*2**(-gap/scale),.0001,.9999);
     ll+=Math.log(ok?p:1-p);
   }
   if(ll>score){score=ll;best=scale}
 }
 return best
}
export function infer(events){
 const stats=new Map(),observations=[];
 for(const {w,t,ok} of events){
   let s=stats.get(w);
   if(!s){
     s={w,base:ok?3:10/(1440*threshold),reviews:[],count:0,correct:0,miss:0};
     stats.set(w,s)
   }else{
     const gap=Math.max(0,(t-s.last)/DAY);
     if(gap>=5/1440){
       let row=[gap/s.base,ok,s.ok?1:.55];s.reviews.push(row);observations.push(row);
     }
     if(!ok)s.base=10/(1440*threshold);
     else if(!s.ok)s.base=Math.max(.9,s.base*3);
     else if(gap>5/1440)s.base=Math.min(365,s.base*(1+Math.min(2.6,3.5*gap/s.base)));
   }
   s.last=t;s.ok=ok;s.count++;s.correct+=+ok;s.miss+=+!ok
 }
 const scale=fit(observations,1,.56);
 for(let s of stats.values()){
    s.scale=s.reviews.length?fit(s.reviews,scale,.48):scale;
    s.due=s.last+Math.max(5*60000,Math.round(DAY*threshold*s.base*s.scale));
 }
 return {stats,scale,samples:observations.length}
}
export const clean=s=>s.normalize('NFKC').toLowerCase().trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ');
export function tokens(s){return clean(s).replace(/['’]/g,'').match(/[a-zà-ž0-9]+/g)||[]}
export function align(ref,attempt){
 const a=tokens(ref),b=tokens(attempt);
 const dp=Array.from({length:a.length+1},(_,i)=>Array.from({length:b.length+1},(_,j)=>i?j?0:i:j));
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+(a[i-1]!==b[j-1]));
 let i=a.length,j=b.length,miss=[];
 while(i||j){
   if(i&&j&&a[i-1]===b[j-1]){i--;j--}
   else if(j&&dp[i][j]===dp[i][j-1]+1)j--;
   else {if(j&&dp[i][j]===dp[i-1][j-1]+1)j--;miss.unshift(a[--i])}
 }
 return {score:Math.round(100*Math.max(0,1-dp[a.length][b.length]/Math.max(1,a.length))),miss}
}
export function stem(word,index){
 let w=word.toLowerCase().replace(/[’']s$/,'');
 if(index.has(w))return index.get(w);
 for(let [ending,sub] of [['ies','y'],['ied','y'],['es',''],['s',''],['ing',''],['ing','e'],['ed',''],['ed','e'],['er',''],['est',''],['ly','']]){
   if(w.endsWith(ending)){
     let k=w.slice(0,-ending.length)+sub;
     if(index.has(k))return index.get(k);
     if(k.at(-1)===k.at(-2)&&index.has(k.slice(0,-1)))return index.get(k.slice(0,-1))
   }
 }
}
export const phrases=['in the context of','in contrast to','with respect to','a growing body of','as a result','in other words','in the long run','by contrast','in light of','in response to','as well as','rather than','in addition to','in particular','in terms of','on the other hand','for instance','in the absence of','in part because','in order to','in turn','as opposed to','at the expense of','in the face of','in spite of','a wide range of','at the same time','for example','in practice','to some extent'];
const sentenceBreaker=new Intl.Segmenter('en',{granularity:'sentence'});
export function splitForReading(paragraph){
 const segments=[];
 for(const {segment} of sentenceBreaker.segment(paragraph)){
   const text=segment.trim();
   if(!text)continue;
   const prev=segments.at(-1)||'';
   const title=/\b(?:Mr|Mrs|Ms|Dr|Prof|Rev|Gen|Gov|Sen|Rep|Lt|Capt|St|Jr|Sr|Fig|No|Vol|Dept|e\.g|i\.e)\.$/i.test(prev);
   const initial=/(?:^|\s)(?:[A-Z]\.)+$/.test(prev)
     && !/^(?:I|The|This|That|They|There|These|Those|We|It|He|She|In|On|For|At|Yet|But|However|After|Before|As|A|An)\b/.test(text);
   const dialogue=/[!?][”’"]$/.test(prev)&&/^[a-z]/.test(text);
   if(title||initial||dialogue)segments[segments.length-1]+=' '+text;
   else segments.push(text);
 }
 return segments
}
export function annotate(paras,index,book,stats,verses=false){
 const freq=new Map();
 const stop=new Set('them their they theirs from with that some such what there here were only after before when where over while most more these those into onto this your have been could might would other first every then than about under also many very same even will must should much each through whom which never just often both early does time said make well says doing using like along very again same almost long'.split(' '));
 let sentences=paras.map(p=>(verses?[p]:splitForReading(p)).map(text=>{
   const ws=tokens(text).map(w=>stem(w,index)).filter(v=>v&&v.f>1450&&v.w.length>3&&!stop.has(v.w.toLowerCase())&&!v.z.startsWith('pron.'));
   for(let v of ws)freq.set(v,(freq.get(v)||0)+1);
   return {text,ws,phrases:phrases.filter(p=>text.toLowerCase().includes(p))}
 }));
 const priority=w=>(w.m&book?2:0)+Math.min(3,freq.get(w))+Math.log10(w.f)+(stats.get(w.w)?.ok===false?4:0)-(stats.get(w.w)?.ok===true?2:0);
 let picks=[...freq.keys()].sort((a,b)=>priority(b)-priority(a)).slice(0,Math.min(20,Math.max(6,Math.ceil(paras.join(' ').length/180))));
 const key=new Set(picks),all=sentences.flat();
 for(let s of all){
    let n=tokens(s.text).length;
    s.rank=new Set(s.ws.filter(w=>key.has(w))).size+2*s.phrases.length+Number(/\b(although|whereas|while|however|suggests?|despite|whether|because|therefore|unless|yet)\b/i.test(s.text))*2-Math.abs(n-22)/10;
 }
 const top=all.slice().sort((a,b)=>b.rank-a.rank).slice(0,Math.min(5,Math.max(1,Math.ceil(all.length/8))));
 return {sentences,picks,key,top}
}

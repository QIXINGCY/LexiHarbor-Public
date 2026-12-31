const defaults={tone:'day',font:'serif',size:20,spacing:1.97,marks:true};
const tones={day:'明亮',paper:'暖纸',night:'夜读'};
const fonts={serif:'Georgia',sans:'Segoe UI'};
const spacing={1.65:'紧凑',1.97:'标准',2.3:'宽松'};
export function preferences(s){
 return {
   tone:Object.hasOwn(tones,s?.tone)?s.tone:defaults.tone,
   font:Object.hasOwn(fonts,s?.font)?s.font:defaults.font,
   size:Number.isInteger(s?.size)&&s.size>=16&&s.size<=30?s.size:defaults.size,
   spacing:Object.hasOwn(spacing,s?.spacing)?Number(s.spacing):defaults.spacing,
   marks:typeof s?.marks==='boolean'?s.marks:true
 }
}

// Articles have no persistent bookmark. Preserve the paragraph at the top
// across live type changes and when toggling the focused layout.
export function keepArticle(main,change){
 const toolbar=main.querySelector('#tr-tools');
 if(!toolbar||!main.scrollTop||main.querySelector('.novel'))return change();
 const rows=[...main.querySelectorAll('.reader article>p')];
 const para=rows.findIndex(row=>row.getBoundingClientRect().bottom>toolbar.offsetHeight+14);
 if(para<0)return change();
 const top=rows[para].getBoundingClientRect().top-toolbar.offsetHeight;
 change();
 const row=main.querySelectorAll('.reader article>p')[para];
 if(row)main.scrollTop+=row.getBoundingClientRect().top-main.querySelector('#tr-tools').offsetHeight-Math.max(10-row.offsetHeight,top)
}
export function readingStyle({main,modal,pop,button,icon,get,save,toast,align}){
 let state={...defaults},pending=Promise.resolve();
 async function init(){state=preferences(await get('reading-style'))}
 function apply(on=true){
   const root=document.body;
   if(!on){delete root.dataset.reading;return}
   root.dataset.reading=state.tone;
   root.classList.toggle('show-saved',state.marks);
   root.style.setProperty('--print-size',state.size+'px');
   root.style.setProperty('--print-font',state.font==='serif'?'Georgia,serif':'"Segoe UI",sans-serif');
   root.style.setProperty('--leading',state.spacing)
 }
 function choices(key,values){
   return Object.entries(values).map(([k,label])=>
     `<button class="type-option opt-${k}" data-do="paper-${key}" data-id="${k}" aria-pressed="${String(state[key])===k}">${label}</button>`).join('')
 }
 function controls(){
   return `<div class="between"><b>页面配色</b><div class="row type-tones">${choices('tone',tones)}</div></div>
     <div class="between"><b>英文字体</b><div class="row">${choices('font',fonts)}</div></div>
     <div class="between"><b>正文字号</b><div class="row type-scale">
       <button class="type-option" data-do="paper-size" data-id="-2" aria-label="减小字号" ${state.size<=16?'disabled':''}>A−</button>
       <output>${state.size}</output>
       <button class="type-option" data-do="paper-size" data-id="2" aria-label="增大字号" ${state.size>=30?'disabled':''}>A+</button>
     </div></div>
     <div class="between"><b>行距</b><div class="row">${choices('spacing',spacing)}</div></div>
     <div class="between"><div><b>标出已收藏的单词</b><small>精读时，橙色点线表示生词本中的词。</small></div>
       <button class="type-switch" role="switch" aria-label="标出已收藏的单词" aria-checked="${state.marks}" data-do="paper-marks">${icon(state.marks?'toggle-right':'toggle-left',31)}</button>
     </div>`
 }
 function dialog(){
   pop(`<h2>阅读设置</h2><div class="type-preview" lang="en">The <span>harbor</span> grew quiet as the last boat sailed home.</div>
   <div id="type-controls">${controls()}</div>
   <div class="between type-foot">${button('paper-reset','恢复默认','rotate-ccw','','link')} ${button('close','完成','check','','primary')}</div>`,'type-modal')
 }
 function handle(op,id){
   if(op==='paper-open')return dialog();
   const key=op.slice(6);
   const next=key==='reset'?defaults:{...state,[key]:key==='size'?state.size+Number(id):key==='marks'?!state.marks:id};
   state=preferences(next);
   align(()=>keepArticle(main,()=>apply()));
   modal.querySelector('#type-controls').innerHTML=controls();
   modal.querySelector(`[data-do="${op}"]${id?'[data-id="'+id+'"]':''}`)?.focus({preventScroll:true});
   pending=save('reading-style',state).catch(()=>toast('无法保存阅读设置，请检查本机存储空间。'))
 }
 return {init,apply,handle,flush:()=>pending}
}

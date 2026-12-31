// The dialog is a separate view so analysis never replaces the reader or
// interrupts translation. All imported text is rendered as escaped content.
export function grammarDialog({modal,pop,button,icon,esc,call,toast,play,splitForReading}){
 let state=null,revision=0;
 const results=new Map();
 const control=(op,label,glyph='',id='',cl='btn')=>button('grammar-'+op,label,glyph,id,cl);
 const badges=a=>`<div class="syntax-tags">${[a.pattern,a.tense,a.voice].map(label=>`<span>${esc(label)}</span>`).join('')}</div>`;
 const title=`<h2><span class="grammar-symbol">${icon('scan-text',20)}</span>语法分析</h2>`;
 const sample='Although it was raining, the students who had finished their work went outside.';
 const live=key=>key===revision&&modal.open&&modal.classList.contains('grammar');
 function editor(value=''){
   revision++;
   pop(`${title}<p>粘贴一段英文，按句查看主干、从句和词性。分析在本机完成。</p>
   <textarea id="grammar-input" maxlength="3000" spellcheck="false" aria-label="英文原文" placeholder="输入英文句子…">${esc(value)}</textarea>
   <div class="between wrap">${control('sample','填入示例','lightbulb','','link')}<div class="row">${state?control('return','返回分析'):''}${control('submit','开始分析','scan-text','','primary')}</div></div>`,'grammar edit');
   modal.querySelector('textarea').focus()
 }
 function insight(data,i){
   const token=data.words[i],head=data.words[token.head-1];
   if(!token)return '';
   return `<b>${esc(token.f)}</b><span>${esc(token.posLabel)}</span><span>原形　${esc(token.lemma)}</span><span>${esc(token.dep)}${head?' · 关联 '+esc(head.f):''}</span>`
 }
 const words=a=>a.words.map((t,i)=>`${esc(t.space)}${t.pos==='PUNCT'?esc(t.f):control('token',esc(t.f),'',i,`syntax-word ${t.role||''}`)}`).join('');
 function lineInfo(x){
   return `<div class="syntax-item"><div class="syntax-caption"><b>${esc(x.label)}</b>${x.extra?`<span>${esc(x.extra)}</span>`:''}${x.ids.length?control('locate','定位原句','highlighter',x.ids.join(','),'syntax-find'):''}</div>
   <div class="syntax-quote" lang="en">${esc(x.value)}</div><div class="syntax-note">${esc(x.hint)}</div></div>`
 }
 function result(a){
   const row=a.parts.map(p=>`<div class="syntax-part ${p.role}"><small>${esc(p.label)}</small><b>${esc(p.value)}</b></div>`).join('');
   return `<div class="syntax-original" lang="en">${words(a)}</div>
   <div id="grammar-gloss" hidden></div>
   <div id="token-info" aria-live="polite">${icon('lightbulb',15)} 点击上方单词，查看它的词性、原形和句法作用。</div>
   <div class="syntax-row"><h3>${a.parts.length?'主句主干':'结构提示'}</h3>${badges(a)}</div>
   ${row?`<div class="syntax-parts">${row}</div>`:''}
   <div class="syntax-note">${esc(a.reason)}</div>
   ${a.details.length?`<div class="syntax-row"><h3>从句与用法</h3></div>${a.details.map(lineInfo).join('')}`:''}
   <div class="syntax-foot">离线自动分析 · 长句、省略句和一词多义的判断可能有误，请结合语境理解。</div>`
 }
 async function show(){
    const s=state, item=s.items[s.index],key=++revision;
    const nav=s.items.length>1?`<div class="syntax-nav">
     <button data-do="grammar-prev" aria-label="上一句" ${!s.index?'disabled':''}>${icon('chevron-left',18)}</button>
     <span>${s.index+1} / ${s.items.length}</span>
     <button data-do="grammar-next" aria-label="下一句" ${s.index+1===s.items.length?'disabled':''}>${icon('chevron-right',18)}</button></div>`:'';
    pop(`<div class="syntax-header">${title}${nav}<div class="row">${play(item.text)}${control('gloss','译文','languages','','syntax-link')}${control('new','分析新句','pen-line','','syntax-link')}</div></div>
    <div id="syntax-results"><p>正在分析句子…</p></div>`,'grammar');
    const box=modal.querySelector('#syntax-results');
    try{
       const analysis=results.get(item.text)||await call('grammar',item.text);
       if(!live(key))return;
       if(results.size>=100)results.delete(results.keys().next().value);
       results.set(item.text,analysis);s.analysis=analysis;
       box.innerHTML=result(analysis);
       if(item.expanded)gloss(true);
    }catch(e){
       if(live(key))box.innerHTML=`<p>${esc(item.text)}</p><p class="syntax-error">${esc(e.message)}</p><div class="row">${control('edit','编辑原句','pen-line')}${control('return','重试','refresh-cw')}</div>`
    }
 }
 async function gloss(always=false){
    const dest=modal.querySelector('#grammar-gloss');if(!dest)return;
    const s=state,item=s.items[s.index],key=revision;
    item.expanded=always||dest.hidden;
    dest.hidden=!item.expanded;
    if(dest.hidden)return;
    dest.textContent='正在读取译文…';
    try{
      if(!item.zh)item.zh=item.load?await item.load():await call('translate',item.text);
      if(live(key))dest.textContent=item.zh
    }catch(e){if(live(key))dest.textContent=e.message}
 }
 function open(items,index=0){
    state={items,index};return show()
 }
 function handle(op,id){
    if(op==='grammar-new')return editor();
    if(op==='grammar-edit')return editor(state.items[state.index].text);
    if(op==='grammar-sample'){
      modal.querySelector('textarea').value=sample;modal.querySelector('textarea').focus();return
    }
    if(op==='grammar-submit'){
      const raw=modal.querySelector('textarea').value.trim();
      if(!/[a-zA-Z]/.test(raw))return toast('请先输入英文原句。');
      const lines=raw.split(/\n+/).flatMap(splitForReading).filter(x=>/[a-zA-Z]/.test(x));
      if(!lines.length)return toast('没有识别到英文句子。');
      return open(lines.map(text=>({text})))
    }
    if(!state)return;
    if(op==='grammar-return')return show();
    if(op==='grammar-prev'||op==='grammar-next'){
      const n=state.index+(op==='grammar-prev'?-1:1);
      if(n>=0&&n<state.items.length){state.index=n;return show()}
    }
    if(op==='grammar-token'){
      modal.querySelectorAll('.syntax-word').forEach(b=>b.classList.toggle('active',b.dataset.id===id));
      modal.querySelector('#token-info').innerHTML=insight(state.analysis,Number(id));
    }
    if(op==='grammar-locate'){
      const set=new Set(id.split(',').map(Number));
      const original=modal.querySelector('.syntax-original');
      const on=original.dataset.locate!==id;
      original.dataset.locate=on?id:'';
      original.querySelectorAll('.syntax-word').forEach(b=>b.classList.toggle('located',on&&set.has(Number(b.dataset.id)+1)));
      modal.querySelectorAll('.syntax-find').forEach(b=>b.setAttribute('aria-pressed',String(on&&b.dataset.id===id)));
      if(on)modal.scrollTop=0
    }
    if(op==='grammar-gloss')return gloss()
 }
 modal.addEventListener('close',()=>{state=null;revision++});
 return {open,handle}
}

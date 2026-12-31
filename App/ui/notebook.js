import {normalizeWord} from './lookup.js';

// Exam words keep their existing history. Other forms, contractions and names
// get their own review key, independent of the currently selected exam book.
const wordPattern=/^\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*$/u;
export const noteKey=(raw,study,tag)=>study&&tag!=='书中用法'&&normalizeWord(raw)===normalizeWord(study.w)?study.w:'@'+normalizeWord(raw);
export const validReadingKey=k=>typeof k==='string'&&k.startsWith('@')&&k.length<=513&&wordPattern.test(k.slice(1))&&k===normalizeWord(k);
const str=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
const fromDeck=(v,time)=>({id:v.w,w:v.w,z:v.z,p:v.p,e:v.e,c:v.c||'',source:'词汇库',tag:'备考词汇',time,updated:time});
export function mergeNotes(local,prefs,deck,now=Date.now()){
 const notes=new Map(local);
 const timestamp=t=>Number.isSafeInteger(t)&&t>=0&&t<=now+60000;
 for(const n of Array.isArray(prefs?.notebook)?prefs.notebook:[]){
   if(!n||typeof n.id!=='string'||!timestamp(n.time)||!timestamp(n.updated)||n.updated<n.time)continue;
   const w=str(n.w,512),id=n.id;
   if(!w||normalizeWord(w)!==normalizeWord(deck.get(id)?.w??id.slice(1))||!deck.has(id)&&!validReadingKey(id))continue;
   if(notes.has(id)&&notes.get(id).updated>=n.updated)continue;
   notes.set(id,{id,w,z:str(n.z,2400),p:str(n.p,160),root:str(n.root,512),form:str(n.form,120),phrase:str(n.phrase,240),
     source:str(n.source,500),tag:str(n.tag,60),e:str(n.e,35000),c:str(n.c,35000),time:n.time,updated:n.updated,edited:n.edited===true})
 }
 // Backwards-compatible import of the old favourites list; never replace
 // an annotated reading card with a generic study example.
 for(const id of Array.isArray(prefs?.favs)?prefs.favs:[]){
   if(deck.has(id)&&!notes.has(id))notes.set(id,fromDeck(deck.get(id),0))
 }
 return notes
}
export function reviewQueue(list,stats,now=Date.now()){
 // Due first, then new cards, then the soonest scheduled reviews.
 const rank=n=>{
   const s=stats.get(n.id);
   return !s?0:s.due<=now?s.due-now-1:s.due-now
 };
 return [...list].sort((a,b)=>rank(a)-rank(b)||b.time-a.time)
}

export function createNotebook({modal,main,esc,fmt,pop,toast,icon,button,ib,act,title,play,emphasis,interval,
     getStats,deck,write,refresh,call,start}){
 let notes=new Map(),query='',filter='all',mode='card',offset=0,hide=false,pending=Promise.resolve();
 const stats=()=>getStats();
 const getState=n=>stats().get(n.id);
 const tabs={all:'全部',new:'未复习',due:'已到期',weak:'需巩固'};
 const modes={card:'翻卡自测',spell:'拼写练习',listen:'听写练习'};
 const size=20;
 const items=()=>[...notes.values()];
 const prefs=(value=notes)=>({favs:[...value.keys()].filter(id=>deck().has(id)),notebook:[...value.values()]});
 function commit(change){
   const task=pending.then(async()=>{
     const next=new Map(notes);
     if(change(next)===false)return false;
     await write(prefs(next));
     notes=next;refresh();
     return true
   });
   pending=task.catch(()=>{});
   return task
 }
 const has=id=>notes.has(id);
 const saved=()=>notes.size;
 const added=n=>({ ...n,time:Date.now(),updated:Date.now()});
 async function put(note){
   if(await commit(m=>m.has(note.id)?false:m.set(note.id,added(note)))){
     filter='all';query='';offset=0;
     toast('已加入生词本')
   }
 }
 function confirmRemoval(id){
   const n=notes.get(id);if(!n)return;
   pop(`<h2>移出「${esc(n.w)}」？</h2><p>将移除这个词的收藏和保存的例句，已完成的练习记录会保留。</p>
     <div class="end">${button('close','取消')}${button('nb-remove','移出生词本','trash-2',id,'wrongbtn')}</div>`)
 }
 async function toggle(v){
   if(has(v.w))return confirmRemoval(v.w);
   return put(fromDeck(v,Date.now()))
 }
 function bind(note,study){
   note.id=noteKey(note.w,study,note.tag);
   const slot=modal.querySelector('.nb-slot');
   if(!slot)return;
   if(!deck().has(note.id)&&!validReadingKey(note.id))return;
   function draw(){
     const exists=has(note.id);
     slot.innerHTML=`<button type="button" class="nb-add${exists?' saved':''}" aria-pressed="${exists}">${icon('bookmark',17)}${exists?'已加入生词本':'加入生词本'}</button>`;
     const add=slot.firstElementChild;
     add.addEventListener('click',async()=>{
       if(has(note.id)){detail(note.id,note);return}
       add.disabled=true;
       try{await put(note);if(slot.isConnected)draw()}
       catch{add.disabled=false;toast('生词保存失败，请检查本机存储空间。')}
     })
   }
   draw();
   // A reader may save while the offline translation is still pending.
   return patch=>{
     Object.assign(note,patch);
     if(!slot.querySelector('.saved,.nb-add:disabled'))return;
     commit(m=>{
       const old=m.get(note.id);
       if(!old||old.e!==note.e||old.source!==note.source||old.edited&&patch.z||patch.z&&old.z||patch.c&&old.c)return false;
       m.set(note.id,{...old,...patch,updated:Date.now()})
     }).catch(()=>toast('未能保存补充译文'))
   }
 }
 function sample(n,translate=false){
   if(!n.e)return '';
   return `<div class="example nb-example"><div class="between"><small>${icon(n.source==='词汇库'?'book-a':'book-open',14)}${esc(n.source)}</small>
     <div class="row">${translate&&!n.c?button('nb-translate','查看译文','',n.id,'link'):''}${play(n.e)}</div></div>
     <div class="en">${emphasis(n.e,n.w)}</div>${n.c?`<p>${esc(n.c)}</p>`:''}</div>`
 }
 const form=n=>[n.root,n.form].filter(Boolean).join(' · ');
 function detail(id,replacement){
   const n=notes.get(id);if(!n)return;
   const s=getState(n);
   const canReplace=replacement?.e&&replacement.source!=='词汇库'&&(n.e!==replacement.e||n.source!==replacement.source);
   pop(`<div class="row"><span class="tag">生词本</span><small>${esc(n.edited?'自定义释义':n.tag)}</small></div>
     <div class="bigword">${esc(n.w)}${play(n.w)}</div>
     ${n.p?`<div class="phon">/${esc(n.p)}/</div>`:''}
     ${form(n)?`<div class="form-info">${esc(form(n))}</div>`:''}
     ${n.phrase?`<div class="phrase-note">${esc(n.phrase)}</div>`:''}
     <div class="nb-definition">${esc(n.z||'暂未收录释义，可以手动补充。')}</div>
     ${button('nb-edit',n.z?'修改释义':'补充释义','pen-line',id,'link')}
     ${sample(n,true)}
     ${canReplace?'<button type="button" class="link nb-replace">把例句换成当前阅读的原句</button>':''}
     <div class="nb-stats">${icon('clock-3',15)}${s?'答对 '+s.correct+' / '+s.count+' 次　·　下次复习 '+interval(s.due-Date.now()):'还没有复习过'}</div>
     <div class="between nb-actions">${button('nb-forget','移出生词本','trash-2',id,'link')}
     ${main.querySelector('#nb-list')?button('nb-one','复习这个词','play',id,'primary'):button('close',main.querySelector('.reader')?'继续阅读':'关闭','check','','primary')}</div>`,'nb-detail');
   modal.querySelector('.nb-replace')?.addEventListener('click',async e=>{
     const target=e.currentTarget;
     try{
       await commit(m=>m.set(id,{...n,source:replacement.source,e:replacement.e,c:replacement.c,phrase:replacement.phrase,updated:Date.now()}));
       if(target.isConnected&&modal.open)detail(id)
     }catch{toast('原句保存失败')}
   })
 }
 const matches=(n,k,now)=>{
   const s=getState(n);
   return k==='all'||k==='new'&&!s||k==='due'&&s?.due<=now||k==='weak'&&s?.ok===false
 };
 function filtered(now=Date.now()){
   const q=normalizeWord(query.trim());
   return items().filter(n=>matches(n,filter,now)&&(!q||[n.w,n.z,n.root,n.source,n.phrase].some(t=>t&&normalizeWord(t).includes(q))))
     .sort((a,b)=>b.time-a.time)
 }
 function card(n){
   const s=getState(n),due=s?.due<=Date.now();
   const state=!s?'未复习':!s.ok?'需巩固':due?'已到期':'已复习';
   const status=!s?'':!s.ok?'weak':due?'due':'nb-ok';
   return `<div class="nb-row">
     <button class="nb-word" ${act('nb-detail',n.id)}><b>${esc(n.w)}</b>
     <small>${n.p?'/'+esc(n.p)+'/':n.root?'原形 · '+esc(n.root):esc(n.tag)}</small></button>${play(n.w)}
     <button class="nb-summary" ${act('nb-detail',n.id)}>
       <span>${hide?'点击查看释义':esc(n.z||'待补充释义')}</span>
       <small>${icon(n.source==='词汇库'?'book-a':'book-open',14)}<span>${esc(n.source)}</span></small>
     </button>
     <button class="nb-schedule" ${act('nb-detail',n.id)}><span class="status ${status}">${state}</span>
       ${s?`<small>${s.due<=Date.now()?'现在复习':interval(s.due-Date.now())}</small>`:''}</button>
     ${ib('nb-detail',n.id,'chevron-right','查看生词')}</div>`
 }
 function page(){
   const sub=notes.size?`已收藏 ${fmt(notes.size)} 词，优先复习到期词和新词。`:'阅读时点开英文单词，点击「加入生词本」保存原句和释义。';
   const controls=`<select id="nb-mode" aria-label="生词复习方式">${Object.entries(modes).map(([k,v])=>`<option value="${k}" ${k===mode?'selected':''}>${v}</option>`).join('')}</select>
     <button id="nb-start" class="primary" data-do="nb-start"></button>`;
   return `<div class="notebook">${title('生词本',sub,notes.size?controls:'')}
     ${notes.size?`<div class="between nb-tools"><label class="search">${icon('search',18)}<input id="nb-search" type="search" value="${esc(query)}" autocomplete="off" placeholder="搜索单词、释义或来源"></label>
       ${button('nb-hide',hide?'显示释义':'隐藏释义',hide?'toggle-right':'toggle-left','','btn')}</div>
       <div class="between wrap"><div class="tabs" id="nb-filters"></div><small id="nb-count"></small></div>`:''}
     <section id="nb-list" class="panel"></section><div id="nb-pager" class="row center"></div></div>`
 }
 function fill(){
   const panel=main.querySelector('#nb-list');if(!panel)return;
   if(!notes.size){
     query='';filter='all';offset=0;
     panel.innerHTML=`<div class="nb-empty"><div class="nb-mark">${icon('notebook-pen',32)}</div><h2>把阅读中遇到的生词收在一起</h2>
      <p>这里也会显示你在词汇库收藏的单词。收藏后就能翻卡、练拼写和听写。</p>
      <div class="row center">${button('nav','名著阅读','library-big','classics','primary')}${button('nav','文章精读','newspaper','read')}</div></div>`;
     return
   }
   const now=Date.now(),list=filtered(now),all=items(),ready=eligible(list),num=Math.min(10,ready.length);
   const startBtn=main.querySelector('#nb-start');
   startBtn.disabled=!num;startBtn.innerHTML=icon('play',17)+'开始复习'+(num?' · '+num+' 词':'');
   main.querySelector('#nb-filters').innerHTML=Object.entries(tabs).map(([k,label])=>button('nb-filter',label+' '+all.filter(n=>matches(n,k,now)).length,'',k,k===filter?'sel':'')).join('');
   main.querySelector('#nb-count').textContent=ready.length<list.length?'有 '+(list.length-ready.length)+' 词需先补充释义':'共 '+fmt(list.length)+' 词';
   const pages=Math.ceil(list.length/size);offset=Math.max(0,Math.min(pages-1,offset));
   panel.innerHTML=list.length?list.slice(size*offset,size*(offset+1)).map(card).join(''):
     `<div class="blank">${icon('search',26)}<p>${query?'没有找到匹配的生词':'当前分类没有生词'}</p>${button('nb-clear','查看全部')}</div>`;
   main.querySelector('#nb-pager').innerHTML=pages>1?ib('nb-page',offset-1,'chevron-left','上一页')+`${offset+1} / ${pages}`+ib('nb-page',offset+1,'chevron-right','下一页'):''
 }
 const eligible=list=>mode==='spell'?list.filter(n=>n.z):list;
 function review(list){
   const ready=eligible(list);
   if(!ready.length)return toast(mode==='spell'?'请先补充生词释义，或换一种复习方式':'当前没有可复习的词');
   const batch=reviewQueue(ready,stats()).slice(0,10).map(n=>({...n,note:n,z:n.z||'暂无释义，请结合原句回忆',e:n.e||''}));
   if(modal.open)modal.close();
   start(mode,batch,batch.length,'notebook')
 }
 async function handle(op,id,target){
   const n=notes.get(id);
   if(op==='nb-start')return review(filtered());
   if(op==='nb-one'&&n)return review([n]);
   if(op==='nb-detail')return detail(id);
   if(op==='nb-forget')return confirmRemoval(id);
   if(op==='nb-remove'){
     await commit(m=>m.delete(id));modal.close();toast('已移出生词本');return
   }
   if(op==='nb-edit'&&n){
     pop(`<h2>修改释义</h2><p>${esc(n.w)}</p><textarea aria-label="生词释义" maxlength="2400" id="nb-meaning">${esc(n.z)}</textarea>
       <div class="end">${button('nb-detail','取消','',id)}${button('nb-save','保存释义','save',id,'primary')}</div>`,'nb-detail');
     modal.querySelector('textarea').focus();return
   }
   if(op==='nb-save'&&n){
     const z=modal.querySelector('#nb-meaning').value.trim();if(!z)return toast('请填写释义');
     await commit(m=>m.set(id,{...m.get(id),z,edited:true,updated:Date.now()}));
     if(modal.open&&target.isConnected)detail(id);
     return
   }
   if(op==='nb-translate'&&n){
     target.disabled=true;target.textContent='翻译中…';
     try{
       const zh=await call('translate',n.e);
       if(!zh?.trim())throw Error('暂未获得译文');
       await commit(m=>{
         const old=m.get(id);if(old?.e!==n.e)return false;
         m.set(id,{...old,c:'本机翻译　'+zh,updated:Date.now()})
       });
       if(target.isConnected&&modal.open)detail(id)
     }finally{target.disabled=false;target.textContent='查看译文'}
     return
   }
   if(op==='nb-filter'){filter=id;offset=0}
   if(op==='nb-clear'){filter='all';query='';main.querySelector('#nb-search').value='';offset=0}
   if(op==='nb-hide'){hide=!hide;target.innerHTML=icon(hide?'toggle-right':'toggle-left',18)+(hide?'显示释义':'隐藏释义')}
   if(op==='nb-page'){offset=Number(id);main.scrollTop=0}
   fill()
 }
 main.addEventListener('input',e=>{
   if(e.target.id==='nb-search'){query=e.target.value;offset=0;fill()}
 });
 main.addEventListener('change',e=>{if(e.target.id==='nb-mode'){mode=e.target.value;fill()}});
 return {page,fill,handle,bind,toggle,has,saved,prefs,sample,flush:()=>pending,
   merge:data=>mergeNotes(notes,data,deck()),set:value=>{notes=value}}
}

import {normalizeWord} from './lookup.js';
import {anchor,example,examples,sameExample,withExamples,sourceTitle,sourceGroup,chooseGap,excerpt} from './contexts.js';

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
   if(!w||normalizeWord(w)!==normalizeWord(deck.get(id)?.w??(id.startsWith('@')?id.slice(1):id)))continue;
   if(!deck.has(id)&&!validReadingKey(id)&&!wordPattern.test(id))continue;
   if(notes.has(id)&&notes.get(id).updated>=n.updated)continue;
   const base={id,w,z:str(n.z,2400),p:str(n.p,160),root:str(n.root,512),form:str(n.form,120),
     source:str(n.source,500),tag:str(n.tag,60),time:n.time,updated:n.updated,edited:n.edited===true};
   notes.set(id,withExamples(base,[n,...(Array.isArray(n.more)?n.more:[])]))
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
     getStats,deck,write,refresh,call,start,locate}){
 let notes=new Map(),query='',filter='all',group='',mode='card',offset=0,hide=false,pending=Promise.resolve();
 let selected=0,preview=null;
 const stats=()=>getStats();
 const getState=n=>stats().get(n.id);
 const tabs={all:'全部',new:'未复习',due:'已到期',weak:'需巩固'};
 const modes={card:'翻卡自测',cloze:'原句填空',spell:'拼写练习',listen:'听写练习'};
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
     filter='all';query='';group='';offset=0;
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
 function bind(note,study,article,para){
   note.id=noteKey(note.w,study,note.tag);
   if(article)note.loc=anchor(article,para);
   const other='@'+normalizeWord(note.w);
   if(!has(note.id)&&has(other)&&note.tag!=='书中用法'&&notes.get(other).tag!=='书中用法')note.id=other;
   const slot=modal.querySelector('.nb-slot');
   if(!slot)return;
   if(!deck().has(note.id)&&!validReadingKey(note.id))return;
   function draw(){
     const exists=has(note.id);
     const fresh=exists&&canCollect(notes.get(note.id),note);
     slot.innerHTML=`<button type="button" class="nb-add${exists?' saved':''}" aria-pressed="${exists}">${icon('bookmark',17)}${fresh?'已收藏 · 收录此句':exists?'已加入生词本':'加入生词本'}</button>`;
     const add=slot.firstElementChild;
     add.addEventListener('click',async()=>{
       if(has(note.id)&&!canCollect(notes.get(note.id),note)){detail(note.id,Math.max(0,examples(notes.get(note.id)).findIndex(ex=>sameExample(ex,note))));return}
       add.disabled=true;
       try{
         if(has(note.id)){
           if(await commit(m=>{
             const old=m.get(note.id);
             if(!old||!canCollect(old,note))return false;
             const next=withExamples(old,[note,...examples(old)]);
             m.set(old.id,{...next,z:next.z||note.z,updated:Date.now()})
           })){
             toast('已收录新原句，原有例句已保留')
           }
         }else await put(note);
         if(slot.isConnected)draw()
       }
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
       if(!old)return false;
       const all=examples(old),i=all.findIndex(ex=>sameExample(ex,note));
       if(i<0||patch.z&&(old.edited||old.z)||patch.c&&all[i].c)return false;
       if(patch.c)all[i].c=patch.c;
       m.set(note.id,{...withExamples(old,all),...(patch.z?patch:{}),updated:Date.now()})
     }).catch(()=>toast('未能保存补充译文'))
   }
 }
 const canCollect=(old,candidate)=>candidate.e&&candidate.source!=='词汇库'&&!examples(old).some(ex=>sameExample(ex,candidate));
 function sample(n,translate=false){
   if(!n.e)return '';
   return `<div class="example nb-example"><div class="between"><small>${icon(n.source==='词汇库'?'book-a':'book-open',14)}${esc(n.source)}</small>
     <div class="row">${translate&&!n.c?button('nb-translate','查看译文','',n.id,'link'):''}${play(n.e)}</div></div>
     <div class="en">${emphasis(n.e,n.w)}</div>${n.c?`<p>${esc(n.c)}</p>`:''}</div>`
 }
 const form=n=>[n.root,n.form].filter(Boolean).join(' · ');
 function detail(id,at=0){
   const saved=notes.get(id);if(!saved)return;
   const all=examples(saved);
   selected=Math.min(Math.max(0,at),Math.max(0,all.length-1));
   const n={...saved,...all[selected]};
   const s=getState(n);
   const canOpen=n.loc||/ · 第 \d+ 段$/.test(n.source);
   const controls=all.length?`<div class="between nb-pages">
     <div class="row">${all.length>1?ib('nb-prev',id,'chevron-left','上一条例句'):''}
     <b>例句 ${selected+1} / ${all.length}</b>
     ${all.length>1?ib('nb-next',id,'chevron-right','下一条例句'):''}</div>
     <div class="row">${canOpen?button('nb-origin','回看原文','book-open',id,'link'):''}
     ${all.length>1?ib('nb-drop',id,'trash-2','移除此例句'):''}</div>
   </div>`:'';
   const inList=main.querySelector('#nb-list');
   const canFill=inList&&n.e&&chooseGap(n,0,[n]);
   pop(`<div class="row"><span class="tag">生词本</span><small>${esc(n.edited?'自定义释义':n.tag)}</small></div>
     <div class="bigword">${esc(n.w)}${play(n.w)}</div>
     ${n.p?`<div class="phon">/${esc(n.p)}/</div>`:''}
     ${form(n)?`<div class="form-info">${esc(form(n))}</div>`:''}
     ${n.phrase?`<div class="phrase-note">${esc(n.phrase)}</div>`:''}
     <div class="nb-definition">${esc(n.z||'暂未收录释义，可以手动补充。')}</div>
     ${button('nb-edit',n.z?'修改释义':'补充释义','pen-line',id,'link')}
     ${controls}${sample(n,true)}
     <div class="nb-stats">${icon('clock-3',15)}${s?'答对 '+s.correct+' / '+s.count+' 次　·　下次复习 '+interval(s.due-Date.now()):'还没有复习过'}</div>
     <div class="between nb-actions wrap">${button('nb-forget','移出生词本','trash-2',id,'link')}
      <div class="row">${canFill?button('nb-gap','练这句话','pen-line',id):''}
      ${inList?button('nb-one','复习这个词','play',id,'primary'):button('close',main.querySelector('.reader')?'继续阅读':'关闭','check','','primary')}</div></div>`,'nb-detail')
 }
 async function origin(n,target){
   const item=examples(n)[selected];
   if(!item)return;
   target.disabled=true;
   try{
     const place=await locate(item);
     if(!modal.open||!target.isConnected)return;
     const parts=place&&excerpt({...item,loc:place.loc},place.paras);
     if(!parts)return toast('未找到相同原句。请检查原书或文章是否仍在本机、版本是否一致。');
     preview=place;
     const book=!!place.loc.book;
     pop(`<h2>回看原文</h2><p>${esc(item.source)}</p>
       <div class="nb-passage" lang="en">${esc(parts[0])}<mark>${emphasis(parts[1],n.w)}</mark>${esc(parts[2])}</div>
       ${item.c?`<p>${esc(item.c)}</p>`:''}
       ${book?'<small>回看不会改变阅读进度。选择「从这里读」才会更新书签。</small>':''}
       <div class="between nb-actions">${button('nb-back','返回生词','arrow-left',n.id,'link')}
       ${button('nb-read','从这里读','book-open',n.id,'primary')}</div>`,'nb-detail')
   }finally{target.disabled=false}
 }
 const contexts=n=>{
   const data=examples(n);
   return group?data.filter(x=>sourceGroup(x)===group):data
 };
 function sources(){
   const all=new Map();
   for(const n of items())for(const x of n.e?examples(n):[n])all.set(sourceGroup(x),sourceTitle(x));
   if(!all.has(group))group='';
   return `<select id="nb-source" aria-label="按书籍或文章筛选"><option value="">全部来源</option>${[...all].map(([k,label])=>
    `<option value="${esc(k)}" ${group===k?'selected':''}>${esc(label)}</option>`).join('')}</select>`
 }
 const matches=(n,k,now)=>{
   const s=getState(n);
   return k==='all'||k==='new'&&!s||k==='due'&&s?.due<=now||k==='weak'&&s?.ok===false
 };
 function filtered(now=Date.now(),category=filter){
   const q=normalizeWord(query.trim());
   const hit=t=>t&&normalizeWord(t).includes(q);
   return items().filter(n=>matches(n,category,now)&&(!group||contexts(n).length||!n.e&&sourceGroup(n)===group)
     &&(!q||[n.w,n.z,n.root,n.source,n.phrase].some(hit)||contexts(n).some(x=>[x.source,x.phrase,x.e,x.c].some(hit))))
     .sort((a,b)=>b.time-a.time)
 }
 function card(n){
   const chosen=contexts(n)[0]||n,count=n.e?1+(n.more?.length||0):0;
   const s=getState(n),due=s?.due<=Date.now();
   const state=!s?'未复习':!s.ok?'需巩固':due?'已到期':'已复习';
   const status=!s?'':!s.ok?'weak':due?'due':'nb-ok';
   return `<div class="nb-row">
     <button class="nb-word" ${act('nb-detail',n.id)}><b>${esc(n.w)}</b>
     <small>${n.p?'/'+esc(n.p)+'/':n.root?'原形 · '+esc(n.root):esc(n.tag)}</small></button>${play(n.w)}
     <button class="nb-summary" ${act('nb-detail',n.id)}>
       <span>${hide?'点击查看释义':esc(n.z||'待补充释义')}</span>
       <small>${icon(chosen.source==='词汇库'?'book-a':'book-open',14)}<span>${esc(chosen.source)}</span>${count>1?`<em>${count} 句</em>`:''}</small>
     </button>
     <button class="nb-schedule" ${act('nb-detail',n.id)}><span class="status ${status}">${state}</span>
       ${s?`<small>${s.due<=Date.now()?'现在复习':interval(s.due-Date.now())}</small>`:''}</button>
     ${ib('nb-detail',n.id,'chevron-right','查看生词')}</div>`
 }
 function page(){
   const sub=notes.size?`已收藏 ${fmt(notes.size)} 词 · ${fmt(items().reduce((a,n)=>a+examples(n).length,0))} 条例句，优先复习到期词和新词。`:'阅读时点开英文单词，点击「加入生词本」保存原句和释义。';
   const controls=`<select id="nb-mode" aria-label="生词复习方式">${Object.entries(modes).map(([k,v])=>`<option value="${k}" ${k===mode?'selected':''}>${v}</option>`).join('')}</select>
     <button id="nb-start" class="primary" data-do="nb-start"></button>`;
   return `<div class="notebook">${title('生词本',sub,notes.size?controls:'')}
     ${notes.size?`<div class="between nb-tools"><label class="search">${icon('search',18)}<input id="nb-search" type="search" value="${esc(query)}" autocomplete="off" placeholder="搜索单词、释义、例句或来源"></label>
       ${sources()}
       ${button('nb-hide',hide?'显示释义':'隐藏释义',hide?'toggle-right':'toggle-left','','btn')}</div>
       <div class="between wrap"><div class="tabs" id="nb-filters"></div><small id="nb-count"></small></div>`:''}
     <section id="nb-list" class="panel"></section><div id="nb-pager" class="row center"></div></div>`
 }
 function fill(){
   const panel=main.querySelector('#nb-list');if(!panel)return;
   if(!notes.size){
     query='';filter='all';group='';offset=0;
     panel.innerHTML=`<div class="nb-empty"><div class="nb-mark">${icon('notebook-pen',32)}</div><h2>把阅读中遇到的生词收在一起</h2>
      <p>阅读时点词并收藏，保留不同场景中的例句。复习时可以翻卡、填空、练拼写和听写。</p>
      <div class="row center">${button('nav','名著阅读','library-big','classics','primary')}${button('nav','文章精读','newspaper','read')}</div></div>`;
     return
   }
   const now=Date.now(),all=filtered(now,'all'),list=all.filter(n=>matches(n,filter,now)),ready=eligible(list,mode),num=Math.min(10,ready.length);
   const startBtn=main.querySelector('#nb-start');
   startBtn.disabled=!num;startBtn.innerHTML=icon('play',17)+'开始复习'+(num?' · '+num+' 词':'');
   main.querySelector('#nb-filters').innerHTML=Object.entries(tabs).map(([k,label])=>button('nb-filter',label+' '+all.filter(n=>matches(n,k,now)).length,'',k,k===filter?'sel':'')).join('');
   main.querySelector('#nb-count').textContent=mode==='cloze'?`${ready.length} / ${list.length} 词可填空 · 需原句含完整词形`:ready.length<list.length?'有 '+(list.length-ready.length)+' 词需先补充释义':'共 '+fmt(list.length)+' 词';
   const pages=Math.ceil(list.length/size);offset=Math.max(0,Math.min(pages-1,offset));
   panel.innerHTML=list.length?list.slice(size*offset,size*(offset+1)).map(card).join(''):
     `<div class="blank">${icon('search',26)}<p>${query?'没有找到匹配的生词':'当前分类没有生词'}</p>${button('nb-clear','查看全部')}</div>`;
   main.querySelector('#nb-pager').innerHTML=pages>1?ib('nb-page',offset-1,'chevron-left','上一页')+`${offset+1} / ${pages}`+ib('nb-page',offset+1,'chevron-right','下一页'):''
 }
 function eligible(list,kind,scoped=true){
   return list.map(n=>{
     const options=scoped?contexts(n):examples(n);
     if(kind==='cloze')return chooseGap(n,getState(n)?.count||0,options);
     if(kind==='spell'&&!n.z)return null;
     return options.length?{...n,...options[0]}:n
   }).filter(Boolean)
 }
 function review(list,kind=mode,scoped=true,exact=false){
   const ready=exact?list:eligible(list,kind,scoped);
   if(!ready.length)return toast(kind==='spell'?'请先补充生词释义，或换一种复习方式':kind==='cloze'?'这组词暂时没有包含完整词形的例句。':'当前没有可复习的词');
   const batch=reviewQueue(ready,stats()).slice(0,10).map(n=>({...n,note:n,z:n.z||'暂无释义，请结合原句回忆',e:n.e||''}));
   if(modal.open)modal.close();
   start(kind,batch,batch.length,'notebook')
 }
 const toStudy=now=>items().filter(n=>!getState(n)||getState(n).due<=now);
 function dashboard(){
   const now=Date.now(),todo=toStudy(now),due=todo.filter(n=>getState(n)).length,available=eligible(items(),'cloze',false).length;
   const line=notes.size?`${due} 词到期　·　${todo.length-due} 词未复习　·　${available} 词可填空`:'在阅读中收藏生词，把遇到的原句变成下一次练习。';
   return `<section class="panel nb-dash between wrap"><div class="row"><span class="nb-mark">${icon('notebook-pen',23)}</span>
    <div><button class="nb-link" ${act('nav','notebook')}>生词复习 ${icon('chevron-right',15)}</button><p>${line}</p></div></div>
    <div class="row wrap">${todo.length?button('nb-today','复习 '+Math.min(10,todo.length)+' 词','history'):''}
     ${available?button('nb-gaps','原句填空','pen-line','','primary'):button('gap-demo','试试原句填空','pen-line')}</div></section>`
 }
 async function handle(op,id,target){
   const n=notes.get(id);
   if(op==='nb-today')return review(toStudy(Date.now()),'card',false);
   if(op==='nb-gaps')return review(items(),'cloze',false);
   if(op==='nb-gap'&&n)return review([chooseGap(n,0,[examples(n)[selected]])].filter(Boolean),'cloze',false,true);
   if(op==='nb-start')return review(filtered());
   if(op==='nb-one'&&n)return review([n]);
   if(op==='nb-detail'&&n)return detail(id,group?examples(n).findIndex(x=>sourceGroup(x)===group):0);
   if(op==='nb-back')return detail(id,selected);
   if(op==='nb-origin'&&n)return origin(n,target);
   if(op==='nb-read'&&preview){modal.close();preview.open();preview=null;return}
   if((op==='nb-next'||op==='nb-prev')&&n){
     const len=examples(n).length;
     return detail(id,(selected+(op==='nb-next'?1:-1)+len)%len)
   }
   if(op==='nb-drop'&&n){
     pop(`<h2>移除这条例句？</h2><p>${esc(examples(n)[selected].e)}</p>
       <div class="end">${button('nb-back','取消','',id)}${button('nb-drop-yes','移除例句','trash-2',id,'wrongbtn')}</div>`);
     return
   }
   if(op==='nb-drop-yes'&&n){
     const item=examples(n)[selected];
     await commit(m=>{
       const old=m.get(id),list=examples(old).filter(x=>!sameExample(item,x));
       if(!list.length)return false;
       m.set(id,{...withExamples(old,list),updated:Date.now()})
     });
     detail(id,selected);return
   }
   if(op==='nb-forget')return confirmRemoval(id);
   if(op==='nb-remove'){
     await commit(m=>m.delete(id));modal.close();toast('已移出生词本');return
   }
   if(op==='nb-edit'&&n){
     pop(`<h2>修改释义</h2><p>${esc(n.w)}</p><textarea aria-label="生词释义" maxlength="2400" id="nb-meaning">${esc(n.z)}</textarea>
       <div class="end">${button('nb-back','取消','',id)}${button('nb-save','保存释义','save',id,'primary')}</div>`,'nb-detail');
     modal.querySelector('textarea').focus();return
   }
   if(op==='nb-save'&&n){
     const z=modal.querySelector('#nb-meaning').value.trim();if(!z)return toast('请填写释义');
     await commit(m=>m.set(id,{...m.get(id),z,edited:true,updated:Date.now()}));
     if(modal.open&&target.isConnected)detail(id,selected);
     return
   }
   if(op==='nb-translate'&&n){
     const item=examples(n)[selected];
     target.disabled=true;target.textContent='翻译中…';
     try{
       const zh=await call('translate',item.e);
       if(!zh?.trim())throw Error('暂未获得译文');
       await commit(m=>{
         const old=m.get(id);if(!old)return false;
         const all=examples(old),match=all.find(ex=>sameExample(item,ex));if(!match)return false;
         match.c='本机翻译　'+zh;
         m.set(id,{...withExamples(old,all),updated:Date.now()})
       });
       if(target.isConnected&&modal.open)detail(id,selected)
     }finally{target.disabled=false;target.textContent='查看译文'}
     return
   }
   if(op==='nb-filter'){filter=id;offset=0}
   if(op==='nb-clear'){filter='all';query='';group='';main.querySelector('#nb-search').value='';main.querySelector('#nb-source').value='';offset=0}
   if(op==='nb-hide'){hide=!hide;target.innerHTML=icon(hide?'toggle-right':'toggle-left',18)+(hide?'显示释义':'隐藏释义')}
   if(op==='nb-page'){offset=Number(id);main.scrollTop=0}
   fill()
 }
 main.addEventListener('input',e=>{
   if(e.target.id==='nb-search'){query=e.target.value;offset=0;fill()}
 });
 main.addEventListener('change',e=>{
   if(e.target.id==='nb-mode'){mode=e.target.value;fill()}
   if(e.target.id==='nb-source'){group=e.target.value;offset=0;filter='all';fill()}
 });
 function markSaved(){
   const known=new Set(items().map(n=>normalizeWord(n.w)));
   for(const node of main.querySelectorAll('.reader .token'))node.classList.toggle('nb-known',known.has(normalizeWord(node.textContent)))
 }
 return {page,fill,handle,bind,toggle,has,saved,prefs,sample,dashboard,markSaved,flush:()=>pending,
   merge:data=>mergeNotes(notes,data,deck()),set:value=>{notes=value}}
}

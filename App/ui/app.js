import {resourceCenter,ready} from './resources.js';
import {DAY,shift,clamp,dateKey,shuffle,probability,infer,clean,tokens,align,annotate,splitForReading} from './engine.js';
import {readingDictionary,readingText} from './lookup.js';
import {createNotebook,validReadingKey} from './notebook.js';
import {originals} from './reading.js';
import {BilingualReader} from './bilingual.js';
import {grammarDialog} from './grammar.js';
import {classicShelf} from './classics.js';
import {anchor,gapParts,normalizeAnswer,hideInLabel} from './contexts.js';
import {readingStyle,keepArticle} from './reader.js';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const app=$('#app'),modal=$('#dialog'),main=$('main'),sidebar=$('#sidebar');
const esc=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const icon=(name,n=20)=>`<svg class="ico" aria-hidden="true" width="${n}" height="${n}"><use href="icons.svg#${name}"/></svg>`;
const act=(op,id='')=>`data-do="${op}" data-id="${esc(id)}"`;
const button=(action,label,ico='',item='',cl='btn')=>`<button class="${cl}" ${act(action,item)}>${ico?icon(ico,18):''}${label}</button>`;
const ib=(op,id,name,label,cl='')=>`<button class="ib ${cl}" ${act(op,id)} title="${label}" aria-label="${label}">${icon(name,19)}</button>`;
const fmt=n=>n.toLocaleString('en-US'),pct=n=>Math.round(n*100)+'%',pad=n=>String(n).padStart(2,'0');
const interval=t=>t<=0?'已到期':t<3600000?Math.ceil(t/60000)+' 分钟后':t<DAY?Math.ceil(t/360000)/10+' 小时后':Math.round(t/DAY*10)/10+' 天后';
let timer,seq=0;const callbacks=new Map();
function toast(t){let box=$('#toast');if(modal.open)modal.append(box);else document.body.append(box);box.textContent=t;box.hidden=false;clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,3600)}
window.chrome.webview.addEventListener('message',({data:{id,result,error}})=>{let req=callbacks.get(id);if(req){callbacks.delete(id);error?req.reject(new Error(error)):req.resolve(result)}});
const call=(type,text='')=>new Promise((resolve,reject)=>{
  const id=++seq;callbacks.set(id,{resolve,reject});window.chrome.webview.postMessage({id,type,text,rate:cfg.speed});
});
function pop(html,cl=''){document.body.append($('#toast'));modal.className=cl;modal.innerHTML=`<div class="pop">${ib('close','','x','关闭','close')}${html}</div>`;if(!modal.open)modal.showModal();modal.scrollTop=0}
modal.addEventListener('close',()=>document.body.append($('#toast')));
modal.addEventListener('click',e=>{if(e.target===modal)modal.close()});
let db,events=[],words,map,index,model,cache=[],page='home',current,quiz,filter='all',query='',offset=0,scope='all',count=10,mode='meaning',source='all',busy=false;
let cfg={book:1,goal:20,speed:0};
const books={1:['CET-6','大学英语六级'],2:['IELTS','雅思'],4:['TOEFL','托福']};
const nav=[['home','layout-dashboard','今日学习'],['library','book-open','词汇库'],['practice','layers','专项练习'],['memory','chart-spline','记忆曲线'],['read','newspaper','文章精读']];
nav.splice(2,0,['notebook','notebook-pen','生词本']);
nav.push(['classics','library-big','名著阅读'],['resources','download','资源中心']);
const modes={
 meaning:['languages','单词翻译','看英文，选释义','从四个中文释义中选出最合适的一项。'],
 spell:['keyboard','单词拼写','看释义，写单词','根据中文释义、首字母和例句提示，拼出目标词。'],
 sentence:['message-square-text','句子翻译','双向翻译练习','在中译英和英译中之间交替。对照参考译文自评，记录实际掌握程度。'],
 listen:['headphones','听力训练','听音，写单词','听英文单词并默写，可重复播放，或用慢速再听一次。'],
 speak:['mic','口语跟读','录音，练表达','朗读例句并回听录音。离线识别会对照原句，标出可能漏读或错读的词。']
};
const settings=()=>({cfg,...notebook.prefs()});
function initDb(){return new Promise((resolve,reject)=>{
 const r=indexedDB.open('harbor',1);
 r.onupgradeneeded=()=>{let b=r.result;b.createObjectStore('data');b.createObjectStore('events',{autoIncrement:true})};
 r.onsuccess=()=>{db=r.result;resolve()};r.onerror=()=>reject(r.error)
})}
function get(key){return new Promise((resolve,reject)=>{
 const r=key?db.transaction('data').objectStore('data').get(key):db.transaction('events').objectStore('events').getAll();
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
})}
function save(key,value){return new Promise((resolve,reject)=>{
 const tx=db.transaction(key?'data':'events','readwrite',{durability:'strict'});
 if(key)tx.objectStore('data').put(value,key);else tx.objectStore('events').add(value);
 tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||new Error("本地写入失败"))
})}
async function backup(){
 await notebook.flush();
 if(await call('export',JSON.stringify({v:1,...settings(),events,positions:classics.progress,custom:cache.filter(a=>a.source==='我的文章')})))toast('学习记录已导出')
}
function restore(){
 return call('import').then(async txt=>{
   if(!txt)return;
   let x=JSON.parse(txt);if(x.v!==1||!Array.isArray(x.events)||!Array.isArray(x.favs)||!Array.isArray(x.custom))throw Error("无法读取该备份");
   await notebook.flush();
   const known=new Set(events.map(e=>e.t+'|'+e.w)),extra=[],newNotes=notebook.merge(x),newCache=cache.slice();
   for(let {t,w,ok,kind} of x.events){
     if((!map.has(w)&&!validReadingKey(w)&&!newNotes.has(w))||!Number.isSafeInteger(t)||t<0||t>Date.now()+DAY||typeof ok!=='boolean'||typeof kind!=='string'||!Object.hasOwn(modes,kind)&&!['card','cloze'].includes(kind))continue;
     let id=t+'|'+w;if(!known.has(id)){known.add(id);extra.push({t,w,ok,kind})}
   }
   for(let a of x.custom)if(typeof a.id==='string'&&a.id.startsWith('own-')&&typeof a.title==='string'&&Array.isArray(a.paras)&&a.paras.every(p=>typeof p==='string')&&!newCache.find(b=>b.id===a.id))newCache.unshift({id:a.id,title:a.title,paras:a.paras,source:'我的文章'});
   const positions=classics.merge(x.positions);
   await new Promise((resolve,reject)=>{
    let tx=db.transaction(['events','data'],'readwrite');for(let e of extra)tx.objectStore('events').add(e);
    tx.objectStore('data').put(positions,'classic-progress');
    tx.objectStore('data').put({cfg,...notebook.prefs(newNotes)},'prefs');tx.objectStore('data').put(newCache,'articles');
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)
   });
   classics.setProgress(positions);
   notebook.set(newNotes);cache=newCache;events.push(...extra);events.sort((a,b)=>a.t-b.t);model=infer(events);render();toast(`已合并 ${extra.length} 条新记录，保留现有计划`)
 })
}
const bookWords=()=>words.filter(v=>v.m&cfg.book);
const isDue=v=>(model.stats.get(v.w)?.due??Infinity)<=Date.now();
const isWeak=v=>model.stats.get(v.w)?.ok===false;
const pickBook=()=>`<select id="book" aria-label="切换词书">${[1,2,4].map(m=>`<option value="${m}" ${m===cfg.book?'selected':''}>${books[m].join('  ')}</option>`).join('')}</select>`;
const title=(t,sub='',right='')=>`<header><div><h1>${t}</h1>${sub?`<p>${sub}</p>`:''}</div><div class="row">${right}</div></header>`;
const head=(t,right='')=>`<div class="between sh"><h2>${t}</h2>${right}</div>`;
const next=(op,text,id='')=>button(op,text+icon('chevron-right',16),'',id,'link');
const play=text=>ib('play',text,'volume-2','朗读','sound');
const grammar=grammarDialog({modal,pop,button,icon,esc,call,toast,play,splitForReading});
const classics=classicShelf({main,modal,esc,fmt,icon,button,act,title,pop,toast,call,save,render,openArticle});
const star=v=>ib('star',v.w,'bookmark',notebook.has(v.w)?'移出生词本':'加入生词本',notebook.has(v.w)?'saved':'');
const tags=v=>[1,2,4].filter(b=>v.m&b).map(b=>`<span class="tag">${books[b][0]}</span>`).join(' ');
function origin(v){return v.s==='LexiHarbor'?'词屿原创':v.s}
function applyData(data){
  words=data.words;
  map=new Map(words.map(v=>[v.w,v]));index=new Map(words.map(v=>[v.w.toLowerCase(),v]));
  classics.update(data.catalog)
}
const resources=resourceCenter({title,esc,icon,button,act,call,toast,get,save,render,active:()=>page==='resources',apply:applyData,modal,pop,book:()=>cfg.book});
function emphasis(s,w){
 let t=esc(s);const k=esc(w).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 return t.replace(new RegExp('(?<![a-z])'+k+'(?![a-z])','gi'),m=>`<b>${m}</b>`)
}
const ex=v=>v.note?notebook.sample(v.note):!v.e?'':`<div class="example"><div class="row"><div class="en">${emphasis(v.e,v.w)}</div>${play(v.e)}</div>${v.c?`<p>${esc(v.c)}</p>`:''}</div>`;
const notebook=createNotebook({modal,main,esc,fmt,pop,toast,icon,button,ib,act,title,play,emphasis,interval,
 getStats:()=>model.stats,deck:()=>map,write:data=>save('prefs',{cfg,...data}),call,start,locate,
 refresh(){
   if(page==='notebook'){render(false);return}
   if(page==='article'&&current.marked&&!current.quiet)notebook.markSaved();
   if(page==='library'&&filter==='star')fillLibrary();
   $$('[data-do="star"]').forEach(el=>el.outerHTML=star(map.get(el.dataset.id)));
   updateNoteCount()
 }});
const flushReading=window.flushReading;
const style=readingStyle({main,modal,pop,button,icon,get,save,toast,align:classics.translate});
let writingGrade=Promise.resolve();
window.flushReading=()=>Promise.all([flushReading(),notebook.flush(),writingGrade,style.flush()]);
const lookup=readingDictionary({modal,pop,esc,play,button,notebook,showWord,emphasis});
function showWord(v,note='',context='',reading=false){
 let s=model.stats.get(v.w);
 pop(`<div class="row">${tags(v)}</div>
 <div class="bigword">${esc(v.w)} ${play(v.w)} <span class="nb-slot"></span></div>${v.p?`<div class="phon">/${esc(v.p)}/</div>`:''}
 ${note}<div class="definition">${esc(v.z)}</div>${context}${ex(v)}<small>资料来源　${esc(origin(v))}</small>
 ${s?`<div class="inset">练习 ${s.count} 次　正确 ${s.correct} 次　预计回忆率 ${pct(probability(s))}<br>下次复习　${interval(s.due-Date.now())} ${s.reviews.length?'· 已参与曲线拟合':'· 等待间隔复习'}</div>`:''}
 <div class="end">${v.e?button('analyze-example','例句语法','scan-text',v.w):''}${button('drill','练习这个词','graduation-cap',v.w,'primary')}</div>`)
 if(!reading){
   const para=page==='article'?current.sentences.findIndex(row=>row.some(sentence=>sentence.ws.includes(v))):-1;
   const sentence=current?.sentences[para]?.find(s=>s.ws.includes(v));
   const src=sentence?(current.a.book?current.a.source:current.a.title)+' · 第 '+(para+1)+' 段':'词汇库';
   notebook.bind({w:v.w,p:v.p,z:v.z,e:sentence?.text||v.e,c:sentence?current.tr.units[sentence.line].reference||'':v.c||'',source:src,tag:'备考词汇'},v,sentence?current.a:null,para)
 }
}
function streak(){
 const active=new Set(events.map(e=>dateKey(new Date(e.t))));
 const off=active.has(shift(0))?0:-1;
 let i=0;while(active.has(shift(off-i)))i++;
 return i
}
function today(){
 let start=new Date();start.setHours(0,0,0,0);
 return new Set(events.filter(e=>e.t>=start.getTime()&&map.get(e.w)?.m&cfg.book).map(e=>e.w))
}
function updateNoteCount(){
 const badge=$('#nb-badge');
 if(badge){badge.textContent=fmt(notebook.saved());badge.hidden=!notebook.saved()}
}
function layout(){
 const active=page==='article'?(current.a.book?'classics':'read'):page==='quiz'?(quiz.back==='notebook'?'notebook':'practice'):page;
 sidebar.innerHTML=`<div class="brand"><img src="mark.svg"><div>词屿<small>LexiHarbor</small></div></div>
 <div class="eyebrow">学习空间</div>${nav.map(([k,i,t])=>button('nav',t+(k==='notebook'?'<span id="nb-badge" hidden></span>':''),i,k,'nav '+(active===k?'active':''))).join('')}
 <div class="spacer"></div><button class="bookbox" ${act('choose')}><span class="bookico">${icon('book-marked',19)}</span><div><small>当前词书</small><strong>${books[cfg.book][0]}</strong></div>${icon('chevron-down',16)}</button>
 ${button('nav','学习设置','settings','settings','nav '+(page==='settings'?'active':''))}`
 updateNoteCount()
}
function tiles(){
 return `<div class="tiles">${Object.entries(modes).map(([key,[i,t,s]],j)=>`<button ${act('mode',key)} class="panel tile c${j}"><div class="tiletop"><span class="spot">${icon(i,23)}</span>${icon('chevron-right',16)}</div><b>${t}</b><p>${s}</p></button>`).join('')}</div>`
}
function home(){
 let d=new Date(),done=today().size,book=bookWords(),n=book.filter(isDue).length;
 const daily=book.filter(v=>v.s==='LexiHarbor'&&v.e);if(!daily.length)daily.push(...book.filter(v=>v.e));
 const v=daily[Math.floor(+new Date(shift(0))/DAY)%daily.length];
 return title('今日学习','',`<div class="date">${icon('calendar-days',17)}${d.getMonth()+1} 月 ${d.getDate()} 日　星期${'日一二三四五六'[d.getDay()]}</div><div class="streak">${icon('flame',17)}连续 ${streak()} 天</div>`)
 +(!ready('decks')?`<section class="panel pack-banner"><div><b>从原创词卡开始</b><p>在资源中心添加备考词表、离线工具和英文名著。</p></div>${button('nav','资源中心','download','resources')}</section>`:'')
 +`<div class="duo"><section class="hero"><div class="row"><span class="bookpill">${icon('book-open',16)} ${books[cfg.book].join(' · ')}</span>${ib('choose','','settings-2','调整计划')}</div>
 <div class="goal"><b>${done}</b><span>/ ${cfg.goal} 词</span></div>
 <div class="bar"><i style="width:${Math.min(100,done*100/cfg.goal)}%"></i></div>
 <div class="muted">${done>=cfg.goal?'今日目标已完成':'今日已学 '+done+' 词'}<span class="sep">·</span>待复习 ${n} 词</div>
 ${button('start',(done>=cfg.goal?'继续学习':'开始学习')+icon('arrow-right',19),'','card','primary')}</section>
 <section class="panel daily">${head(`<span class="dailyico">${icon('sun',20)}</span>每日一词`,star(v))}
 <div class="bigword"><button ${act('word',v.w)}>${esc(v.w)}</button>${play(v.w)}</div>
 <div class="phon">${v.p?`/${esc(v.p)}/`:''}</div><div class="short">${esc(v.z)}</div>
 <button class="quote" ${act('word',v.w)}>${emphasis(v.e,v.w)}</button></section></div>
 ${notebook.dashboard()}
 ${head('专项练习',next('nav','全部练习','practice'))}${tiles()}
 ${head('推荐精读',next('nav','更多文章','read'))}${classics.continueLink()}<div class="grid2">${articles().slice(0,2).map(articleTile).join('')}</div>`
}

const status=v=>!model.stats.has(v.w)?'未学':isWeak(v)?'需巩固':isDue(v)?'待复习':'已练习';
function wordRows(list){
 return list.map(v=>`<div class="wordrow"><button class="term" ${act('word',v.w)}>${esc(v.w)}${v.p?`<small>/${esc(v.p)}/</small>`:''}</button>${play(v.w)}<button ${act('word',v.w)} class="zh">${esc(v.z)}</button><span class="status ${isWeak(v)?'weak':isDue(v)?'due':''}">${status(v)}</span>${star(v)}</div>`).join('')
}
const blank=(text,extra='')=>`<div class="blank">${icon('book-open',30)}<p>${text}</p>${extra}</div>`;
const opts={all:'全部',new:'未学',due:'待复习',weak:'错词',star:'收藏'};
const pool=(type,base=bookWords())=>base.filter(v=>type==='all'||type==='star'&&notebook.has(v.w)||type==='new'&&!model.stats.has(v.w)||type==='weak'&&isWeak(v)||type==='due'&&isDue(v));
function library(){
 return title('词汇库',`当前词书收录 ${fmt(bookWords().length)} 个词条。`,button('nav','添加词表','download','resources')+pickBook())+
 `<div class="row control"><label class="search">${icon('search',18)}<input id="query" type="search" value="${esc(query)}" placeholder="搜索英文单词或中文释义" autocomplete="off"></label>${button('filtered','练习筛选结果','play','','primary')}</div>
 <div class="between wrap"><div class="tabs">${Object.entries(opts).map(([k,v])=>button('filter',v,'',k,filter===k?'sel':'')).join('')}</div><small id="total"></small></div>
 <section class="panel" id="rows"></section><div id="pager" class="row center"></div>`
}
function matchWords(){
 const q=clean(query);let result=pool(filter);
 if(!q)return result;
 const a=[],b=[],c=[];
 for(let v of result){let k=v.w.toLowerCase();if(k===q)a.push(v);else if(k.startsWith(q))b.push(v);else if(k.includes(q)||v.z.includes(q))c.push(v)}
 return [...a,...b,...c]
}
function fillLibrary(){
 let list=matchWords();offset=clamp(offset,0,Math.max(0,Math.ceil(list.length/30)-1));
 $('#total').textContent=fmt(list.length)+' 个词条';
 $('#rows').innerHTML=list.length?wordRows(list.slice(offset*30,offset*30+30)):blank('当前词书中没有匹配的词条');
 $('#pager').innerHTML=list.length>30?`${ib('jump',0,'chevrons-left','首页')}${ib('jump',offset-1,'chevron-left','上一页')}${offset+1} / ${Math.ceil(list.length/30)}${ib('jump',offset+1,'chevron-right','下一页')}${ib('jump',Math.ceil(list.length/30)-1,'chevrons-right','末页')}`:''
}
function practice(){
 const all=bookWords(),list=pool(scope,all),available=eligible(list,mode);
 return title('专项练习','选择练习方式，按需训练听、说、读、写。',pickBook())+tiles().replace(`class="panel tile c${Object.keys(modes).indexOf(mode)}`,`class="panel tile selected c${Object.keys(modes).indexOf(mode)}`)+
 `<section class="panel setup">${head(modes[mode][1])}<p>${modes[mode][3]}</p>
 <h3>练习范围</h3><div class="row wrap">${Object.entries(opts).map(([id,t])=>button('scope',`${t} <span>${fmt(pool(id,all).length)}</span>`,'',id,id===scope?'choice on':'choice')).join('')}</div>
 <h3>每组题数</h3><div class="row">${[5,10,20,30].map(n=>button('count',n+' 题','',n,n===count?'choice on':'choice')).join('')}</div>
 <div class="between foot"><span>${available.length?`本轮 ${Math.min(count,available.length)} 题 · 书内优先复习到期词`:'该范围内没有可用的题目，请更换范围。'}</span><button class="primary" ${act('start',mode)} ${available.length?'':'disabled'}>开始练习 ${icon('arrow-right',19)}</button></div></section>`
}
function eligible(list,kind){
 return list.filter(v=>kind==='sentence'?v.c&&v.c.length>3&&v.e.length<135:kind==='speak'?v.e&&v.e.length<115&&!/\d/.test(v.e):['spell','listen'].includes(kind)?/^[a-z][a-z'-]{2,20}$/i.test(v.w):true)
}
function selectWords(list,num,kind){
 const eligibleList=eligible(list,kind);
 const due=eligibleList.filter(isDue).sort((a,b)=>model.stats.get(a.w).due-model.stats.get(b.w).due);
 const rest=shuffle(eligibleList.filter(v=>!isDue(v)));
 // Focus new sessions on useful exam words. Keep all entries reachable in the library.
 const score=v=>(model.stats.has(v.w)?6:0)+(v.f<1000?2:v.f>30000?3:0)+(!v.c?1:0)+(v.w.length<4?2:0);
 if(scope==='all'||kind==='card')rest.sort((a,b)=>score(a)-score(b));
 return [...due,...rest].slice(0,num)
}
function tryGaps(){
 const list=[];
 for(const v of shuffle(bookWords().filter(v=>v.e&&v.w.length>3&&v.w.length<15&&v.e.length<=165))){
   const gaps=gapParts(v.w,v.e);if(!gaps)continue;
   list.push({...v,gaps});
   if(list.length===5)break
 }
 start('cloze',list,list.length,'home')
}
function start(kind,list=null,num=count,back=page==='quiz'?'practice':page){
 let batch;
 if((back==='notebook'||kind==='cloze')&&list)batch=list.slice(0,num);
 else if(!list&&kind==='card'){
    let seen=today(),size=Math.max(1,cfg.goal-seen.size);
    if(seen.size>=cfg.goal)size=10;
    let items=bookWords().filter(v=>!seen.has(v.w)||isDue(v));
    batch=selectWords(items,size,kind)
 }else batch=selectWords(list??pool(scope),num,kind);
 if(!batch.length){toast('暂时没有符合条件的词条');return}
 quiz={kind,batch,pos:0,results:[],back};
 page='quiz';question()
}
function question(){
 let q=quiz;
 q.hint=false;
 q.v=q.batch[q.pos];q.flipped=false;q.answered=false;q.compared=false;q.recording=false;q.heard='';q.audio=false;q.busy=false;q.input='';
 if(q.v&&q.kind==='meaning'){
    let cut=v=>v.z.split('；').slice(0,2).join('；').slice(0,60);
    const wrong=shuffle(bookWords().filter(v=>v!==q.v&&v.z.slice(0,2)===q.v.z.slice(0,2)&&v.z.length<60));
    const choices=new Set([cut(q.v)]);
    for(let w of [...wrong,...shuffle(words)]){
       choices.add(cut(w));if(choices.size===4)break
    }
    q.options=shuffle([...choices]);q.correct=q.options.indexOf(cut(q.v));q.chosen=-1
 }
 render();
 if(q.v&&['listen','card'].includes(q.kind))call('speak',q.v.w).catch(e=>toast(e.message))
}
const paired=(a,b)=>`<div class="row center">${button('grade',a,'x','0','wrongbtn')}${button('grade',b,'check','1','primary')}</div>`;
function testPage(){
 const q=quiz,v=q.v,k=q.kind,fromNotes=q.back==='notebook';let total=q.batch.length;
 if(!v){
   let good=q.results.filter(a=>a.ok).length,miss=q.results.filter(a=>!a.ok).map(a=>a.v);
   const exit=fromNotes?button('nav','回到生词本','notebook-pen','notebook',miss.length?'btn':'primary'):button('nav','回到首页','','home');
   const retry=miss.length?button('again','重练错题 '+miss.length,'rotate-ccw','','primary'):fromNotes?'':button('nav','查看记忆曲线','chart-spline','memory','primary');
   const missed=fromNotes?miss.map(n=>`<div class="nb-missed"><b>${esc(n.w)}</b>${play(n.w)}<span>${esc(n.z)}</span></div>`).join(''):wordRows(miss);
   return `<section class="panel complete"><div class="award">${icon('trophy',42)}</div><h1>本组练习完成</h1><p>共 ${total} 题　答对 ${good} 题　正确率 ${pct(good/total)}</p><p>复习时间已按本次表现更新。</p>
   <div class="row center">${exit}${retry}</div></section>${miss.length?head('本组错词')+`<section class="panel">${missed}</section>`:''}`
 }
 let body='',foot='',prompt='',once=q.answered,show=once||q.flipped;
 const w=esc(v.w),label=k==='cloze'?'原句填空':k==='card'?(fromNotes?'翻卡自测':'今日计划'):modes[k][1];
 const word=`<div class="bigword center">${w}${play(v.w)}</div>`+(v.p?`<div class="phon">/${esc(v.p)}/</div>`:'');
 const spellingHint=k==='spell'?v.e.replace(new RegExp('(?<![a-z])'+v.w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![a-z])','gi'),'________'):'';
 const entry=(hint,large=false)=>`<${large?'textarea':'input'} id="answer" placeholder="${hint}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="${large?500:Math.max(80,v.w.length)}" ${once||q.compared?'readonly':''} ${large?`>${esc(q.input)}</textarea>`:`value="${esc(q.input)}">`}`;
 if(k==='card'){
    prompt='先回想单词的意思，再翻看释义';body=word;
    if(show)body+=`<div class="definition">${esc(v.z)}</div>${v.note?.phrase?`<div class="phrase-note">${esc(v.note.phrase)}</div>`:''}${ex(v)}`;
    else if(v.note?.e)body+=notebook.sample({...v.note,c:''});
    if(!once)foot=show?paired('没记住','记住了'):button('flip','查看释义','book-open','','primary')
 }else if(k==='meaning'){
    prompt='选出正确的中文释义';body=word+`<div class="options">${q.options.map((s,i)=>`<button ${act('answer',i)} class="${once?i===q.correct?'correct':i===q.chosen?'incorrect':'':''}" ${once?'disabled':''}><b>${'ABCD'[i]}</b>${esc(s)}</button>`).join('')}</div>`
 }else if(k==='spell'||k==='listen'){
    prompt=k==='spell'?'请拼出对应的英文单词':'听录音，写下你听到的单词';
    body=k==='spell'?`<div class="clue">${esc(v.z)}</div><p>${v.w.length} 个字符 · 首字母 ${esc(v.w[0])}</p>${spellingHint!==v.e?'<div class="hint">'+esc(spellingHint)+'</div>':''}`:`<div class="row center">${button('play', '播放单词','volume-2',v.w,'primary')}${button('slow','慢速播放','audio-lines',v.w)}</div>`;
    body+=entry('输入英文，按 Enter 提交');
    if(!once)foot=button('submit','提交答案','check','','primary')
 }else if(k==='cloze'){
   prompt='根据原句，填入缺少的英文单词'+(v.gaps.length>3?'（各处填写同一词）':'');
   const status=once?(q.results.at(-1).ok?'pass':'fail'):'';
   const blank=token=>once?`<mark class="gap-key ${status}">${esc(token)}</mark>`:`<span class="gap-blank" aria-label="空格"></span>`;
   const sentence=v.gaps.map((s,i)=>i%2?blank(s):esc(s)).join('');
   const label=v.source||'词汇库例句';
   body=`<div class="gap-card"><small>${icon('book-open',15)}${esc(once?label:hideInLabel(label,v.w))}</small><div lang="en">${sentence}</div>
    ${once?`<div class="gap-tr">${esc(v.c)}${play(v.e)}</div>`:''}</div>`;
   if(!once){
     body+=entry('输入单词，按 Enter 提交')+`<div class="gap-hint">${q.hint?
       `<b>${esc(v.w[0])} · ${[...v.w].length} 个字符</b>　${esc(v.note&&!v.note.z?'':v.z)}`:button('gap-hint','给我提示','lightbulb','','link')}</div>`;
     foot=button('submit','提交答案','check','','primary')
   }else{
     body+=`<div class="gap-response">${q.input.trim()?'你的答案　'+esc(q.input):'本题已跳过'}${q.hint?'　·　已用提示':''}</div>`
   }
 }else if(k==='sentence'){
    let zh=q.pos%2===1;
    prompt=zh?'请把句子译成英文':'请把句子译成中文';
    body=`<div class="clue">${esc(zh?v.c:v.e)} ${zh?'':play(v.e)}</div>`+entry('在这里输入译文…',true);
    if(q.compared||once){
      body+=`<div class="inset left"><small>参考译文 · 允许不同表述</small><div>${esc(zh?v.e:v.c)} ${zh?play(v.e):''}</div><p>请核对主旨、时态、否定和关键信息，再为自己的译文评分。</p></div>`;
      if(!once)foot=paired('仍需练习','意思准确')
    }else foot=button('submit','对照译文','book-open','','primary')
 }else{
   prompt='朗读下方句子，完成后停止录音';
   body=`<div class="clue">${esc(v.e)} ${play(v.e)}</div><p>仅在本机识别 · 最长 30 秒 · 按识别词序计算匹配度</p>`;
   if(!once)body+=`<div class="row center mic">${q.busy?'正在识别…':button('record',q.recording?'结束录音 <span id="seconds"></span>':q.audio?'重新录音':'开始录音',q.recording?'square':'mic','',q.recording?'wrongbtn':'primary')}${q.audio&&!q.recording?button('replay','回听','headphones'):''}</div>`;
   if(q.audio&&!q.recording){
    const r=align(v.e,q.heard);
    body+=`<div class="inset left">识别结果　${esc(q.heard)||'未识别出英语，请靠近麦克风再试一次。'}${q.heard?`<div>匹配度 <b>${r.score}%</b>　${r.miss.length?'重点再读　'+esc(r.miss.join(' · ')):'未检测到漏读词'}</div><p>识别可能有误。此分数只表示转写与原句的接近程度。</p>`:''}</div>`;
    if(q.heard&&!once)foot=button('grade',r.score>=75?'记录为通过':'记录为需巩固','check',r.score>=75?'1':'0','primary')
   }
 }
 if(once){
   let s=model.stats.get(v.note?.id||v.w);
   body+=`<div class="feedback ${s.ok?'pass':'fail'}"><b>${s.ok?'已掌握本题':'继续巩固'}</b>　下次复习 · ${interval(s.due-Date.now())}</div>`;
   if(k!=='card')body+=`<div class="left"><strong>${w}</strong> ${play(v.w)}　${esc(v.z)}${!['sentence','cloze'].includes(k)?ex(v):''}</div>`;
   foot=button('next',(q.pos===total-1?'查看结果':'下一题')+icon('arrow-right',18),'','','primary')
 }else if(k!=='card'&&!q.compared&&!q.busy&&!q.recording)foot+=button('skip','不会，查看答案','','','link')
 return `<div class="between quizbar">${button('leave','结束练习','arrow-left','','link')}<b>${label}　·　${fromNotes?'生词本':books[cfg.book][0]}</b><span>${q.pos+1} / ${total}</span></div><div class="bar progress"><i style="width:${100*(q.pos+Number(once))/total}%"></i></div>
 <section class="panel quiz ${k==='cloze'?'gap-quiz':''}"><div class="between">${fromNotes?`<span class="tag">${esc(v.edited?'自定义释义':v.tag)}</span>`:(tags(v)?'<div>'+tags(v)+'</div>':'')+star(v)}</div>
 <p>${prompt}</p>${body}<div class="row center qfoot">${foot}</div></section>`
}
async function grade(ok){
 const q=quiz;if(!q?.v||q.answered||q.busy||q.recording)return;
 q.busy=true;
 const a={w:q.v.note?.id||q.v.w,kind:q.kind,ok,t:Date.now()};
 try{writingGrade=save(null,a);await writingGrade;events.push(a);model=infer(events);q.answered=true;q.results.push({v:q.v,ok})}
 finally{q.busy=false}
 if(quiz===q){render();$('.qfoot')?.scrollIntoView({block:'nearest'})}
}
async function submit(){
 let q=quiz;if(!q||q.answered||q.compared)return;
 q.input=$('#answer').value;
 if(!q.input.trim())return toast('请先输入答案，或选择「不会」');
 if(q.kind==='sentence'){q.compared=true;render()}else await grade(normalizeAnswer(clean(q.input))===normalizeAnswer(clean(q.v.w)))
}
let ticker;
async function record(){
 const q=quiz;if(!q?.v||q.busy||q.answered)return;
 if(q.recording){
    clearInterval(ticker);q.busy=true;q.recording=false;q.audio=false;render();
    try{q.heard=await call('finish');q.audio=true}finally{q.busy=false;if(quiz===q)render()}
 }else{
   q.busy=true;try{await call('record')}finally{q.busy=false}
   if(quiz!==q){await call('cancel');return}
   q.recording=true;render();let start=Date.now();ticker=setInterval(()=>{
      let seconds=Math.floor((Date.now()-start)/1000);if($('#seconds'))$('#seconds').textContent=seconds+'s';
      if(seconds>=30)record().catch(e=>toast(e.message))
   },300)
 }
}
function leave(){
 clearInterval(ticker);
 if(quiz?.recording)call('cancel').catch(()=>{});
 quiz=null;call('stop').catch(()=>{})
}

function memory(){
 const list=bookWords(),studied=list.filter(v=>model.stats.has(v.w)),due=pool('due',studied),weak=pool('weak',studied),attempts=events.filter(e=>map.get(e.w)?.m&cfg.book);
 const avg=t=>studied.length?studied.reduce((sum,v)=>sum+probability(model.stats.get(v.w),t),0)/studied.length:0;
 const now=Date.now(),points=Array.from({length:57},(_,i)=>`${42+i*68/8},${(15+(1-avg(now+DAY*i/8))*152).toFixed(2)}`).join(' ');
 const trend=Array.from({length:7},(_,i)=>{let day=shift(i-6);return [day.slice(5).replace('-','/'),attempts.filter(e=>dateKey(new Date(e.t))===day).length]});
 let max=Math.max(...trend.map(a=>a[1]),1);
 const graph=`<svg class="chart" viewBox="0 0 544 200" aria-label="未来七天预计记忆保持率">
 <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#4382fa" stop-opacity=".23"/><stop offset="1" stop-color="#4382fa" stop-opacity=".02"/></linearGradient></defs>
 ${[0,1,2,3,4].map(i=>`<path d="M42 ${15+i*38}h476" stroke="#e4ebf4"/><text x="0" y="${19+i*38}">${100-i*25}%</text>`).join('')}
 ${[0,1,2,3,4,5,6,7].map(i=>`<text text-anchor="middle" x="${42+i*68}" y="191">${i?i+' 天':'当前'}</text>`).join('')}
 <polygon points="42,167 ${points} 518,167" fill="url(#fill)"/><polyline points="${points}" stroke-width="3" stroke="#3978f6" fill="none"/>
 ${[0,1,2,3,4,5,6,7].map(i=>`<circle r="3.5" cx="${42+i*68}" cy="${15+(1-avg(now+i*DAY))*152}" fill="white" stroke="#3978f6" stroke-width="2"><title>${pct(avg(now+i*DAY))}</title></circle>`).join('')}</svg>`;
 return title('记忆曲线','根据你的间隔复习表现，预计每个词下一次需要复习的时间。',pickBook())+
 `<div class="metrics">${[['已练词汇',fmt(studied.length),'词'],['累计正确率',attempts.length?pct(attempts.filter(e=>e.ok).length/attempts.length):'—',''],['预计仍记得',studied.length?pct(avg(now)):'—',''],['到期复习',due.length,'词']].map(([label,n,u])=>`<div class="panel metric"><p>${label}</p><b>${n}</b> ${u}</div>`).join('')}</div>
 <div class="duo charts"><div class="panel">${head('记忆保持率',ib('explain','','circle-help','了解拟合方式'))}
 ${studied.length?graph:blank('完成首次练习后，这里会显示预计记忆曲线。',button('start','开始学习','play','card','primary'))}
 <p class="note">假设未来 7 天不再复习 · ${model.samples?`已用 ${model.samples} 次间隔记录拟合个人曲线`:'等待间隔复习，当前使用初始参数'}</p></div>
 <div class="panel">${head('近 7 天练习量')}<div class="bars">${trend.map(([day,n])=>`<div><span>${n}</span><i style="height:${n/max*115+2}px"></i><small>${day}</small></div>`).join('')}</div><p class="note">累计 ${fmt(attempts.length)} 次作答 · 含自评</p></div></div>
 ${head('分项表现','<small>按当前词书统计 · 含自评</small>')}
 <div class="panel skills">${Object.entries(modes).map(([k,[i,name]],j)=>{
   const rows=attempts.filter(a=>a.kind===k),n=rows.filter(a=>a.ok).length,r=rows.length?n/rows.length:0;
   return `<button ${act('mode',k)}><small>${name}</small><b>${rows.length?pct(r):'—'}</b><div class="bar"><i style="width:${r*100}%"></i></div><small>${n} / ${rows.length} 次正确</small></button>`
 }).join('')}</div>
 ${head('复习队列',`<div class="row">${button('mistakes',`错词巩固 (${weak.length})`,'rotate-ccw')}${button('review',`复习到期词 (${due.length})`,'history','','primary')}</div>`)}
 <section class="panel">${studied.length?studied.sort((a,b)=>model.stats.get(a.w).due-model.stats.get(b.w).due).slice(0,50).map(v=>{let s=model.stats.get(v.w);return `<button class="review" ${act('word',v.w)}><b>${esc(v.w)}</b><span>${s.correct} / ${s.count} 次正确</span><span>预计记得 ${pct(probability(s))}</span><span>${interval(s.due-Date.now())}</span>${icon('chevron-right',17)}</button>`}).join(''):blank('还没有学习记录')}</section>`
}
function explain(){pop(`<h2>复习时间是怎么计算的？</h2><p>应用按每个单词上次作答以来的时间估计记忆保持率。间隔越长，概率越低。预计降到 85% 时安排下一次复习。</p><p>首次答对从 3 天的记忆半衰期开始，答错后显示答案，假设即时回忆率为 55%，通常在约 10 分钟后重新安排。间隔复习成功会延长半衰期，遗忘则缩短。间隔不足 5 分钟的练习不用于拟合。</p><p>累计的成功和失败记录会用于估计个人与单词两级的半衰期系数，使用带正则项的似然拟合。当前有 ${model.samples} 条有效间隔记录，全局系数 ${model.scale.toFixed(2)}。数据较少时，预测仅供参考。</p><p>正确率统计所有已提交的练习和自评。词书之间相同拼写的词共享记忆记录。</p>`)}
const articles=()=>[...cache,...originals];
function art(v){
 let n=v.cover??(v.source==='NASA'?1:v.source==='我的文章'?2:0);
 return `<div class="cover art${n}"><svg viewBox="0 0 140 108" preserveAspectRatio="xMidYMid slice">
 ${n===0?`<path fill="#93d7cd" d="M0 0h140v108H0z"/><circle fill="#fff2c0" cx="96" cy="26" r="16"/><path fill="#5baaa3" d="M0 42L30 24v22h12V11h18v40h17V35h13v28h18V42h23V22h15v90H0Z"/>
 <path fill="#cfe3ba" d="M0 69Q80 42 140 73V108H0Z"/><path d="M0 68Q47 65 140 109H0Z" fill="#25937e"/><path d="M140 65Q80 67 56 108H140Z" fill="#117370"/>
 ${[13,35,61,110,130].map((x,i)=>`<g transform="translate(${x},${[46,30,54,49,38][i]})"><ellipse cy="0" rx="14" ry="24" fill="${['#22786a','#138570','#299076','#4c9e63','#1b7265'][i]}"/><path d="M-1-12l2 53m0-35 7-7M0 14l-9-10" stroke="#145b57" stroke-width="2"/></g>`).join('')}`:n===1?`<path fill="#20386e" d="M0 0h140v108H0z"/>
 ${Array.from({length:24},(_,i)=>`<circle cx="${i*37%132+5}" cy="${i*i*13%83+5}" r="${i%4?.8:1.6}" fill="white"/>`).join('')}
 <circle fill="#ffc597" cx="95" cy="33" r="18"/><path fill="#44599a" d="M0 58L35 39 91 87 140 42V108H0Z"/><path fill="#112752" d="M0 108V83L44 58 115 94 140 73V108Z"/><path stroke="white" stroke-width="3" d="M45 53V72M36 70L45 53 55 73"/><path fill="#ecf5ff" d="M25 36Q25 64 60 49Z"/><path d="M29 39L45 30 56 48" stroke="#ecf5ff" fill="none"/>`:
 `<path fill="#93d9f4" d="M0 0h140v108H0z"/><circle cx="42" cy="28" r="19" fill="#fff6cf"/><path d="M0 50h140v58H0Z" fill="#3597bd"/><path fill="#395573" d="M140 18L70 38 68 69 82 78 64 91 140 108Z"/><path fill="#718e7e" d="M58 37L140 14V35L65 46Z"/><path fill="#efdbac" d="M0 108Q62 92 35 72T68 59L72 71 100 108Z"/><path stroke="white" d="M5 57h43M23 65h12M10 76h9"/>`}
 </svg></div>`
}
const sizeText=a=>{
 const count=a.book?.chapters[a.chapter]?.words??tokens(a.paras.join(' ')).length;
 return `${fmt(count)} 词 · ${Math.max(1,Math.ceil(count/150))} 分钟`
};
function articleTile(a){
 return `<button class="panel article" ${act('article',a.id)}>${art(a)}<div><small>${esc(a.source)}${a.topic?'　·　'+esc(a.topic):''}</small><h3>${esc(a.title)}</h3><p>${sizeText(a)}</p></div></button>`
}
function read(){
 let list=articles().filter(a=>source==='all'||a.source===source);
 return title('文章精读','点词查义，逐句翻译，拆解长难句。',button('grammar-new','语法分析','scan-text')+button('paste','粘贴文章','clipboard-paste')+`<button ${act('fetch')} class="primary" ${busy?'disabled':''}>${icon('refresh-cw',17)}${busy?'正在获取…':'更新文章'}</button>`)+
 `<div class="tabs">${['all','MIT News','NASA','词屿原创','我的文章'].map(k=>button('source',k==='all'?'全部文章':k,'',k,source===k?'sel':'')).join('')}</div><div class="grid2">${list.map(articleTile).join('')}</div>${!list.length?blank(source==='我的文章'?'点击「粘贴文章」导入自己的英文材料。':'点击「更新文章」获取该平台的文章。'):''}<p class="note">原文版权归作者及来源平台所有。更新需联网，下载的文章可在本机离线精读。</p>`
}
async function sync(){
 if(busy)return;busy=true;render();
 try{
  const result=await Promise.allSettled(['MIT News','NASA'].map(s=>call('news',s)));
  const items=result.flatMap(r=>r.value||[]);
  if(!items.length)return toast('暂时无法连接订阅源，已保留原有文章。请检查网络。');
  const seen=new Set(items.map(a=>a.id));
  let data=[...cache.filter(a=>!a.link),...items.sort((a,b)=>b.date.localeCompare(a.date)),...cache.filter(a=>a.link&&!seen.has(a.id)).slice(0,32)];
  await save('articles',data);cache=data;
  toast(`已获取 ${items.length} 篇文章${result.some(r=>r.status==='rejected')?'，部分来源暂不可用':''}`)
 }finally{busy=false;if(page==='read')render()}
}
async function locate(item){
 let loc=item.loc;
 if(!loc){
   const m=/^(.*) · 第 (\d+) 段$/.exec(item.source);
   if(!m)return null;
   const para=Number(m[2])-1;
   const matches=articles().filter(a=>a.title===m[1]);
   const book=classics.legacyLocation(m[1],para);
   if(matches.length>1||matches.length&&book)return null;
   loc=matches.length?anchor(matches[0],para):book
 }
 if(!loc)return null;
 if(loc.book)return classics.locate(loc,item.e);
 const a=articles().find(x=>x.id===loc.article);
 return a?{loc,paras:a.paras,open:()=>openArticle(a,{para:loc.para,text:item.e})}:null
}
function openArticle(a,quote){
 current?.tr.cancel();
 const analysis=annotate(a.paras,index,cfg.book,model.stats,!!a.verses);
 const view={a,...analysis,marked:true,fromNotes:!!quote&&page==='notebook'};
 view.tr=new BilingualReader(a,analysis.sentences,{button,icon,esc,call,get,save,chapterTools:classics.tools,active:()=>page==='article'&&current===view});
 current=view;page='article';render();
 if(quote){
   const line=view.sentences[quote.para]?.find(s=>s.text===quote.text);
   const source=line&&main.querySelector(`article .tr-line[data-line="${line.line}"]`);
   const node=source||main.querySelectorAll('.reader article>p')[quote.para];
   if(!node)return;
   node.classList.add('nb-located');
   const top=node.getBoundingClientRect().top;
   if(top<$('#tr-tools').offsetHeight||node.getBoundingClientRect().bottom>main.clientHeight-25){
     main.scrollTop+=top-$('#tr-tools').offsetHeight-24
   }
 }
}
function article(){
 const {a,sentences,picks,key,top,marked,tr}=current;
 let selected=[...new Set(sentences.flat().flatMap(s=>s.phrases))];
 const text=(value,highlight=marked)=>readingText(value,{esc,index,marked:highlight,key,book:a.book});
 let format=s=>{
   const t=text(s.text);
   return tr.line(s.line,`<span class="${marked&&top.includes(s)?'focus':''}">${t.trim()}</span>`)
 };
 const back=current.fromNotes?button('nav','返回生词本','arrow-left','notebook','link'):a.book?button('nav','返回书架','arrow-left','classics','link'):button('nav','返回文章','arrow-left','read','link');
 return `<div class="between reader-top">${back}<div class="row">${a.link?button('open','原文','external-link',a.link):''}${button('quiet',current.quiet?'返回精读':'沉浸阅读','book-open')}${current.quiet?'':button('mark',marked?'隐藏标记':'显示标记','highlighter')}</div></div>
 <div class="reader ${a.book?'novel':''} ${current.quiet?'quiet':''}"><article class="panel ${tr.chinese?'only-zh':''}"><div id="tr-tools">${tr.controls()}</div>
 <div class="byline">${esc(a.source)}　 ·　${sizeText(a)}　${esc(a.date)}</div>
 <h1>${tr.line(0,text(a.title,false))}</h1>${a.author?`<small>${esc(a.author)}</small>`:''}
 ${sentences.map((row,p)=>{
   const number=a.book?`<button class="para-number ${a.verses?'verse-number':''}" ${act('lit-para',p)} title="记住第 ${p+1} 段" aria-label="记住第 ${p+1} 段">${a.verses?esc(a.verses[p][0]):p+1}</button>`:'';
   return `<p${a.book?` data-para="${p}"`:''}>${number}${row.map(format).join(' ')}</p>`
 }).join('')}${a.book?classics.footer(a):''}</article>
 <div class="rail"><section class="panel">${head('重点词汇',`<small>${picks.length} 词</small>`)}
 <p class="note">点任意英文单词查义。蓝色为重点词，绿色下划线为短语，浅黄色为重点句。</p>
 ${picks.length?button('readquiz','练习这些词','graduation-cap','','primary wide'):''}
 ${picks.map(v=>`<button class="pick" ${act('word',v.w)}><b>${esc(v.w)}</b><small>${esc(v.z)}</small></button>`).join('')}</section></div>
 <section class="panel quotes">${head('重点句跟读')}${selected.map(p=>`<span class="tag">${esc(p)}</span>`).join(' ')}
 ${top.map(s=>`<div class="row"><div data-line="${s.line}">${text(s.text,false)}</div>${play(s.text)}</div>`).join('')}</section></div>`
}
function choose(plan=false){
 return `<h2>学习计划</h2><p>同一个词在不同词书之间共享学习进度。</p><h3>当前词书</h3><div class="row wrap">
 ${[1,2,4].map(b=>button('book',`<b>${books[b][0]}</b>${books[b][1]}<small>${fmt(words.filter(v=>v.m&b).length)} 词</small>`,'',b,'choice bookchoice '+(cfg.book===b?'on':''))).join('')}</div>
 <h3>每日目标</h3><div class="row wrap">${[5,10,20,30,50,100].map(n=>button('goal',n+' 词','',n,'choice '+(cfg.goal===n?'on':''))).join('')}</div><p>按当日练习过的不同词条计数，优先安排到期词。</p>
 ${plan?`<div class="end">${button('close','完成','check','','primary')}</div>`:''}`
}
function settingsPage(){
 return title('学习设置')+`<div class="panel setup">${choose()}<h3>英文朗读语速</h3><div class="row wrap">${[[-4,'慢速'],[-2,'稍慢'],[0,'标准'],[2,'较快']].map(([k,t])=>button('speed',t,'',k,'choice '+(k===cfg.speed?'on':''))).join('')}${button('play','试听','volume-2','Small steps lead to lasting progress.')}</div></div>
 <div class="panel setup"><h2>数据与隐私</h2><p>练习记录、生词本、文章、名著阅读位置和译文缓存在本机。英译中使用离线模型，不上传文章。麦克风只在点击录音后使用，录音在内存中回放和识别，不上传。更新文章时会访问 MIT News 和 NASA。</p><p>备份包含练习、生词本及收藏的原句、当前设置、名著阅读位置及粘贴的文章。导入时合并记录，保留较新的生词和阅读位置，并沿用本机计划。</p><div class="row">${button('export','导出备份','download')}${button('import','合并备份','upload')}</div></div>
 <div class="panel setup"><h2>词屿　LexiHarbor 1.8.0 · 公开版</h2><p>本机共有 ${fmt(words.length)} 个去重词条，其中 ${fmt(words.filter(v=>v.e&&v.c).length)} 条带双语例句。备考词表供学习参考。单词朗读使用 Windows 英语语音。</p><p>在资源中心获取词典、名著、离线翻译、语法分析和跟读模型。数据来自各自的来源方，请查看相应的使用条件。个人词表、书籍和下载的资源均不含在学习备份中，换机时请先安装和导入相应资料，再合并备份。</p>${button('nav','打开资源中心','download','resources')}</div>`
}

function render(top=true){
 classics.detach();
 style.apply(page==='article');
 if(page!=='article'&&current?.tr.running)current.tr.cancel();
 layout();
 app.innerHTML=({home,resources:resources.page,library,notebook:notebook.page,practice,memory,read,classics:classics.shelf,settings:settingsPage,quiz:testPage,article})[page]();
 if(page==='library')fillLibrary();
 if(page==='notebook')notebook.fill();
 if(page==='article'&&current.marked&&!current.quiet)notebook.markSaved();
 if(top)main.scrollTop=0;
 if(page==='article'&&current.a.book)classics.attach(current.a,top);
 $('#answer:not([readonly])')?.focus({preventScroll:true})
}
function navigate(to){
 if(page==='quiz')leave();
 else call('stop').catch(()=>{});
 page=to;render()
}
async function pref(key,val){
 await notebook.flush();cfg[key]=Number(val);await save('prefs',settings());
 if(key==='book'){query='';filter='all';offset=0;scope='all'}
 if(page==='article'&&key==='book')openArticle(current.a);else render(false);
 if(modal.open)pop(choose(true))
}
function goPractice(k,s='all'){
 if(!pool(s).length)return toast('当前没有需要复习的词');
 scope=s;mode=k;navigate('practice')
}
async function click(op,id,target){
 if(op.startsWith('paper-')&&page==='article')return style.handle(op,id);
 if(op==='pack-books'){navigate('resources');return resources.handle('pack-tab','texts')}
 if(op.startsWith('pack-'))return resources.handle(op,id);
 let q=quiz;
 if(op==='play'||op==='slow'){
  let speed=cfg.speed;if(op==='slow')cfg.speed=-5;
  const p=call('speak',id);cfg.speed=speed;await p;return
 }
 if(op==='star')return notebook.toggle(map.get(id));
 if(op.startsWith('nb-'))return notebook.handle(op,id,target);
 if(op==='lookup'&&page==='article')return lookup.open(target,current,index);
 if(op==='word'){showWord(map.get(id));return}
 if(op==='analyze-example'){
   const v=map.get(id);return grammar.open([{text:v.e,zh:v.c}])
 }
 if(op==='syntax'&&page==='article'){
   const tr=current.tr;
   if(current.a.verses){
     const u=tr.units[Number(id)],parts=splitForReading(u.text);
     if(parts.length>1)return grammar.open(parts.map(text=>({text,load:async()=>'本节对照 · '+(u.zh||await tr.load(u))})))
   }
   return grammar.open(tr.units.slice(1).map(u=>({text:u.text,zh:u.zh,expanded:u.show,load:()=>u.zh||tr.load(u)})),Number(id)-1)
 }
 if(op.startsWith('grammar-'))return grammar.handle(op,id);
 if(op==='close'){modal.close();return}
 if(op==='choose'){
    if(q)return toast('请先结束本轮练习再调整计划');
    pop(choose(true));return
 }
 if(['book','goal','speed'].includes(op)){await pref(op,id);return}
 if(op==='drill'){modal.close();if(q)leave();start('meaning',[map.get(id)],1);return}
 if(op==='nav'){navigate(id);return}
 if(op==='filter'){filter=id;offset=0;render();return}
 if(op==='jump'){offset=Number(id);fillLibrary();main.scrollTop=0;return}
 if(op==='filtered'){start('card',matchWords(),Math.min(20,cfg.goal));return}
 if(op==='mode'){goPractice(id);return}
 if(op==='scope'){scope=id;render(false);return}
 if(op==='count'){count=Number(id);render(false);return}
 if(op==='start'){start(id);return}
 if(op==='gap-demo')return tryGaps();
 if(op==='gap-hint'&&q?.kind==='cloze'&&!q.answered){
   q.input=$('#answer').value;q.hint=true;render(false);return
 }
 if(op==='leave'){navigate(q.back);return}
 if(op==='review'){start('card',pool('due'),20);return}
 if(op==='mistakes'){goPractice('meaning','weak');return}
 if(op==='explain'){explain();return}
 if(op==='answer'&&q&&!q.answered&&!q.busy){q.chosen=Number(id);return grade(q.chosen===q.correct)}
 if(op==='flip'){q.flipped=true;render();return}
 if(op==='grade'){return grade(id==='1')}
 if(op==='skip'){q.input=$('#answer')?.value||'';return grade(false)}
 if(op==='submit')return submit();
 if(op==='record')return record();
 if(op==='replay')return call('replay');
 if(op==='next'&&q.answered){q.pos++;question();return}
 if(op==='again'){
  start(q.kind,q.results.filter(e=>!e.ok).map(e=>e.v),q.batch.length,q.back);return
 }
 if(op==='source'){source=id;render();return}
 if(op==='fetch')return sync();
 if(op==='article'){openArticle(articles().find(a=>a.id===id));return}
 if(op.startsWith('lit-'))return classics.handle(op,id);
 if(op==='quiet'&&page==='article'){current.quiet=!current.quiet;keepArticle(main,()=>render(!!current.a.book));return}
 if(op==='read-aloud'&&page==='article')return call('speak',current.tr.units[Number(id)].text);
 if(op.startsWith('tr-')&&page==='article')return classics.translate(()=>current.tr.handle(op,id));
 if(op==='mark'){current.marked=!current.marked;keepArticle(main,()=>render(!!current.a.book));return}
 if(op==='open')return call('open',id);
 if(op==='readquiz')return start('meaning',current.picks,20);
 if(op==='paste')return pop(`<h2>粘贴英文文章</h2><p>导入有权使用的英文内容，自动提取重点词句。</p><input id="headline" maxlength="160" placeholder="文章标题"><textarea id="content" maxlength="35000" placeholder="粘贴英文正文，可换行分段"></textarea><div class="end">${button('add','保存并精读','check','','primary')}</div>`);
 if(op==='add'){
  let title=$('#headline').value.trim(),body=$('#content').value.trim();
  if(!title||tokens(body).length<8)return toast('请填写标题和至少 8 个英文单词的正文');
  const a={id:'own-'+Date.now(),source:'我的文章',title,paras:body.split(/\n+/).map(x=>x.trim()).filter(Boolean)};
  await save('articles',[a,...cache]);cache.unshift(a);source='all';modal.close();openArticle(a);return
 }
 if(op==='export')return backup();
 if(op==='import')return restore();
}
function report(e){console.error(e);toast((e.message||'操作失败，请重试').slice(0,120))}
document.addEventListener('click',e=>{
 let b=e.target.closest('[data-do]');if(!b||b.disabled)return;
 click(b.dataset.do,b.dataset.id,b).catch(report)
});
document.addEventListener('input',e=>{if(e.target.id==='query'){query=e.target.value;offset=0;fillLibrary()}});
document.addEventListener('change',e=>{if(e.target.id==='book')pref('book',e.target.value).catch(report)});
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.repeat||modal.open||page!=='quiz'||!quiz?.v||quiz.busy)return;
 if(e.key==='Enter'&&e.target.tagName!=='BUTTON'){
  if(quiz.answered){e.preventDefault();click('next','').catch(report)}
  else if(e.target.id==='answer'&&e.target.tagName!=='TEXTAREA'){e.preventDefault();submit().catch(report)}
  else if(quiz.kind==='card'&&!quiz.flipped){e.preventDefault();click('flip','')}
 }
 if(quiz.kind==='meaning'&&/^[a-d1-4]$/i.test(e.key)&&!e.ctrlKey&&!e.altKey)click('answer',String('abcd'.includes(e.key.toLowerCase())?'abcd'.indexOf(e.key.toLowerCase()):Number(e.key)-1)).catch(report)
});
try{
 await initDb();
 await style.init();
 let prefs,data,positions,personal;
 [data,events,prefs,cache,positions,personal]=await Promise.all([resources.init(),get(),get('prefs'),get('articles'),get('classic-progress'),call('local-books').catch(()=>[])]);
 words=data.words;classics.init(data.catalog,positions,personal);
 cache=cache||[];events.sort((a,b)=>a.t-b.t);
 map=new Map(words.map(v=>[v.w,v]));index=new Map(words.map(v=>[v.w.toLowerCase(),v]));
 cfg={...cfg,...prefs?.cfg};notebook.set(notebook.merge(prefs));model=infer(events);render();window.ready=true;
 let last=shift(0);
 setInterval(()=>{let day=shift(0);if(page==='home'&&!modal.open){render(day!==last);last=day}},60000)
}catch(e){app.innerHTML=`<div class="blank">无法读取本机词库或学习记录。请确认程序目录完整并重新打开。<p>${esc(e.message)}</p></div>`}

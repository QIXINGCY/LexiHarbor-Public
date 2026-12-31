import {packJson,packRoot} from './resources.js';
import {personalBooks,matches,loan,borrow,loans} from './editions.js';
// Keep a paragraph anchor per book. Font size, window width and bilingual
// layout all affect pixel offsets, so only the paragraph index is persisted.
export function mergeProgress(books,local,incoming,now=Date.now()){
 const merged={...local};
 for(const {id,chapters} of books){
   const item=incoming?.[id];
   if(!item)continue;
   const {chapter,para,time}=item;
   if(!Number.isInteger(chapter)||!chapters[chapter]||!Number.isInteger(para)||para<0||para>=chapters[chapter].paragraphs)continue;
   if(!Number.isSafeInteger(time)||time<=0||time>now+60000||time<=(local[id]?.time||0))continue;
   merged[id]={chapter,para,time}
 }
 return merged
}
export function classicShelf({main,modal,esc,fmt,icon,button,act,title,pop,toast,call,save,render,openArticle}){
 let books=[],bundled=[],progress={},level='全部',tracking,serial=0,loaded,query='',importing=false;
 function combine(local){
   const personal=personalBooks(local);
   const bible=bundled.filter(b=>b.volumes),novels=bundled.filter(b=>!b.volumes);
   books=[...personal.filter(b=>!b.sample),...bible,...novels,...personal.filter(b=>b.sample)]
 }
 const byId=id=>books.find(b=>b.id===id);
 const unit=b=>b.id==='holmes'?'篇':'章';
 const label=(b,i)=>b.volumes?b.chapters[i].zh:/^Epilogue\b/i.test(b.chapters[i].title)?'尾声':`第 ${i+1} ${unit(b)}`;
 const pin=b=>progress[b.id];
 const go=(b,i)=>b.id+':'+i;
 const spot=(b,s=pin(b))=>`${label(b,s.chapter)} · 第 ${s.para+1} 段`;
 function continueLink(){
   const last=books.filter(pin).sort((a,b)=>pin(b).time-pin(a).time)[0];
   if(!last)return '';
   return button('lit-read',`续读《${esc(last.zh.slice(0,32))}》${last.sample?'（试读）':''} · ${spot(last)}`,'book-marked',go(last,'resume'),'link last-read')
 }
 const cover=b=>b.volumes?`<span class="binding scripture" aria-hidden="true"><b>✝</b><span>THE HOLY<br>BIBLE</span></span>`:
 b.local?`<span class="binding personal tone${b.hp}" aria-hidden="true"><b>${b.hp?['','I','II','III','IV','V','VI','VII'][b.hp]:icon('book-open',30)}</b><span>${b.hp?'HARRY<br>POTTER':'EPUB'}</span></span>`:
 `<span class="binding ${b.id==='gatsby'?'deco':''}" aria-hidden="true">
   ${b.id!=='gatsby'?`<img src="${packRoot}${b.id}/${b.id}.jpg" alt="">`:''}
   <span lang="en">${esc(b.title)}</span></span>`;
 function tile(b){
   const saved=pin(b);
   return `<article class="panel volume">
    <button class="book-info" ${saved?act('lit-read',go(b,'resume')):act('lit-toc',b.id)}>
     ${cover(b)}
     <span class="book-meta"><span class="book-level l${b.level}">${b.hp?'哈利·波特 · ':''}${b.level}</span><b title="${esc(b.zh)}">${esc(b.hp?b.zh.replace('哈利·波特与',''):b.zh)}</b>
     <span class="book-author">${esc(b.author)}</span>
     <small>${b.volumes?'66 卷':b.genre}　·　${fmt(b.chapters.length)} ${unit(b)}</small></span>
    </button>
    <div class="between">${button('lit-toc','目录','list-checks',b.id,'link')}
    ${button('lit-read',(saved?'续读 · '+spot(b):b.sample?'开始试读':'开始阅读')+icon('chevron-right',15),'',go(b,'resume'),'link read-now')}</div></article>`
 }
 function results(){
   const items=books.filter(b=>(level!=='在读'||pin(b))&&matches(b,level==='在读'?'全部':level,query)&&
     !(b.sample&&b.hp&&['全部','哈利·波特','已导入'].includes(level)&&books.some(x=>x.original&&x.hp===b.hp)));
   const missing=level==='已导入'?'点击「导入书籍」，选择本机未加密的英文 EPUB。':level==='在读'?'读过的书会出现在这里。':!books.length?'到「资源中心」下载英文名著，或导入自己的 EPUB。':'未找到符合条件的书籍。';
   return `<div class="shelf">${items.map(tile).join('')}</div>
     ${!items.length&&level!=='哈利·波特'?`<div class="panel blank">${query?'试试其他关键词或选择「全部」。':missing}</div>`:''}
     ${level==='哈利·波特'&&!books.some(x=>x.original)?loans(button):''}
     <p class="note">共 ${items.length} 本 · 名著正文来自 Standard Ebooks，圣经来自 eBible.org。个人导入的电子书仅保存在本机。</p>`
 }
 main.addEventListener('input',e=>{
   if(e.target.id==='lit-search'){query=e.target.value;main.querySelector('#lit-results').innerHTML=results()}
 });
 function shelf(){
   return title('名著阅读',`已下载 ${bundled.length} 本 · 已导入 ${books.length-bundled.length} 本 · 自动保存阅读位置`,
     `<label class="search shelf-search">${icon('search',17)}<input id="lit-search" type="search" aria-label="搜索图书" placeholder="书名、作者或圣经卷名" value="${esc(query)}"></label>`+
     button('pack-books','下载名著','download')+button('lit-import','导入书籍','file-plus-2','','primary'))+
     `<div class="shelf-filter"><div class="tabs">${['全部','入门','进阶','挑战','哈利·波特','圣经','已导入',...(books.some(b=>b.sample)?['试读']:[]),'在读'].map(k=>button('lit-level',k,'',k,level===k?'sel':'')).join('')}</div>
     ${continueLink()}</div>
     <div id="lit-results">${results()}</div>`
 }
 function scriptureToc(b,saved){
   const lower=main.querySelector('#lit-search')?query.trim().toLowerCase():'';
   const current=(lower&&b.volumes.find(v=>v.zh.includes(lower)||v.title.toLowerCase().includes(lower)))||b.volumes.find(v=>v.code===b.chapters[saved?.chapter]?.code)||b.volumes[0];
   const items=vs=>vs.map(v=>`<option value="${v.code}" ${current===v?'selected':''}>${v.zh} · ${v.title}</option>`).join('');
   return `<div class="between verse-picker"><select aria-label="选择圣经卷名" id="book-volume"><optgroup label="旧约">${items(b.volumes.slice(0,39))}</optgroup><optgroup label="新约">${items(b.volumes.slice(39))}</optgroup></select>
     <div class="row">${[['GEN','创世记'],['PSA','诗篇'],['MAT','马太福音'],['JHN','约翰福音']].map(([code,name])=>button('lit-volume',name,'',code,'link')).join('')}</div></div>
     <div class="toc-list verse-grid">${verseGrid(b,current)}</div>`
 }
 function verseGrid(b,v){
   return Array.from({length:v.length},(_,n)=>button('lit-read',n+1,'',go(b,v.start+n),'chapter-number '+(pin(b)?.chapter===v.start+n?'recent':''))).join('')
 }
 function volume(code){
   const b=byId('bible'),v=b.volumes.find(v=>v.code===code);
   modal.querySelector('#book-volume').value=code;
   const grid=modal.querySelector('.verse-grid');
   grid.innerHTML=verseGrid(b,v);grid.scrollTop=0
 }
 modal.addEventListener('change',e=>{if(e.target.id==='book-volume')volume(e.target.value)});
 function directory(b){
   const saved=pin(b);
   const list=b.volumes?'':b.chapters.map((c,i)=>{
     const group=c.part&&c.part!==b.chapters[i-1]?.part?`<div class="toc-part">${esc(c.part)}</div>`:'';
     return group+`<button class="toc-item ${i===saved?.chapter?'recent':''}" ${act('lit-read',go(b,i))}>
       <small>${String(i+1).padStart(2,'0')}</small><span><span lang="en">${esc(c.title)}</span><span class="toc-zh">${esc(c.zh||'')}</span></span>
       ${i===saved?.chapter?`<span class="at-chapter">${icon('bookmark',13)} 第 ${saved.para+1} 段</span>`:''}
       <small>${fmt(c.words)} 词</small>${icon('chevron-right',15)}</button>`
   }).join('');
   const links=b.local?(b.hp?borrow(b.hp,button):'')+button('lit-forget','移出书架','trash-2',b.id,'link'):
     button('lit-source',b.volumes?'英文来源':'Standard Ebooks · GitHub','external-link',b.id,'link')+(b.volumes?button('lit-zh','中文来源','external-link','','link'):'');
   pop(`<section class="book-intro">${cover(b)}<div><h2>${esc(b.zh)}${b.sample||b.original?`<span class="tag">${b.level}</span>`:''}</h2>
    ${b.zh!==b.title?`<div class="book-title" lang="en">${esc(b.title)}</div>`:''}<small>${b.volumes?'旧约 39 卷 · 新约 27 卷':esc([b.writer,b.author].filter(Boolean).join(' · '))}</small>
    <p>${esc(b.guide)}</p></div></section>
    <div class="between book-cta"><div class="row">${links}</div>
     ${button('lit-read',saved?'续读 · '+spot(b):'从头阅读','book-open',go(b,'resume'),'primary')}</div>
    <div class="between toc-title"><h3>目录</h3><small>${fmt(b.chapters.length)} ${unit(b)} · ${fmt(b.words)} 词</small></div>
    ${b.volumes?scriptureToc(b,saved):`<div class="toc-list">${list}</div>`}`,'book-dialog');
   modal.querySelector('.recent')?.scrollIntoView({block:'nearest'})
 }
 let pending=Promise.resolve();
 function remember(book,chapter,para,force=false){
   const prev=pin(book);
   if(!force&&prev?.chapter===chapter&&prev.para===para)return;
   progress[book.id]={chapter,para,time:Date.now()};
   pending=save('classic-progress',progress).catch(()=>toast('无法保存阅读位置，请检查本机存储空间。'))
 }
 function mark(para,flash=false){
   const t=tracking;
   if(!t?.rows[para])return;
   const row=t.rows[para];
   if(t.active!==row){
     t.active?.classList.remove('at-position','resumed');
     row.classList.add('at-position');
     t.active=row
   }
   if(flash){
     clearTimeout(t.fade);
     row.classList.add('resumed');
     t.fade=setTimeout(()=>row.classList.remove('resumed'),2300)
   }
   const indicator=t.toolbar.querySelector('.para-current');
   if(indicator)indicator.lastChild.textContent=`第 ${para+1} 段`;
   t.offset=row.getBoundingClientRect().top-t.toolbar.offsetHeight;
   remember(t.book,t.chapter,para)
 }
 function alignRow(t,row,offset){
   const target=main.scrollTop+row.getBoundingClientRect().top-t.toolbar.offsetHeight-offset;
   // Leave room to align the last paragraph even in a very short chapter.
   const need=Math.ceil(target+main.clientHeight-main.scrollHeight);
   if(need>0)main.querySelector('#app').style.paddingBottom=(parseFloat(getComputedStyle(main.querySelector('#app')).paddingBottom)+need+1)+'px';
   main.scrollTop=target;
   t.scroll=main.scrollTop;
 }
 function alignParagraph(para,flash=true){
   const t=tracking;
   if(!t?.rows[para])return;
   alignRow(t,t.rows[para],12);
   mark(para,flash)
 }
 function translate(action){
   const t=tracking;
   const result=action();
   // Hiding the bilingual text can clamp scrollTop before a resize event.
   if(t?.active&&t.scroll>0)alignRow(t,t.active,t.offset);
   return result
 }
 function track(){
   if(!tracking||tracking.scroll===main.scrollTop)return;
   tracking.scroll=main.scrollTop;
   const {rows,toolbar}=tracking;
   const top=Math.max(toolbar.offsetHeight,toolbar.getBoundingClientRect().bottom)+14;
   let lo=0,hi=rows.length-1;
   while(lo<hi){
     let mid=(lo+hi)>>1;
     if(rows[mid].getBoundingClientRect().bottom<top)lo=mid+1;
     else hi=mid
   }
   mark(lo)
 }
 main.addEventListener('scroll',track,{passive:true});
 main.addEventListener('click',e=>{
   if(!tracking)return;
   const row=e.target.closest('p[data-para]');
   if(row&&e.target.closest('[data-do="tr-one"],[data-do="syntax"],[data-do="read-aloud"],[data-do="word"],[data-do="lookup"]')){
     tracking.scroll=main.scrollTop;
     mark(Number(row.dataset.para))
   }
 });
 // A fast close can happen before the next WebView scroll event. The host
 // waits for the IndexedDB transaction before disposing the WebView.
 window.flushReading=async()=>{track();await pending};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)track()});
 function attach(a,restore){
   const rows=main.querySelectorAll('.reader article > p[data-para]');
   tracking={book:a.book,chapter:a.chapter,rows,toolbar:main.querySelector('#tr-tools'),scroll:main.scrollTop};
   const saved=pin(a.book);
   const para=saved?.chapter===a.chapter?saved.para:0;
   if(restore&&para>0)alignParagraph(para);
   else mark(para);
   // Keep the same paragraph visible while the text reflows above it.
   const t=tracking;
   t.resize=new ResizeObserver(()=>{
     if(t!==tracking||!t.active||t.scroll===0||t.scroll!==main.scrollTop)return;
     const min=16-t.active.offsetHeight;
     const offset=Math.max(min,Math.min(t.offset,main.clientHeight-t.toolbar.offsetHeight-36));
     alignRow(t,t.active,offset);
     t.offset=offset
   });
   t.resize.observe(t.toolbar.parentElement);t.resize.observe(t.toolbar);t.resize.observe(main)
 }
 function detach(){
   serial++;
   if(tracking){
     track();tracking.resize.disconnect();clearTimeout(tracking.fade);tracking=null;
     main.querySelector('#app').style.removeProperty('padding-bottom')
   }
 }
 function positionDialog(){
   const {book,chapter,rows}=tracking;
   const n=pin(book).para+1;
   pop(`<h2>跳转到段落</h2><p>${esc(book.zh)} · ${label(book,chapter)}　共 ${rows.length} 段</p>
    <form id="para-form"><input id="para-index" type="number" min="1" max="${rows.length}" step="1" required aria-label="段号" value="${n}">
    <p>当前记录在第 ${n} 段。滚动时会自动更新，也可点击正文左侧段号指定位置。</p>
    <div class="between"><button class="link" type="button" data-do="lit-first">回到章首</button><button class="primary" type="submit">跳转并记住</button></div></form>`,'para-dialog');
   modal.querySelector('input').select()
 }
 modal.addEventListener('submit',e=>{
   if(e.target.id!=='para-form'||!tracking)return;
   e.preventDefault();
   const i=modal.querySelector('#para-index').valueAsNumber-1;
   modal.close();alignParagraph(i)
 });
 async function read(book,where){
   const key=++serial;
   const saved=pin(book);
   const i=where==='resume'?saved?.chapter??0:Number(where);
   const c=book.chapters[i];
   if(!c)return;
   const para=where==='resume'||modal.open&&saved?.chapter===i?saved?.para??0:0;
   const a=await chapterData(book,i);
   if(key!==serial||modal.open&&!modal.classList.contains('book-dialog'))return;
   if(modal.open)modal.close();
   begin(a,para)
 }
 function begin(a,para,quote){
   detach();
   call('stop').catch(()=>{});
   remember(a.book,a.chapter,para,true);
   openArticle(a,quote)
 }
 const heading=(book,i)=>(book.sample?'试读 · ':'')+book.zh+' · '+label(book,i);
 async function chapterData(book,i){
   const c=book.chapters[i];
   const file=book.volumes?'web-'+c.code:book.id;
   if(loaded?.id!==file){
     const data=book.local?await call('local-content',book.id):await packJson(book.id+'/'+file+'.json');
     loaded={id:file,data}
   }
   const verses=book.volumes?loaded.data[c.num-1]:null;
   const paras=verses?verses.map(row=>row[1]):loaded.data[i];
   if(!Array.isArray(paras)||paras.length!==c.paragraphs)throw Error('章节不完整，请检查名著文件。');
   return {book,chapter:i,paras,verses,id:'classic-'+go(book,i),title:c.title,
           source:heading(book,i),author:verses?'World English Bible Updated · 新标点和合本':book.author}
 }
 // Legacy notes only contain the displayed title, chapter and paragraph.
 // Refuse ambiguous matches instead of opening another edition.
 function legacyLocation(source,para){
   const hits=[];
   for(const b of books)for(let i=0;i<b.chapters.length;i++){
     if(heading(b,i)===source)hits.push({book:b.id,chapter:i,para})
   }
   return hits.length===1?hits[0]:null
 }
 async function locate(loc,quote){
   const book=byId(loc.book),c=book?.chapters[loc.chapter];
   if(!c||loc.para>=c.paragraphs)return null;
   const a=await chapterData(book,loc.chapter);
   return {paras:a.paras,loc,open:()=>begin(a,loc.para,{para:loc.para,text:quote})}
 }
 function tools({book:b,chapter:i},toolbar=true){
   const menu=button('lit-toc',b.volumes?'选卷　'+label(b,i):`目录　${i+1} / ${b.chapters.length}`,'list-checks',b.id,'link toc-link');
   return toolbar?`<div class="row jump-tools">${menu}${button('lit-position',`第 ${(pin(b)?.para??0)+1} 段`,'chevron-down','','para-current')}</div>`:menu
 }
 function footer({book:b,chapter:i}){
   const jump=(j,t)=>button('lit-read',t,'',go(b,j),'btn');
   return (b.hp&&b.sample&&i+1===b.chapters.length?`<div class="inset between wrap">本册试读到这里结束。<div class="row">${borrow(b.hp,button)}</div></div>`:'')+`<div class="between book-turn">
    ${i?jump(i-1,'上一'+unit(b)):'<span></span>'}
    ${tools({book:b,chapter:i},false)}
    ${i+1<b.chapters.length?jump(i+1,'下一'+unit(b)):button('nav','返回书架','library-big','classics')}</div>`
 }
 async function handle(op,id){
   if(op==='lit-position'&&tracking)return positionDialog();
   if(op==='lit-first'&&tracking){modal.close();main.scrollTop=0;tracking.scroll=0;mark(0,true);return}
   if(op==='lit-para'&&tracking){
     tracking.scroll=main.scrollTop;
     mark(Number(id),true);
     toast('已记住 · '+spot(tracking.book));return
   }
   if(op==='lit-level'){level=id;query='';render();return}
   if(op==='lit-toc')return directory(byId(id));
   if(op==='lit-source')return call('open',byId(id).url);
   if(op==='lit-zh')return call('open','https://ebible.org/details.php?id=cmn-cu89s');
   if(op==='lit-volume')return volume(id);
   if(op==='lit-loan')return call('open',loan(...id.split('-')));
   if(op==='lit-import'&&!importing){
     importing=true;
     try{
       const result=await call('local-import');
       if(!result)return;
       combine(result.books);loaded=null;
       if(main.querySelector('#lit-results')){level='已导入';query='';render()}
       const msg=`已读取 ${result.ids.length} 本电子书，相同文件自动去重。`;
       if(result.errors.length)pop(`<h2>导入结果</h2><p>${msg}</p>${result.errors.map(s=>`<p>${esc(s)}</p>`).join('')}`);
       else toast(msg)
     }finally{importing=false}
     return
   }
   if(op==='lit-forget'&&byId(id)?.local){
     if(await call('local-forget',id)){
       const reading=!!main.querySelector('.novel');
       books=books.filter(b=>b.id!==id);loaded=null;modal.close();
       if(reading)main.querySelector('[data-do="nav"][data-id="classics"]').click();
       else render()
     }
     return
   }
   if(op==='lit-read'){
     const [key,where]=id.split(':');return read(byId(key),where)
   }
 }
 modal.addEventListener('close',()=>{if(modal.classList.contains('book-dialog'))serial++});
 return {shelf,handle,locate,legacyLocation,attach,detach,tools,footer,continueLink,translate,
    update(data){bundled=data;combine(books.filter(b=>b.local))},
    init(data,state,local){bundled=data;combine(local);progress=mergeProgress(books,{},state)},
    get progress(){return progress},
    merge:incoming=>mergeProgress(books,progress,incoming),
    setProgress:value=>{progress=value}
 }
}

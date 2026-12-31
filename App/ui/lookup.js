import {packJson,ready} from './resources.js';
import {stem,phrases} from './engine.js';
import {bookGloss,contractions} from './glossary.js';

const pattern=/\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’‘ʼ‐‑\u00ad-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*/gu;
const phrasePattern=new RegExp('(?<![a-z])('+phrases.join('|')+')(?![a-z])','gi');
export const normalizeWord=word=>word.normalize('NFC').toLowerCase().replace(/[’‘ʼ]/g,"'").replace(/[‐‑]/g,'-').replaceAll('\u00ad','');
const phrasesZh=new Map(Object.entries({
 'in the context of':'在……的背景下','in contrast to':'与……形成对比','with respect to':'关于，就……而言',
 'a growing body of':'越来越多的','as a result':'因此，结果','in other words':'换句话说','in the long run':'从长远来看',
 'by contrast':'相比之下','in light of':'鉴于，考虑到','in response to':'作为对……的回应','as well as':'也，以及',
 'rather than':'而非，而不是','in addition to':'除……以外还','in particular':'尤其，特别是','in terms of':'就……而言',
 'on the other hand':'另一方面','for instance':'例如','in the absence of':'在没有……的情况下','in part because':'部分原因是',
 'in order to':'为了','in turn':'依次，反过来','as opposed to':'与……相对','at the expense of':'以牺牲……为代价',
 'in the face of':'面对','in spite of':'尽管','a wide range of':'各种各样的','at the same time':'与此同时',
 'for example':'例如','in practice':'在实践中，实际上','to some extent':'在某种程度上'
}));
export function tokenize(text,render,esc){
 let html='',end=0;
 for(const {0:word,index} of text.matchAll(pattern)){
   html+=esc(text.slice(end,index))+render(word);
   end=index+word.length
 }
 return html+esc(text.slice(end))
}
// Segmentation and highlighting are independent. Never drop a click target for
// a word outside the study deck or inside a highlighted expression.
export function readingText(text,{esc,index,marked,key,book}){
 const render=word=>{
   const v=marked&&stem(word,index);
   return `<button class="token${v&&key.has(v)?' key':''}" data-do="lookup">${esc(word)}</button>`
 };
 let html=text.split(phrasePattern).map((part,i)=>{
   const inner=tokenize(part,render,esc);
   return i%2?`<span class="${marked?'phrase':'expression'}" data-phrase="${esc(part)}">${inner}</span>`:inner
 }).join('');
 if(book)html=html.replace(/([“‘(]?<button [^>]*>[^<]+<\/button>[,.;:!?”’)]*)/g,chunk=>
    chunk.startsWith('<')&&chunk.endsWith('>')?chunk:`<span class="lexeme">${chunk}</span>`);
 return html
}

const tables=new Map();
async function read(key){
 const prefix=key[0];
 if(!/^[a-z]$/.test(prefix))return;
 if(!tables.has(prefix)){
   if(!ready('dictionary'))return;
   const pending=packJson('dictionary/'+prefix+'.json').catch(e=>{tables.delete(prefix);throw e});
   tables.set(prefix,pending)
 }
 const table=await tables.get(prefix);
 if(Object.hasOwn(table,key))return table[key]
}
const common=new Map(Object.entries({
 am:['be','第一人称单数现在式','是，在'],is:['be','第三人称单数现在式','是，在'],are:['be','现在式','是，在'],
 was:['be','过去式','曾是，当时在'],were:['be','过去式','曾是，当时在，也可用于虚拟语气'],been:['be','过去分词','曾是，曾在，去过'],
 had:['have','过去式或过去分词','有，已经'],has:['have','第三人称单数现在式','有，已经'],
 did:['do','过去式','做了，也可在过去时的疑问句或否定句中作助动词'],does:['do','第三人称单数现在式','做，也可作助动词'],
 said:['say','过去式或过去分词','说，说道'],saw:['see','过去式','看见，看到'],went:['go','过去式','去了，走了'],
 got:['get','过去式或过去分词','得到，到达，变得'],told:['tell','过去式或过去分词','告诉，讲述'],
 knew:['know','过去式','知道，认识'],took:['take','过去式','拿，带走，花费'],thought:['think','过去式或过去分词','想，认为'],
 felt:['feel','过去式或过去分词','觉得，感到'],left:['leave','过去式或过去分词','离开，留下'],heard:['hear','过去式或过去分词','听见，听说'],
 mr:['','','先生（通常放在姓氏前）'],mrs:['','','夫人，太太（通常放在姓氏前）'],ms:['','','女士'],dr:['','','博士，医生'],
 'emerald-green':['','','翠绿色的，翡翠绿的'],'severe-looking':['','','看起来严厉的，神情严肃的']
}));
const inflections={p:'过去式',d:'过去分词',pd:'过去式或过去分词',dp:'过去式或过去分词',i:'现在分词或动名词',s:'复数',3:'第三人称单数现在式','3s':'复数或第三人称单数现在式',s3:'复数或第三人称单数现在式',r:'比较级',t:'最高级'};
export async function resolveWord(raw,index,hp=false,get=read){
 const word=normalizeWord(raw);
 const fluent=raw.replace(/^([a-z])-(?:\1-)*(?=\1)/i,'');
 if(fluent!==raw){
   const match=await resolveWord(fluent,index,hp,get);
   if(match)return {tag:'重复发音',root:fluent,form:'省去重复音节',meaning:match.meaning||match.study.z,study:match.study}
 }
 if(contractions.has(word))return {tag:'缩写',meaning:contractions.get(word)};
 const possessive=word.endsWith("'s")&&word.length>2;
 const key=possessive?word.slice(0,-2):word;
 const form=possessive?'所有格，也可能是 is 或 has 的缩写':'';
 const study=index.get(key);
 const hint=hp&&bookGloss(key,/^[A-Z]/.test(raw));
 if(hint)return {tag:'书中用法',meaning:hint,study,root:possessive?key:'',form};
 if(common.has(key)){
   const [root,kind,meaning]=common.get(key);
   return {tag:'常用词义',meaning,root,form:kind,study:study||index.get(root)}
 }
 if(study&&!possessive)return {study,direct:true};
 if(study)return {study,tag:'词形',root:study.w,form,meaning:study.z};
 // A lost dictionary shard must not disable lookup or the local translator.
 const lookup=async k=>{try{return await get(k)}catch{return null}};
 let entry=await lookup(key);
 const plain=key.normalize('NFD').replace(/\p{M}/gu,'');
 if(!entry&&plain!==key){
   const v=index.get(plain),meaning=v?.z||(await lookup(plain))?.[0];
   if(meaning)return {tag:'近似拼写',root:plain,form:'省略重音符号',meaning,study:v}
 }
 if(!entry&&key.includes('-')){
   const joined=key.replaceAll('-','');
   if(index.has(joined))return {tag:'可能的连写形式',root:joined,study:index.get(joined),meaning:index.get(joined).z};
   const other=await lookup(joined);
   if(other?.[0])return {tag:'可能的连写形式',root:joined,meaning:other[0]}
 }
 if(entry){
   const [definition,ipa,root,code]=entry;
   const base=index.get(root);
   const rootMeaning=base?.z||(root&&(await lookup(root))?.[0]);
   // Some entries such as "asked" only list a rare noun sense. Show the
   // inflected verb's base meaning first, keeping additional senses available.
   const primary=root&&inflections[code]&&!possessive&&rootMeaning;
   const meaning=primary||definition||rootMeaning;
   const extra=primary&&definition&&definition!==meaning&&!definition.startsWith(root+'的')?definition:'';
   if(meaning)return {tag:'阅读词典',ipa,meaning,study:base,root:possessive?key:root,form:form||inflections[code],extra}
 }
 if(key.length>3&&key.endsWith('in')){
   const full=key+'g',v=index.get(full),row=await lookup(full);
   const base=index.get(row?.[2]);
   const meaning=v?.z||base?.z||row?.[0];
   if(meaning)return {tag:'可能的口语省略',root:full,form:'省略词尾 g',meaning,study:v||base}
 }
 // Only fall back to the heuristic for recognizable inflection endings.
 const match=/(?:s|ed|ing|er|est|ly)$/.test(key)&&stem(key,index);
 if(match&&match.w.length>=3)return {tag:'可能的原形',root:match.w,meaning:match.z,study:match};
 return null
}

export function readingDictionary({modal,pop,esc,play,button,notebook,showWord,emphasis}){
 let request=0;
 async function open(target,view,index,raw=target.textContent){
   const id=++request;
   const {a,tr}=view;
   const phrase=target.closest('[data-phrase]')?.dataset.phrase;
   const lineIndex=Number(target.closest('[data-line]')?.dataset.line);
   const unit=tr.units[lineIndex];
   const phraseNote=phrase?`<div class="phrase-note"><b>${esc(phrase)}</b>　${esc(phrasesZh.get(phrase.toLowerCase()))}</div>`:'';
   const context=unit?`<div class="example lookup-context"><div class="between"><small>原文语境</small>
     <button type="button" class="link context-translate">查看${unit===tr.units[0]?'标题':'本句'}译文</button></div>
     <div class="en">${emphasis(unit.text,raw)}</div><p hidden lang="zh-CN" aria-live="polite"></p></div>`:'';
   const hit=await resolveWord(raw,index,!!a.book?.hp);
   if(id!==request||!target.isConnected)return;
   if(hit?.direct)showWord(hit.study,phraseNote,context,true);
   else{
     const {tag,ipa,root,form,meaning,extra,study}=hit||{};
     const parts=normalizeWord(raw).split('-').filter(Boolean);
     const split=parts.length>1?`<div class="word-parts">分开查词　${parts.map(w=>`<button class="link">${esc(w)}</button>`).join(' · ')}</div>`:'';
     const related=study?`<div class="between lookup-study"><div class="row"><b>${esc(study.w)}</b></div>
       ${button('word','查看备考词条','book-open',study.w,'link')}</div>`:'';
     const more=extra?`<details class="lookup-more"><summary>查看该词形的词典释义</summary><div>${esc(extra)}</div></details>`:'';
     pop(`<span class="tag lookup-tag">${esc(tag||'离线查词')}</span>
       <div class="bigword">${esc(raw)} ${play(raw)}<span class="nb-slot"></span></div>
       ${ipa?`<div class="phon">/${esc(ipa)}/</div>`:''}
       ${root?`<div class="form-info">${esc(root)} · ${esc(form||'原形')}</div>`:''}
       ${phraseNote}<div class="definition lookup-definition" aria-live="polite">${esc(meaning||'词典暂未收录，正在尝试本机翻译…')}</div>
       ${more}${split}${context}${related}`,'reading-lookup');
     for(const part of modal.querySelectorAll('.word-parts button')){
       part.addEventListener('click',()=>open(target,view,index,part.textContent))
     }
   }
   const para=view.sentences.findIndex(row=>row.some(sentence=>sentence.line===lineIndex));
   const source=a.book?a.source:a.title;
   const rendered=unit?.zh||unit?.reference;
   const originalZh=zh=>zh?(unit.reference?'参考译文':'本机翻译')+'　'+zh:'';
   const update=notebook.bind({
     w:raw,z:hit?.meaning||hit?.study?.z||'',p:hit?.ipa||(hit?.direct?hit.study.p:'')||'',
     tag:hit?.tag||(hit?.direct?'备考词汇':'待补充'),root:hit?.root||'',form:hit?.form||'',
     e:unit?.text||'',c:originalZh(rendered),source:source+(para>=0?' · 第 '+(para+1)+' 段':' · 标题'),
     phrase:phrase?phrase+'　'+(phrasesZh.get(phrase.toLowerCase())||''):''
   },hit?.study);
   const translate=modal.querySelector('.context-translate');
   if(translate)translate.addEventListener('click',async()=>{
     const line=modal.querySelector('.lookup-context p');
     if(!line.hidden){line.hidden=true;translate.textContent='查看译文';return}
     translate.disabled=true;line.hidden=false;
     line.textContent='正在读取译文…';
     try{
       const zh=unit.zh||await (unit.pending?unit.pending.then(()=>unit.zh):tr.load(unit));
       if(!zh)throw Error();
       line.textContent=originalZh(zh);update?.({c:line.textContent});
       translate.textContent='收起译文'
     }catch{line.textContent='暂时无法翻译，请稍后重试。';translate.textContent='收起提示'}
     finally{translate.disabled=false}
   });
   if(hit)return;
   const status=modal.querySelector('.lookup-tag'),body=modal.querySelector('.lookup-definition');
   let translated='';
   try{if(ready('translation')&&raw.length<=100)translated=await tr.load({text:raw})}catch{}
   if(/\p{Script=Han}/u.test(translated)){
     update?.({z:translated,tag:'本机机译 · 仅供参考'});
     if(!modal.open||!body.isConnected||id!==request)return;
     status.textContent='词典未收录 · 本机机译仅供参考';
     body.textContent=translated
   }else{
     if(!modal.open||!body.isConnected||id!==request)return;
     status.textContent='暂无词典释义';
     body.textContent=!ready('dictionary')?'请到「资源中心」下载阅读词典或离线翻译。':'可能是专名、自造词或特殊拼写。可以结合原文语境理解。';
     if(ready('translation')&&translate&&modal.querySelector('.lookup-context p').hidden)translate.click()
   }
 }
 return {open}
}

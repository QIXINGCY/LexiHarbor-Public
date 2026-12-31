export const packRoot='https://packs.lexiharbor.local/';
let packs=new Map();
export const ready=k=>!!packs.get(k)?.ready;
const meta={
 decks:['book-a','备考词表','六级、雅思、托福 · 含释义和音标，无例句','Qwerty Learner','https://github.com/RealKai42/qwerty-learner'],
 dictionary:['book-marked','阅读词典','扩展英文点词查义、原形和变形词识别','ECDICT','https://github.com/skywind3000/ECDICT'],
 translation:['languages','离线翻译','文章、书籍和自选句子的英译中','Argos Translate · PyPI','https://github.com/argosopentech/argos-translate'],
 grammar:['scan-text','语法分析','本机分析句法 · 模型限非商业使用，CC BY-NC-SA 4.0','ÚFAL · PyPI','https://ufal.mff.cuni.cz/udpipe/1/models'],
 speech:['mic','口语识别','离线核对跟读内容 · 美式英语小型模型','Vosk','https://alphacephei.com/vosk/models'],
 bible:['book-open','圣经中英对照','World English Bible 与和合本 · 66 卷','eBible.org','https://ebible.org/details.php?id=engwebp']
};
const text=(s,len=160)=>typeof s==='string'?s.trim().slice(0,len):'';
export function normalizeRows(rows,mask,source){
 if(!Array.isArray(rows)||rows.length>60000)throw Error('请使用不超过 6 万行的词表');
 const output=[];
 for(const item of rows){
   if(!item||typeof item!=='object')continue;
   const w=text(item.w??item.name??item.word,100);
   const z=text(item.z??item.meaning??(Array.isArray(item.trans)?item.trans.join('；'):item.trans),1500);
   if(!w||!z||!/^[a-zA-ZÀ-ž][a-zA-ZÀ-ž0-9 ’‘'./-]*$/u.test(w))continue;
   const e=text(item.e??item.example,900);
   output.push({w,z,m:mask||item.m,p:text(item.p??item.usphone??item.ukphone),e,
     c:e?text(item.c??item.translation,900):'',s:source,f:4000+output.length})
 }
 if(!output.length)throw Error('没有识别到词条，请检查英文和中文释义之间是否使用了制表符。');
 return output
}
export function parseList(data,mask){
 const rows=data.trim().startsWith('[')?JSON.parse(data):data.split(/\r?\n/).map(line=>{
   const [w,z,e,c,p]=line.split('\t');return {w,z,e,c,p}
 });
 return normalizeRows(rows,mask,'本地词表')
}
export function mergeDecks(...lists){
 const all=new Map();
 for(const list of lists)for(const v of list){
   const prev=all.get(v.w);
   all.set(v.w,prev?{...v,m:prev.m|v.m,p:v.p||prev.p,e:v.e||prev.e,c:v.e?v.c:prev.c,s:v.s===prev.s||!prev.e||v.e?v.s:v.s+' · 例句来自'+prev.s}:v)
 }
 return [...all.values()]
}
export async function packJson(path){
 const res=await fetch(packRoot+path);
 if(!res.ok)throw Error('资源未加载，请查看资源中心。');
 return res.json()
}
export function resourceCenter({title,esc,icon,button,act,call,toast,get,save,render,active,apply,modal,pop,book}){
 let downloading='',section='core',message='',titles=[],base=[],mine=[],installed=[],issue='';
 const size=b=>(b/1048576).toFixed(1)+' MB';
 function setStatus(list){packs=new Map(list.map(p=>[p.key,p]))}
 async function init(){
   const [status,words,local,names]=await Promise.all([call('resources'),fetch('starter.json').then(r=>r.json()),get('my-words'),fetch('titles.json').then(r=>r.json())]);
   setStatus(status);base=words;mine=local||[];titles=names;
   return load()
 }
 async function load(){
   if(ready('decks')&&!installed.length)installed=normalizeRows(await packJson('decks/words.json'),0,'Qwerty Learner');
   const books=await Promise.all(titles.filter(b=>ready(b.id)).map(async b=>(await packJson(b.id+'/catalog.json'))[0]));
   if(ready('bible'))books.unshift(await packJson('bible/scripture.json'));
   return {words:mergeDecks(installed,base,mine),catalog:books}
 }
 function draw(key,info){
   const p=packs.get(key),[ico,name,note,author,url]=info,inflight=downloading===key;
   const action=p.ready?`<span class="pack-ok">${icon('circle-check',16)}已安装</span>`:
     inflight?button('pack-stop','取消','x','','btn'):`<button class="btn" ${act('pack-get',key)} ${downloading?'disabled':''}>${icon('download',16)}下载</button>`;
   return `<section class="panel pack-item">
      <span class="pack-icon">${icon(ico,23)}</span><div class="pack-copy"><h3>${esc(name)}</h3>
      <p>${esc(note)}</p><div class="pack-from">${button('open',esc(author)+icon('external-link',12),'',url,'link')}<span>·</span>${size(p.bytes)}</div></div>
      ${action}</section>`
 }
 function page(){
   const core=section==='core';
   return title('资源中心','按需从来源方下载，装好后可离线使用。',button('pack-import','导入词表','file-plus-2')+button('lit-import','导入书籍','book-open'))+
   `<section class="panel pack-notice">${icon('hard-drive',22)}<div><b>本机已安装 ${[...packs.values()].filter(p=>p.ready).length} 项 · 个人词条 ${mine.length} 个</b>
     <p>首次下载会从 python.org 获取约 11 MB 的独立运行组件。请确认来源和使用条件。仅导入自己有权使用的文件，电子书需为未加密英文 EPUB。</p></div></section>
     <div class="between wrap"><div class="tabs">${button('pack-tab','词库与工具','','core',core?'sel':'')}${button('pack-tab','英文名著 · '+titles.length,'','texts',!core?'sel':'')}</div>
     ${button('open','前往 Standard Ebooks','external-link','https://standardebooks.org/ebooks','link')}</div>
     ${downloading||issue?`<div role="status" id="pack-progress" class="${issue?'error':''}">${esc(issue||message)}</div>`:''}
     <div class="pack-grid">${core?Object.entries(meta).map(([key,info])=>draw(key,info)).join(''):
       titles.map(b=>draw(b.id,['book-open',b.zh,b.writer+' · '+b.count+' 章 / 篇','Standard Ebooks','https://github.com/standardebooks/'+b.repo])).join('')}</div>
     <p class="note pack-tail">可通过来源链接查看资料和许可。下载与整理仅在本机进行。书籍在不同地区的使用条件可能不同。受版权保护的读物请自行购买或借阅，程序不提供其正文或解密功能。</p>`
 }
 window.chrome.webview.addEventListener('message',({data})=>{
   if(data.type!=='resource-progress'||data.key!==downloading)return;
   message='正在安装 · '+data.msg;
   const label=document.querySelector('#pack-progress');if(label)label.textContent=message
 });
 function confirm(key){
   const p=packs.get(key);if(!p||p.ready||downloading)return;
   const b=titles.find(b=>b.id===key),name=b?.zh||meta[key][1];
   const desc=b?'从 Standard Ebooks 的 GitHub 仓库获取已选版本。请先确认所在地允许使用该书。':meta[key][2];
   const hosts=[...new Set(p.urls.map(u=>new URL(u).hostname))];
   pop(`<h2>下载${esc(name)}</h2><p>${esc(desc)}</p>
     <div class="inset">${size(p.bytes)} · ${esc(hosts.join('、'))}</div>
     <p>首次下载还需从 python.org 获取 Python 3.12 运行组件。下载数据经校验后在本机安装。请先确认有权获取和使用这些资料。</p>
     <div class="end">${button('close','取消')}${button('pack-start','确认下载','download',key,'primary')}</div>`)
 }
 async function handle(op,key){
   if(op==='pack-tab'){section=key;render(false);return}
   if(op==='pack-get')return confirm(key);
   if(op==='pack-stop')return call('cancel-resource');
   if(op==='pack-start'&&!downloading){
     modal.close();downloading=key;message='正在连接来源…';issue='';render(false);
     try{
       setStatus(await call('install',key));await apply(await load());
       toast('已安装 · '+(meta[key]?.[1]||titles.find(t=>t.id===key)?.zh))
     }catch(e){issue=e.message;toast(issue)}
     finally{downloading='';if(active())render(false)}
     return
   }
   if(op==='pack-import'){
     pop(`<h2>导入个人词表</h2><p>选择 UTF-8 编码的 TXT、TSV 或 JSON。每行依次填写英文、中文释义、英文例句、例句翻译和音标，用制表符分隔。后面三项可省略。</p>
     <div class="inset">example　例子　This is an example.　这是一个例子。</div>
     <p>同一拼写会合并，并优先采用新释义。词表保存在当前电脑。</p>
     <div class="between"><label for="word-dest">加入词书</label><select id="word-dest">${['六级','雅思','托福'].map((s,i)=>`<option value="${1<<i}" ${book()===(1<<i)?'selected':''}>${s}</option>`).join('')}</select></div>
     <div class="end">${button('close','取消')}${button('pack-file','选择词表','file-plus-2','','primary')}</div>`);
     return
   }
   if(op==='pack-file'){
     const mask=Number(document.querySelector('#word-dest').value);
     const content=await call('word-file');if(!content)return;
     const list=parseList(content,mask),merged=mergeDecks(mine,list);
     await save('my-words',merged);mine=merged;await apply(await load());
     modal.close();if(active())render(false);toast('已处理 '+list.length+' 个词条')
   }
 }
 return {init,handle,page}
}

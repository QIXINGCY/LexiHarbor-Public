import {references} from './translations.js';
export class BilingualReader {
 constructor(article,rows,api){
   this.api=api;
   this.chapter=article.book?article:null;
   this.units=[];
   this.visible=0;this.done=0;this.running=false;this.paused=false;
   this.version=0;this.chinese=false;this.errors=0;
   const preset=Object.hasOwn(references,article.id)?references[article.id]:null;
   this.original=!!preset;
   const add=(text,reference)=>this.units.push({text:text.trim(),reference,zh:'',error:'',show:false,pending:null})-1;
   add(article.title,this.chapter?article.book.chapters[article.chapter].zh:preset?.[0]);
   rows.forEach((row,p)=>{
     let translated=article.verses?[article.verses[p][2]]:preset?.[p+1];
     row.forEach((s,i)=>s.line=add(s.text,translated?.length===row.length?translated[i]:null))
   })
 }
 get complete(){return this.visible===this.units.length&&this.done===this.units.length}
 controls(){
   const {button,icon}=this.api;
   const shown=this.visible>0;
   let status=this.original?'内置参考译文':'本机离线翻译';
   if(this.running||this.paused)status=`${this.running?'正在翻译':'已暂停'} · ${this.done} / ${this.units.length}`;
   else if(!shown)status='句末可查译文和语法';
   else if(this.errors)status='部分句子未能翻译，可单独重试';
   else if(!this.complete)status=`${this.original?'参考译文':'离线机译'} · 已展开 ${this.visible} 处`;
   const action=(op,label,ico='',css='tr-action')=>button(op,label,ico,'',css);
   let buttons='';
   if(this.running) buttons=action('tr-pause','暂停','pause');
   else if(this.complete)buttons=action('tr-mode',this.chinese?'中英对照':'仅看中文','languages','tr-action primary');
   else buttons=action('tr-all',this.paused?'继续翻译':this.errors?'重试翻译':this.chapter?.verses?'本章对照':this.chapter?'本章翻译':'全文翻译','languages','tr-action primary');
   if(shown||this.paused)buttons+=action('tr-hide','收起译文');
   let left=`<span class="tr-status" role="status">${icon(this.running?'refresh-cw':'book-open',15)}${status}</span>`;
   if(this.chapter){
     const info=this.running||this.paused?`${this.done} / ${this.units.length}`:this.errors?'部分失败':this.chinese&&this.units.some(u=>!u.reference)?'含机译':'';
     left=this.api.chapterTools(this.chapter)+`<span class="tr-status" role="status">${info}</span>`
   }
   return `${left}<div class="tr-actions"><button class="tr-action type-button" type="button" data-do="paper-open" aria-label="阅读设置" title="阅读设置">Aa</button>${buttons}</div>`
 }
 actionButton(i){
  const u=this.units[i],name=u.show?'收起译文':i===0?'翻译标题':'翻译本句';
  return `<button class="tr-one" data-do="tr-one" data-id="${i}" aria-expanded="${u.show}" aria-label="${name}" title="${name}" aria-controls="zh-${i}">${u.show?'收':'译'}</button>`
 }
 translation(i){
  const u=this.units[i];
  if(!u.show)return '';
  if(u.error)return `${this.api.esc(u.error)} <button class="tr-retry" data-do="tr-retry" data-id="${i}">重试</button>`;
  if(!u.zh)return '<span class="tr-wait">正在翻译…</span>';
   const tag=this.chapter?`<span class="translation-kind">${u.reference?this.chapter.verses&&i?'和合本':'参考':'机译'}</span>`:'';
   return tag+this.api.esc(u.zh)
 }
 line(i,original){
   let u=this.units[i];
   const analyze=i?`<button class="syntax-open" data-do="syntax" data-id="${i}" title="分析本句语法" aria-label="分析第 ${i} 句语法">语法</button>`:'';
   const audio=i?`<button class="narrate" data-do="read-aloud" data-id="${i}" title="朗读本句" aria-label="朗读第 ${i} 句">${this.api.icon('volume-2',15)}</button>`:'';
   return `<span class="tr-line ${u.show?'expanded':''}${i===0?' tr-heading':''}" data-line="${i}"><span class="tr-source">${original}<span class="line-actions">${this.actionButton(i)}${analyze}${audio}</span></span><span class="tr-zh" lang="zh-CN" id="zh-${i}" ${u.show?'':'hidden'}>${this.translation(i)}</span></span>`
 }
 toolbar(){
   if(!this.api.active())return;
   const toolbar=document.getElementById('tr-tools');
   if(!toolbar)return;
   toolbar.innerHTML=this.controls();
   document.querySelector('.reader article').classList.toggle('only-zh',this.chinese)
 }
 patch(i){
   if(!this.api.active())return;
   const line=document.querySelector(`[data-line="${i}"]`),u=this.units[i];
   if(!line)return;
   line.classList.toggle('expanded',u.show);
   const b=line.querySelector('.tr-one');
   if(b.getAttribute('aria-expanded')!==String(u.show))b.outerHTML=this.actionButton(i);
   const zh=line.querySelector('.tr-zh');
   zh.hidden=!u.show;zh.innerHTML=this.translation(i);
 }
 show(i,value){
   const u=this.units[i];
   if(u.show===value)return;
   this.visible+=value?1:-1;u.show=value;
   this.patch(i)
 }
 async load(u){
   if(u.reference)return u.reference;
   if(!/[a-zA-Z]/.test(u.text))return u.text;
   const key=['mt-en-zh-v1',u.text];
   let stored=await this.api.get(key).catch(()=>null);
   if(typeof stored==='string'&&stored.trim())return stored;
   const result=await this.api.call('translate',u.text);
   if(!result?.trim())throw Error('离线引擎没有返回译文。');
   // A storage quota error must not hide a successful translation.
   await this.api.save(key,result).catch(()=>{});
   return result
 }
 async ensure(i){
   const u=this.units[i];
   if(u.zh)return;
   if(u.pending)return u.pending;
   if(u.error){u.error='';this.errors--}
   this.patch(i);
   u.pending=this.load(u).then(text=>{u.zh=text;this.done++})
     .catch(e=>{u.error=e.message||'暂时无法翻译。';this.errors++})
     .finally(()=>{u.pending=null;this.patch(i);this.toolbar()});
   return u.pending
 }
 cancel(){
   this.version++;
   if(this.running)this.paused=true;
   this.running=false
 }
 async all(){
   if(this.running)return;
   this.chinese=false;this.paused=false;this.running=true;
   const version=++this.version;
   this.toolbar();
   let failures=0;
   for(let i=0;i<this.units.length;i++){
     if(version!==this.version||!this.api.active())return;
     this.show(i,true);
     await this.ensure(i);
     if(version!==this.version)return;
     failures=this.units[i].error?failures+1:0;
     if(failures>=2)break
   }
   if(version!==this.version)return;
   this.running=false;this.toolbar()
 }
 async handle(op,id){
   if(op==='tr-all')return this.all();
   if(op==='tr-mode'&&this.complete)this.chinese=!this.chinese;
   if(op==='tr-pause')this.cancel();
   if(op==='tr-hide'){
      this.cancel();this.chinese=false;this.paused=false;
      this.units.forEach((u,i)=>{if(u.show)this.show(i,false)})
   }
   if(['tr-one','tr-retry'].includes(op)){
      const i=Number(id),u=this.units[i];if(!u)return;
      this.show(i,op==='tr-retry'||!u.show);
      if(u.show){this.toolbar();await this.ensure(i)}
   }
   this.toolbar()
 }
}

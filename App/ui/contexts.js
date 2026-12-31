import {normalizeWord,tokenize} from './lookup.js';

const text=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
const validIndex=n=>Number.isSafeInteger(n)&&n>=0&&n<1000000;

// Keep the primary example in the original fields so old backups remain usable.
export function anchor(a,para){
 if(!validIndex(para))return null;
 return a.book?{book:a.book.id,chapter:a.chapter,para}:{article:a.id,para}
}
export function example(item){
 const a=item?.loc;
 let loc=null;
 if(validIndex(a?.para)){
   if(text(a.book,180)&&validIndex(a.chapter))loc={book:text(a.book,180),chapter:a.chapter,para:a.para};
   else if(text(a.article,2048))loc={article:text(a.article,2048),para:a.para}
 }
 return {e:text(item?.e,35000),c:text(item?.c,35000),source:text(item?.source,500),phrase:text(item?.phrase,240),loc}
}
export const examples=n=>n.e?[example(n),...(n.more||[]).map(example)]:[];
export function sameExample(a,b){
 if(!a||!b||a.e!==b.e)return false;
 const x=a.loc,y=b.loc;
 return x&&y?x.book===y.book&&x.article===y.article&&x.chapter===y.chapter&&x.para===y.para:a.source===b.source
}
export function withExamples(n,items){
 const all=[],seen=new Set();
 for(const item of items){
   const ex=example(item);
   if(!ex.e)continue;
   const key=JSON.stringify([ex.e,ex.loc||ex.source]);
   if(seen.has(key))continue;
   all.push(ex);seen.add(key)
 }
 const [first,...more]=all;
 return {...n,...(first||example({...n,e:'',c:'',loc:null})),more}
}

export function sourceGroup(s){
 if(s.loc?.book)return 'book:'+s.loc.book;
 if(s.loc?.article)return 'article:'+s.loc.article;
 return 'source:'+sourceTitle(s)
}
export function sourceTitle(s){
 const name=(s.source||'其他').replace(/ · (第 \d+ 段|标题)$/,'');
 if(s.loc?.article)return name;
 return name.replace(/ · (第 \d+ [章篇]|尾声)$/,'')
}
export const normalizeAnswer=str=>normalizeWord(str.normalize('NFKC').trim());

// Use the reader's tokenizer. Mask every whole occurrence, including curly
// apostrophes and non-breaking hyphens, but never a substring of a longer word.
export function gapParts(word,sentence){
 if(!word||!sentence||sentence.length>700||[...word].length>60)return null;
 const target=normalizeAnswer(word);
 const parts=[''];let context=0;
 function append(value){parts[parts.length-1]+=value;return ''}
 tokenize(sentence,token=>{
    if(normalizeAnswer(token)===target){parts.push(token,'');return ''}
    context++;return append(token)
 },append);
 return parts.length>1&&context>=2?parts:null
}
export function hideInLabel(label,word){
 return tokenize(label,t=>normalizeAnswer(t)===normalizeAnswer(word)?'﹍﹍':t,s=>s)
}
export function chooseGap(n,count=0,choices=examples(n)){
 const hits=choices.map(item=>({...item,gaps:gapParts(n.w,item.e)})).filter(item=>item.gaps);
 if(!hits.length)return null;
 return {...n,...hits[count%hits.length]}
}
export function excerpt(item,paras){
 const index=item.loc?.para;
 if(!validIndex(index)||!item.e||typeof paras[index]!=='string')return null;
 const simplify=t=>t.replace(/\s+/g,' ').trim();
 const line=simplify(paras[index]),quote=simplify(item.e);
 const at=line.indexOf(quote);
 if(at<0)return null;
 const before=(paras[index-1]||'')+' '+line.slice(0,at),after=line.slice(at+quote.length)+' '+(paras[index+1]||'');
 return [before.length>240?'…'+before.slice(-240):before,quote,after.length>240?after.slice(0,240)+'…':after]
}

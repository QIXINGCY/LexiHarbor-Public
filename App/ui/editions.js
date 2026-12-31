// This file contains bibliographic data only. No sample or retail text is bundled.
const series=[
 ["Philosopher's Stone","魔法石","790239","5118942"],
 ["Chamber of Secrets","密室","790276","5118938"],
 ["Prisoner of Azkaban","阿兹卡班的囚徒","790934","5118941"],
 ["Goblet of Fire","火焰杯","790959","5118940"],
 ["Order of the Phoenix","凤凰社","790987","5118937"],
 ["Half-Blood Prince","混血王子","791016","5118936"],
 ["Deathly Hallows","死亡圣器","791048","5118939"]
];
const normalize=s=>s.toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\p{N}]/gu,'');
export function personalBooks(input){
 return input.filter(b=>/^local-[a-f0-9]{64}$/.test(b.id)&&b.local&&Array.isArray(b.chapters)&&b.chapters.length).map(b=>{
   const title=normalize(b.title);
   const i=title.includes('harrypotter')?series.findIndex(([name])=>title.includes(normalize(name))||name===series[0][0]&&title.includes('sorcerersstone')):-1;
   const zh=i<0?b.title:'哈利·波特与'+series[i][1];
   return {...b,zh,hp:i+1,original:i>=0&&!b.sample,level:b.sample?'试读':'本机',genre:i<0?'EPUB':'第 '+(i+1)+' 册',writer:i<0?'本地导入':'J.K. 罗琳',
     guide:b.sample?'本机导入的英文试读，目录仅列出文件内的章节。':'已从本机 EPUB 导入，按电子书的正文文件顺序排列。'}
 }).sort((a,b)=>(a.hp||99)-(b.hp||99)||Number(a.sample)-Number(b.sample)||a.title.localeCompare(b.title))
}
export function matches(b,level,q){
 const includes=level==='全部'||b.level===level||level==='哈利·波特'&&b.hp||level==='圣经'&&b.volumes||level==='已导入'&&b.local;
 const s=normalize(q);
 return includes&&(!s||[b.zh,b.title,b.author,b.writer,b.genre,...(b.volumes||[]).flatMap(v=>[v.title,v.zh])].some(v=>v&&normalize(v).includes(s)))
}
export function loan(volume,lang){
 const row=series[Number(volume)-1];
 if(!row||!['en','zh'].includes(lang))return '';
 return 'https://zjlib.overdrivechina.cn/media/'+row[lang==='en'?2:3]
}
export function borrow(i,button){
 return button('lit-loan','借英文版','external-link',i+'-en','link')+button('lit-loan','借中文版','external-link',i+'-zh','link')
}
export function loans(button){
 return `<section class="panel borrow-list"><h2>哈利·波特全集借阅</h2><p>在浙江图书馆查看英文或中文版的借阅情况。已有未加密的英文 EPUB，可用上方「导入书籍」。</p>
 ${series.map((r,i)=>`<div class="between"><b>${i+1}　哈利·波特与${r[1]}</b><div class="row">${borrow(i+1,button)}</div></div>`).join('')}</section>`
}

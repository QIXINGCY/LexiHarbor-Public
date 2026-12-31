from xml.etree.ElementTree import fromstring
import json,re,zipfile
names="""Genesis 创世记
Exodus 出埃及记
Leviticus 利未记
Numbers 民数记
Deuteronomy 申命记
Joshua 约书亚记
Judges 士师记
Ruth 路得记
1 Samuel 撒母耳记上
2 Samuel 撒母耳记下
1 Kings 列王纪上
2 Kings 列王纪下
1 Chronicles 历代志上
2 Chronicles 历代志下
Ezra 以斯拉记
Nehemiah 尼希米记
Esther 以斯帖记
Job 约伯记
Psalms 诗篇
Proverbs 箴言
Ecclesiastes 传道书
Song of Solomon 雅歌
Isaiah 以赛亚书
Jeremiah 耶利米书
Lamentations 耶利米哀歌
Ezekiel 以西结书
Daniel 但以理书
Hosea 何西阿书
Joel 约珥书
Amos 阿摩司书
Obadiah 俄巴底亚书
Jonah 约拿书
Micah 弥迦书
Nahum 那鸿书
Habakkuk 哈巴谷书
Zephaniah 西番雅书
Haggai 哈该书
Zechariah 撒迦利亚书
Malachi 玛拉基书
Matthew 马太福音
Mark 马可福音
Luke 路加福音
John 约翰福音
Acts 使徒行传
Romans 罗马书
1 Corinthians 哥林多前书
2 Corinthians 哥林多后书
Galatians 加拉太书
Ephesians 以弗所书
Philippians 腓立比书
Colossians 歌罗西书
1 Thessalonians 帖撒罗尼迦前书
2 Thessalonians 帖撒罗尼迦后书
1 Timothy 提摩太前书
2 Timothy 提摩太后书
Titus 提多书
Philemon 腓利门书
Hebrews 希伯来书
James 雅各书
1 Peter 彼得前书
2 Peter 彼得后书
1 John 约翰一书
2 John 约翰二书
3 John 约翰三书
Jude 犹大书
Revelation 启示录""".splitlines()
codes='GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split()


def load(code):
    path=cache/code
    with zipfile.ZipFile(path) as z:
        vs=fromstring(z.read(code+'_vpl.xml'))
    text={}
    for verse in vs:
        book=verse.get('b')
        chapter=int(verse.get('c'))
        number=verse.get('v')
        if not (verse.text or '').strip():
            continue  # empty verse markers in source
        assert number not in text.setdefault(book,{}).setdefault(chapter,{})
        text[book][chapter][number]=verse.text.strip()
    assert list(text)==codes
    return text


def dump(name,value):
    (out/(name+'.json')).write_text(json.dumps(value,ensure_ascii=False,separators=(',',':')),encoding='utf8')


en=load('engwebp')
zh=load('cmn-cu89s')
# The two editions place the doxology and some verse boundaries differently.
for i in range(3):
    zh['ROM'][14][str(24+i)]=zh['ROM'][16].pop(str(25+i))
zh['ROM'][16]['23']+=zh['ROM'][16].pop('24')
zh['3JN'][1]['14']+=zh['3JN'][1].pop('15')
zh['REV'][13]['1']=zh['REV'][12].pop('18')+zh['REV'][13]['1']
left,right=zh['JHN'][8]['1'].split('；',1)
zh['JHN'][7]['53']=left+'；'
zh['JHN'][8]['1']=right
chapters=[]
volumes=[]
unmatched=[]
for code,name in zip(codes,names,strict=True):
    title,cn=name.rsplit(' ',1)
    assert list(en[code])==list(zh[code])==list(range(1,len(en[code])+1))
    volumes.append(dict(code=code,title=title,zh=cn,start=len(chapters),length=len(en[code])))
    body=[]
    for ch,original in en[code].items():
        translations=zh[code][ch]
        grouped={}
        for key in translations:
            if '-' in key:
                a,b=map(int,key.split('-'))
                grouped[str(a)]=key
                assert all(str(n) in original for n in range(a,b+1))
        verses=[]
        used=set()
        for n,value in original.items():
            if n in used:
                continue
            label=grouped.get(n,n)
            if label!=n:
                ids=[str(i) for i in range(int(n),int(label.split('-')[1])+1)]
                used.update(ids)
                value=' '.join(original[t] for t in ids)
            ref=translations.pop(label,None)
            if not ref:
                unmatched.append((code,ch,n))
            verses.append([label,value,ref])
        assert not translations and verses, (code,ch,translations)
        assert ' '.join(row[1] for row in verses)==' '.join(original.values())
        words=len(re.findall(r"[a-zA-Z0-9]+(?:[’'][a-zA-Z]+)*",' '.join(original.values())))
        chapters.append(dict(code=code,num=ch,title=f'{title} {ch}',zh=f'{cn} 第 {ch} 章',words=words,paragraphs=len(verses)))
        body.append(verses)
    dump('web-'+code,body)
assert len(chapters)==1189 and len(volumes)==66
assert len(unmatched)==8, unmatched
dump('scripture',dict(id='bible',zh='圣经',title='The Holy Bible',author='World English Bible',genre='中英对照',
    level='双语',guide='英文采用 World English Bible Updated，中文采用《新标点和合本》。按英文版分卷分章，部分合节显示。点节末的「译」查看中文。',
    url='https://ebible.org/details.php?id=engwebp',volumes=volumes,chapters=chapters,words=sum(c['words'] for c in chapters)))
print('Bible',len(volumes),len(chapters),sum(c['paragraphs'] for c in chapters),'verse groups. Without parallel text:',unmatched)

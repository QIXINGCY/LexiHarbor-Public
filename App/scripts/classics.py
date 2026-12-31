"""Build the local reader from pinned Standard Ebooks archives. Python 3.10+, no dependencies."""
from pathlib import Path
import json, re, sys, zipfile
import xml.etree.ElementTree as ET
titles = json.loads((scripts/'classic-titles.json').read_text('utf8'))
credits = ['词屿名著阅读  |  Standard Ebooks', 'https://github.com/standardebooks',
           'English narrative chapters in reading order. Typography and spacing normalized.',
           'Front matter, notes and illustrations omitted. Reading guides by LexiHarbor.']
shelf = []


def dump(file, value):
    (out/file).write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')), encoding='utf8')


def plain(el):
    # Preserve the text following notes, and actual word boundaries inside inline tags.
    return ' '.join(''.join(el.itertext()).replace('\u2060', '').replace('\u200b', '').replace('\u00ad', '').split())


def extract(doc):
    body = doc.find('body')
    for parent in body.iter():
        for el in list(parent):
            if el.tag == 'a' and el.get('href', '').startswith('endnotes.xhtml#'):
                el.text = ''
            if el.tag == 'br':
                el.text = ' '
            if el.tag == 'td':
                el.tail = ' ' + (el.tail or '')
    for group in body.findall('.//hgroup') + body.findall('.//figure'):
        group.clear()
    blocks = [plain(el) for el in body.iter() if el.tag in ('p', 'tr')]
    return [s for s in blocks if s]


def process(z, book):
    root = z.namelist()[0]
    assert z.comment.decode() == book['commit'] and z.testzip() is None, book['id']
    notice = z.read(root+'LICENSE.md').decode('utf8').strip()
    assert 'CC0 1.0 Universal' in notice and 'United States public domain' in notice
    if not shelf:
        credits.extend(['', notice, ''])
    else:
        assert notice == credits[5]

    def xml(path):
        tree = ET.fromstring(z.read(root+'src/epub/'+path))
        for el in tree.iter():
            el.tag = el.tag.split('}')[-1]
        return tree

    opf = xml('content.opf')
    manifest = {el.get('id'):el.get('href') for el in opf.findall('.//manifest/item')}
    files = [manifest[el.get('idref')] for el in opf.findall('.//spine/itemref')]
    toc = {el.get('href').split('#')[0] for el in xml('toc.xhtml').find('.//nav').iter('a')}
    key = book['id']
    chapters, text, part = [], [], ''
    for file in files:
        if file.startswith('text/part-'):
            part = plain(xml(file).find('.//title'))
            continue
        if not (file.startswith('text/chapter-') or file == 'text/epilogue.xhtml' or
                (key == 'holmes' and file in files[2:-2])):
            continue
        assert file in toc
        doc = xml(file)
        title = plain(doc.find('.//title'))
        if re.fullmatch('[IVXLCDM]+', title):
            title = 'Chapter ' + title
        elif key != 'holmes':
            title = re.sub(r'^(?:Stave )?[IVXLCDM]+: ', '', title)
        paras = extract(doc)
        words = len(re.findall(r'[a-zà-ž0-9]+', ' '.join(paras).lower().replace("'", '').replace('’', '')))
        assert words >= 70 and all(isinstance(p,str) and p.strip() for p in paras), file
        zh = f'第 {len(chapters)+1} 章' if title.startswith('Chapter ') else titles[key][title]
        chapters.append(dict(title=title, zh=zh, words=words, paragraphs=len(paras), **({'part':part} if part else {})))
        text.append(paras)
    assert len(chapters) == book['count'], key
    title, author = (plain(opf.find('.//'+tag)) for tag in ('title','creator'))
    url = 'https://github.com/standardebooks/' + book['repo']
    credits.extend(['', f"{book['zh']}  /  {title}  —  {author}", url+'/tree/'+book['commit']])
    if key != 'gatsby':
        credits.append('Cover painting by ' + plain(opf.find(".//contributor[@id='artist']")) + ' (images/cover.jpg)')
        (out/(key+'.jpg')).write_bytes(z.read(root+'images/cover.jpg'))
    else:
        credits.append('Cover design by LexiHarbor')
    dump(key+'.json', text)
    shelf.append({**{k:v for k,v in book.items() if k not in ('commit','repo','count')},
                  'title':title, 'author':author, 'url':url, 'chapters':chapters,
                  'words':sum(c['words'] for c in chapters)})

with zipfile.ZipFile(cache/key) as archive:
    process(archive, book)
dump('catalog.json', shelf)
(out/'credits.txt').write_text('\n'.join(credits)+'\n',encoding='utf8')

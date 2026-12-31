"""Prepare one local pack from pinned upstream files. Never fetch or run a user-supplied URL."""
import hashlib
import json
from pathlib import Path
import runpy
import shutil
import sys
import zipfile

scripts = Path(__file__).resolve().parent
cache, out = map(Path, sys.argv[1:3])
key = sys.argv[3]


def read(name):
    return json.loads(name.read_text('utf-8-sig'))


def write(name, value):
    (out / name).write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')), 'utf8')


def extract(archive, source, dest):
    target = out / dest
    if out.resolve() not in target.resolve().parents:
        raise ValueError("Unexpected archive path")
    target.parent.mkdir(exist_ok=True, parents=True)
    with archive.open(source) as src, target.open("xb") as dst:
        shutil.copyfileobj(src, dst)


def wheel(name, package):
    with zipfile.ZipFile(cache / name) as z:
        for file in z.namelist():
            if file.startswith(package + '/') and file.endswith(('.py', '.dll', '.pyd')):
                extract(z, file, file)
            elif '.dist-info/' in file and 'LICENSE' in file.upper() and not file.endswith('/'):
                extract(z, file, file)


def run(name, **args):
    runpy.run_path(str(scripts / name), init_globals=dict(out=out, cache=cache, scripts=scripts, **args))


def classic():
    book = next(b for b in read(scripts / 'classics.json') if b['id'] == key)
    with zipfile.ZipFile(cache / key) as z:
        # codeload can change its compression and root prefix. Pin the actual files used.
        if z.comment.decode() != book['commit'] or sum(i.file_size for i in z.infolist()) > 550_000_000:
            raise ValueError("Unexpected edition")
        h = hashlib.sha256()
        for n in sorted(z.namelist()):
            if n.endswith(('.xhtml', '.opf', '/images/cover.jpg', '/LICENSE.md')):
                h.update(n.split('/', 1)[1].encode() + b'\0' + hashlib.sha256(z.read(n)).digest())
        if h.hexdigest() != read(scripts / 'sources.json')[key]['sha256']:
            raise ValueError("Book checksum mismatch")
    run('classics.py', book=book, key=key)


if key == 'decks':
    cards = []
    for name, mask in [('cet6-outline', 1), ('IELTS_order', 2), ('TOEFL_order', 4)]:
        for item in read(cache / name):
            head = item['name'].strip()
            gloss = '；'.join(item['trans']).strip()
            if head and gloss:
                cards.append(dict(w=head, z=gloss, m=mask, p=item.get('usphone') or item.get('ukphone') or ''))
    write('words.json', cards)
elif key == 'dictionary':
    run('dictionary.py')
elif key == 'bible':
    run('scripture.py')
elif key == 'speech':
    with zipfile.ZipFile(cache / 'vosk') as z:
        for n in z.namelist():
            if not n.endswith('/'):
                extract(z, n, n)
elif key == 'grammar':
    wheel('ufal.udpipe', 'ufal')
    shutil.copyfile(cache / 'parser', out / 'english-ewt-ud-2.5-191206.udpipe')
elif key == 'translation':
    wheel('sentencepiece', 'sentencepiece')
    with zipfile.ZipFile(cache / 'ctranslate2') as z:
        for n in z.namelist():
            if n.startswith('ctranslate2/') and n.endswith(('.pyd','.dll')):
                extract(z, n, Path(n).name)
            elif '.dist-info/' in n and 'LICENSE' in n.upper() and not n.endswith('/'):
                extract(z,n,n)
    with zipfile.ZipFile(cache / 'mt') as z:
        for f in ('sentencepiece.model','model/model.bin','model/config.json','model/shared_vocabulary.json','README.md'):
            extract(z, 'translate-en_zh-1_9/' + f, f)
else:
    classic()
if key in ('translation','grammar'):
    import subprocess
    script = scripts / ('translate.py' if key == 'translation' else 'grammar.py')
    proc = subprocess.run([sys.executable,'-I','-B','-X','utf8',str(script)], cwd=out, timeout=90,
                          input=b'"Books help us learn."\n', stdout=subprocess.PIPE, check=True)
    if ('zh' if key == 'translation' else 'analysis') not in json.loads(proc.stdout):
        raise ValueError("Language worker failed validation")

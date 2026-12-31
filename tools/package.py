"""Build the public distribution using an explicit set of inputs."""
import hashlib
import json
from pathlib import Path
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
ui = """
app.js bilingual.js classics.css classics.js coast.svg contexts.js editions.js engine.js glossary.js
grammar.css grammar.js icons.svg index.html lookup.js mark.svg notebook.css notebook.js
reader.js reader.css reading.js resources.css resources.js starter.json style.css titles.json translations.js
""".split()
scripts = """
classic-titles.json classics.json classics.py dictionary.py grammar.py install.py
reading-edits.json scripture.py sources.json translate.py
""".split()
licenses = """
Apache-2.0.txt Dotnet-notices.txt Dotnet.txt HtmlAgilityPack.txt Lucide.txt NAudio.txt
Speech-notices.txt Vosk.txt WebView2-Notice.txt WebView2.txt WindowsDesktop.txt
""".split()
content = ['ui/' + x for x in ui] + ['scripts/' + x for x in scripts]
documents = ['licenses/' + x for x in licenses] + ['README.md', '使用说明.txt']


def package(published):
    output = root / 'dist' / 'LexiHarbor-Public-Windows-x64.zip'
    allowed = {'LexiHarbor.exe', *content}
    got = {f.relative_to(published).as_posix() for f in published.rglob('*') if f.is_file()}
    # WebView2 copies optional development documentation to the publish folder.
    got -= {'Microsoft.Web.WebView2.Core.xml', 'Microsoft.Web.WebView2.WinForms.xml'}
    if got != allowed:
        raise ValueError(f'Unexpected or missing publish files: {got ^ allowed}')
    for name in content:
        data = (published / name).read_bytes()
        if len(data) > 180000 or data != (root / 'App' / name).read_bytes():
            raise ValueError(f'Unexpected content in {name}')
    cards = json.loads((published / 'ui/starter.json').read_text('utf8'))
    if len(cards) != 24 or not all(c['s'] == 'LexiHarbor' and c['e'] and c['c'] for c in cards):
        raise ValueError('Starter deck mismatch')
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as z:
        for name in sorted(allowed):
            z.write(published / name, 'LexiHarbor/' + name,
                    zipfile.ZIP_STORED if name.endswith('.exe') else zipfile.ZIP_DEFLATED)
        for name in documents:
            z.write(root / name, 'LexiHarbor/' + name)
    with zipfile.ZipFile(output) as z:
        if z.testzip() or len(z.namelist()) != len(allowed) + len(documents):
            raise ValueError('Archive validation failed')
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    output.with_suffix('.zip.sha256').write_text(digest + '  ' + output.name + '\n', 'ascii')
    print(output.name, output.stat().st_size, digest)


if __name__ == '__main__':
    package(Path(sys.argv[1]))

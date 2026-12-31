"""Build the offline reading dictionary from the existing MIT ECDICT snapshot."""
import csv
import json
import re
from pathlib import Path

word = re.compile(r"[a-zà-öø-ž]+(?:['-][a-zà-öø-ž]+)*")
han = re.compile(r"[\u3400-\u9fff]")
entries = {}
forms = {}

with (cache / "dictionary").open(encoding="utf-8-sig", newline="") as source:
    for row in csv.DictReader(source):
        key = row["word"].lower()
        if not word.fullmatch(key) or len(key) > 70:
            continue
        text = row["translation"].replace(r"\r", "").replace(r"\n", "\n")
        lines = [s.strip() for s in text.splitlines() if han.search(s)]
        # Keep general senses in front of highly specialized or web-only ones.
        lines.sort(key=lambda s: s.startswith("["))
        if not lines or (key in entries and key != row["word"]):
            continue
        meaning = "\n".join(dict.fromkeys(lines[:6]))
        if len(meaning) > 420:
            meaning = meaning[:419] + "…"
        exchange = dict(item.split(":", 1) for item in row["exchange"].split("/") if ":" in item)
        root = exchange.get("0", "").lower()
        ipa = row["phonetic"].strip().replace("'", "ˈ").replace("ә", "ə").replace(":", "ː")
        entries[key] = [meaning, ipa, root if root != key else "", exchange.get("1", "")]
        for code in "pdi3srt":
            inflected = exchange.get(code, "").lower()
            if inflected != key and word.fullmatch(inflected):
                forms.setdefault(inflected, {}).setdefault(key, set()).add(code)

# Only infer an absent surface form if the source gives just one possible lemma.
for key, candidates in forms.items():
    if key not in entries and len(candidates) == 1:
        root, codes = next(iter(candidates.items()))
        entries[key] = ["", "", root, "".join(sorted(codes))]

shards = {}
for key, data in sorted(entries.items()):
    if data[2] not in entries or not entries[data[2]][0]:
        data[2:] = ["", ""]
    if not data[0] and not data[2]:
        continue
    while not data[-1]:
        data.pop()
    prefix = key[0] if key[0].isascii() else "other"
    shards.setdefault(prefix, {})[key] = data
for prefix, table in shards.items():
    (out / (prefix + ".json")).write_text(
        json.dumps(table, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("Reading dictionary:", sum(len(t) for t in shards.values()), "keys in", len(shards), "shards")

"""Local English to Simplified Chinese worker, one JSON request per line."""
import json
import re
import sys
import os
sys.path.insert(0, os.getcwd())
_dlls = os.add_dll_directory(os.getcwd())
import unicodedata

import _ext as ct2
import sentencepiece as sp

processor = sp.SentencePieceProcessor(model_file="sentencepiece.model")
engine = ct2.Translator("model", device="cpu", compute_type="int8",
                        inter_threads=1, intra_threads=4)
han = r"\u3400-\u9fff"
punct = str.maketrans(",;!?()", "，；！？（）")


def segments(text):
    # Keep normal sentences intact. Split very long, unpunctuated input
    # at a clause or a word boundary before the model can truncate it.
    while text:
        if len(text) <= 460 and len(processor.encode(text)) <= 116:
            yield text
            break
        edge = min(400, len(text))
        while edge > 36 and len(processor.encode(text[:edge])) > 110:
            edge = int(edge * .8)
        breaks = list(re.finditer(r"[;,:.!?]\s+|\s+[—–]\s+", text[:edge]))
        last = breaks[-1].end() if breaks else 0
        if last < edge * .44:
            last = text.rfind(" ", 0, edge)
        if last < edge * .25:
            last = edge
        yield text[:last].strip()
        text = text[last:].strip()


def tidy(s, source):
    s = re.sub(r">>[a-zA-Z_]+<<|<unk>|</?s>", "", s.replace("▁", " ")).strip()
    s = re.sub(r"\s+", " ", s)
    s = re.sub(fr"(?<=[{han}]) +(?=[{han}])", "", s)
    s = re.sub(r"\s*([,;!?()])\s*", lambda m: m[1].translate(punct), s)
    s = re.sub(r"(?<=\d)，(?=\d{3}\b)", ",", s)
    s = re.sub(r"(?<!\d)\s*:\s*", "：", s)
    s = re.sub(r"\s*\.(?=\s|$)", "。", s)
    s = re.sub(r"([。；，、！？：])\s+", r"\1", s)
    s = re.sub(r"([。！？])\1+$", r"\1", s)
    if not s:
        raise ValueError("empty translation")
    if source[-1:] in ".!?" and s[-1] not in "。？！…’”）\"'":
        s = s.rstrip("，、；：") + {".":"。", "?":"？", "!":"！"}[source[-1]]
    return s


def translate(source):
    source = unicodedata.normalize("NFKC", source)
    source = source.translate(str.maketrans({"’":"'", "‘":"'", "“":'"', "”":'"', "–":"-", "\u00ad":""}))
    source = " ".join(source.split())
    if not re.search("[a-zA-Z]", source):
        return source
    parts = list(segments(source))
    encoded = [processor.encode(p, out_type=str) for p in parts]
    result = engine.translate_batch(
        encoded, max_batch_size=6, beam_size=4, replace_unknowns=True,
        max_input_length=0, max_decoding_length=256, no_repeat_ngram_size=5)
    output = []
    for part, prediction in zip(parts, result):
        tokens = prediction.hypotheses[0]
        if len(tokens) >= 256:
            raise ValueError("translation limit")
        s = tidy(processor.decode(tokens), part)
        if output and output[-1][-1] not in "，。！？；：":
            output.append("，")
        output.append(s)
    return "".join(output)


if __name__ == "__main__":
    for line in sys.stdin.buffer:
        try:
            text = json.loads(line.decode("utf-8-sig"))
            if not isinstance(text, str) or not (0 < len(text) <= 36000):
                raise ValueError("invalid input")
            reply = {"zh": translate(text)}
        except Exception as ex:
            reply = {"error": type(ex).__name__}
        print(json.dumps(reply, ensure_ascii=True), flush=True)

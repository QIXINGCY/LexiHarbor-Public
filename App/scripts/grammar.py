"""English UD analysis for the local reader. Returns token indices, never HTML."""
import json
import re
import sys
import os
sys.path.insert(0, os.getcwd())
_dlls = os.add_dll_directory(os.getcwd())
from ufal.udpipe import Model, Sentence, ProcessingError

MODEL = Model.load("english-ewt-ud-2.5-191206.udpipe")
if MODEL is None:
    raise RuntimeError("Missing English parser")
with open(os.path.join(os.path.dirname(__file__), "reading-edits.json"), encoding="utf-8") as f:
    EDITS = json.load(f)

POS = dict(ADJ="形容词", ADP="介词", ADV="副词", AUX="助动词", CCONJ="并列连词",
           DET="限定词", INTJ="感叹词", NOUN="名词", NUM="数词", PART="小品词",
           PRON="代词", PROPN="专有名词", PUNCT="标点", SCONJ="从属连词",
           SYM="符号", VERB="动词", X="其他")
REL = dict(root="中心词", nsubj="主语", csubj="主语从句或短语", obj="宾语", iobj="间接宾语",
           ccomp="从句补语", xcomp="补足成分", obl="状语或介词补语", expl="形式成分", vocative="呼语",
           nmod="名词修饰语", acl="后置修饰语", appos="同位语", advcl="状语从句或短语", advmod="状语",
           amod="定语", nummod="数量修饰语", det="限定语", case="介词或属格标记", mark="从句或非谓语标记",
           aux="助动词", cop="系动词", compound="复合词成分", conj="并列成分", cc="连接词", fixed="固定搭配",
           flat="名称组成部分", discourse="话语标记", parataxis="并列分句", punct="标点")
REL.update({"nsubj:pass":"被动句主语","aux:pass":"被动助动词","acl:relcl":"定语从句",
            "nmod:poss":"所属关系","obl:tmod":"时间状语","compound:prt":"动词小品词"})
LINKS = set("be seem become look feel sound smell taste appear stay remain turn grow get prove keep".split())
MARKERS = {
    "条件": "if unless provided assuming supposing",
    "让步": "although though",
    "对比": "whereas",
    "原因": "because",
    "时间": "when whenever before after until once",
    "对比或时间": "while",
    "时间或原因": "since as",
    "目的或结果": "so",
}
def tokenize(text):
    tokenizer = MODEL.newTokenizer("presegmented;ranges")
    tokenizer.setText(text)
    s, err = Sentence(), ProcessingError()
    if not tokenizer.nextSentence(s, err) or len(s.words)<2:
        raise ValueError("请输入一个完整的英文句子。")
    if len(s.words)>181:
        raise ValueError("这句话超过 180 个词和标点，请分成短句再分析。")
    if not MODEL.tag(s, "") or not MODEL.parse(s, ""):
        raise ValueError("无法识别句子结构，请检查英文原句。")
    tokens = [None]
    end=0
    for w in list(s.words)[1:]:
        m=re.search(r"TokenRange=(\d+):(\d+)",w.misc)
        start,stop=map(int,m.groups()) if m else (end,end+len(w.form))
        surface=text[start:stop] or w.form
        tokens.append(dict(f=surface,space=text[end:start],lemma=w.lemma,tag=w.xpostag,
                           pos=w.upostag,rel=w.deprel,head=w.head))
        end=stop
    if text[end:].strip():
        raise ValueError("请将这段内容分成短句后再试。")
    return tokens

def analyze(source):
    text=" ".join(source.split())
    if not re.search("[a-zA-Z]",text):
        raise ValueError("需要英文原句才能分析。")
    t=tokenize(text)
    reviewed=EDITS.get(text,{})
    for i,patch in reviewed.get("tokens",{}).items():
        t[int(i)].update(patch)
    ids=range(1,len(t))
    root=next(i for i in ids if not t[i]["head"])
    children=[[] for _ in t]
    for i in ids:
        children[t[i]["head"]].append(i)
    def rel(i):return t[i]["rel"].split(":")[0]
    def w(i):return t[i]["f"].lower().replace("’","'")
    def lemma(i):return t[i]["lemma"].lower()
    def pos(i):return t[i]["pos"]
    def tag(i):return t[i]["tag"]
    def ch(h,*keys):return [i for i in children[h] if rel(i) in keys]
    def tree(head, omit=()):
        found=set()
        def visit(h):
            if h in found:return
            found.add(h)
            for c in children[h]:
                if rel(c) not in omit:visit(c)
        visit(head)
        return sorted(found)
    def strip(indexes):
        a=sorted(set(indexes))
        while a and pos(a[0])=="PUNCT":a.pop(0)
        while a and pos(a[-1])=="PUNCT":a.pop()
        return a
    def phrase(indexes):
        out=""
        for i in strip(indexes):
            out+=(t[i]["space"] if out else "")+t[i]["f"]
        return out
    def negative(i):return w(i) in ("not","n't","never","hardly","rarely","seldom")
    def chain(h):
        return sorted(ch(h,"aux","cop")+([] if ch(h,"cop") else [h]))
    def aspect(h, imperative=False):
        verbs=chain(h)
        aux=ch(h,"aux")
        passive=any(t[i]["rel"]=="aux:pass" for i in aux) or any(t[i]["rel"]=="nsubj:pass" for i in children[h])
        cop=bool(ch(h,"cop")) or lemma(h)=="be" and not passive or (lemma(h) in LINKS and not ch(h,"obj") and any(pos(i)=="ADJ" for i in ch(h,"xcomp")))
        perfect=any(lemma(i)=="have" or w(i) in ["have","has","had","'ve"] for i in aux)
        prog=any(tag(i)=="VBG" for i in verbs) and any(lemma(i)=="be" for i in aux)
        modal=next((i for i in verbs if tag(i)=="MD"),None)
        future=modal and w(modal) in ["will","shall","'ll"]
        when="将来" if future else "过去" if tag(verbs[0])=="VBD" else "现在"
        form="完成进行" if perfect and prog else "完成" if perfect else "进行" if prog else ""
        if imperative:tense="祈使句"
        elif modal and not future:tense="情态动词"+("＋"+form+"式" if form else "")
        elif not modal and tag(verbs[0]) not in ["VBD","VBZ","VBP","VB"]:tense="非限定形式"
        else:tense=(when+form if form else "一般"+when)+"时"
        voice="被动语态" if passive else "系表结构" if cop else "主动语态"
        return tense,voice
    def name(h):
        return strip(tree(h,("acl","advcl","appos","parataxis","ccomp","punct")))
    def clause_label(h):
        parent=t[h]["head"]
        marks=ch(h,"mark")
        cue=" ".join(w(i) for i in marks)
        if marks and marks[0]>1 and w(marks[0]-1)=="even" and cue in ["if","though"]:cue="even "+cue
        inf=any(w(k)=="to" for k in marks) or any(w(k)=="to" for k in ch(h,"aux"))
        finite=any(tag(v) in ["VBD","VBZ","VBP","MD"] for v in chain(h))
        nonfinite=inf or not finite and tag(h) in ["VBG","VBN"]
        if t[h]["rel"]=="acl:relcl":
            pre=t[parent]["f"]
            relative=next((j for j in children[h] if w(j) in ("who","whom","whose","that","which","when","where","why")),None)
            tip=f"修饰前面的 {pre}，说明具体指哪一个或哪一类。"
            if relative and rel(relative) in ("nsubj","obj","iobj") and w(relative) in ("who","whom","that","which"):
                fn="主语" if rel(relative)=="nsubj" else "宾语"
                tip=f"{t[relative]['f']} 指代前面的 {pre}，在从句中作{fn}。"
                if fn=="主语":tip+="这个关系词不能省略。"
            return "定语从句",tip
        if rel(h)=="acl":
            label="不定式" if inf else "过去分词" if tag(h)=="VBN" else "现在分词" if tag(h)=="VBG" else "从句"
            return label+"后置修饰",f"放在 {t[parent]['f']} 后面，补充说明这个名词。"
        if rel(h)=="csubj":
            return ("不定式作主语" if inf else "动名词作主语" if nonfinite else "主语从句"),("句首 it 是形式主语，这里才是实际谈论的内容。" if ch(parent,"expl") else "整个结构作主语，可以先把它看成一件事。")
        if rel(h)=="advcl":
            if nonfinite:
                if inf:return "不定式作状语","说明动作的目的或结果，注意 to 后接动词原形。"
                return ("过去分词" if tag(h)=="VBN" else "现在分词")+"作状语","补充主句动作的背景、方式或结果，结合上下文判断。"
            kind=next((k for k,values in MARKERS.items() if cue in values.split()),"")
            if cue in ["even if","even though"]:kind="让步"
            why={"让步":"从句交代一种看似不利的情况，主句说的事仍然成立。",
                 "原因":"从句回答“为什么”，主句说明结果。",
                 "条件":"从句给出条件，主句说明在该条件下会怎样。",
                 "时间":"从句说明主句动作发生的时间，注意两个动作的先后关系。",
                 "对比":"把前后两种情况放在一起，突出差异。",
                 "时间或原因":"可以引出时间或原因，需要根据上下文确定。",
                 "对比或时间":"可表示对比，也可表示两个动作同时发生。",
                 "目的或结果":"联系前面的动作，判断这里在说目的还是结果。"}
            tip=why.get(kind,"补充说明主句动作发生的背景。")
            if cue=="if" and "将来" in tense and aspect(h)[0]=="一般现在时":
                tip+="这里主句用将来时，if 从句用一般现在时表示将来的条件。"
            return kind+"状语从句",(f"由 {cue} 引导。" if cue else "")+tip
        if rel(h)=="ccomp" and not nonfinite:
            if lemma(parent)=="be":return "表语从句","补充说明主语的内容。"
            if pos(parent)=="ADJ":return "内容从句",f"说明 {t[parent]['f']} 所涉及的内容。"
            if any(t[j]["rel"]=="nsubj:pass" for j in children[parent]):return "内容从句","说明前面被动结构所指的具体内容。"
            return "宾语从句",f"整体补充动词 {t[parent]['f']} 的内容，可先看成一个宾语。"
        if rel(h) in ("xcomp","ccomp"):
            if inf:return "动词不定式",f"to 后接动词原形，补充说明 {t[parent]['f']} 的内容。"
            if tag(h)=="VBG":return "动词 -ing 形式",f"跟在 {t[parent]['f']} 后，说明另一动作。"
            if ch(parent,"obj"):return "宾语补足语","说明宾语的状态或宾语所做的动作。"
            return "补足成分",f"补充说明 {t[parent]['f']} 的内容或状态。"
        return ("并列分句" if ch(h,"nsubj","csubj") else "并列谓语"),"与前面的结构并列，留意连接词和是否共用主语。"

    subjects=ch(root,"nsubj","csubj")
    expletive=ch(root,"expl")
    existential=any(w(i)=="there" for i in expletive)
    objects=ch(root,"obj")
    indirect=ch(root,"iobj")
    copula=ch(root,"cop")
    aux=ch(root,"aux")
    finite=any(tag(v) in ["VBP","VBZ","VBD","MD"] for v in chain(root))
    imperative=not subjects and not expletive and tag(root)=="VB" and not text.endswith("?") and not ch(root,"mark") and not finite
    fragment=not (copula or pos(root) in ("VERB","AUX") or aux) or not (finite or imperative or tag(root)=="VB" and subjects)
    tense,voice=aspect(root,imperative)
    predicate=chain(root)+[a for a in ch(root,"advmod") if negative(a)]
    predicate+=[a for a in children[root] if t[a]["rel"]=="compound:prt" and w(a)!="hard"]
    parts=[];details=[]
    def part(role,label,items):
        available=[i for i in strip(items) if "role" not in t[i]]
        if not available:return
        for i in available:t[i]["role"]=role
        parts.append(dict(role=role,label=label,value=phrase(available),ids=available))
    def note(label,items,hint,extra=""):
        items=strip(items)
        if items:details.append(dict(label=label,value=phrase(items),hint=hint,extra=extra,ids=items))
    if not fragment:
        for i in expletive:part("s","引导词" if existential else "形式主语",name(i))
        if not existential:
            for i in subjects:
                if rel(i)=="csubj" and expletive:continue
                part("s","主语",tree(i) if rel(i)=="csubj" else name(i))
        part("v","系动词" if voice=="系表结构" and not existential else "谓语",predicate)
        if existential:
            for i in subjects:part("s","实际主语",name(i))
        if copula:
            complement=[root]
            for k in ch(root,"det","amod","nmod","compound","nummod","case","advmod","flat","fixed","conj","cc"):
                if not (rel(k)=="advmod" and k<min(copula) and tag(k)!="RBR") and not (rel(k)=="conj" and ch(k,"nsubj","cop")):
                    complement+=name(k)
            part("c","表语",complement)
        for i in indirect:part("o","间接宾语",name(i))
        for i in objects:
            indices=name(i)
            if len(indices)>1 and w(indices[-1]) in ["yesterday","today","tomorrow"] and any(pos(j)=="DET" for j in indices):
                indices=indices[:-1]
            part("o","直接宾语" if indirect else "宾语",indices)
        for i in ch(root,"xcomp","ccomp"):
            if lemma(root) in LINKS and not objects:
                part("c","表语" if lemma(root)=="be" or pos(i)=="ADJ" else "补足语",tree(i))
            elif objects:part("c","宾补",tree(i))
            elif voice=="被动语态" or copula:part("c","补充内容",tree(i))
            else:part("o","宾语" if rel(i)=="ccomp" or lemma(root) in {"want","need","like","love","hope","decide","try","enjoy","plan","avoid","finish","imagine"} else "动词补语",tree(i))
        if lemma(root) in {"feel","look","sound","seem","smell","taste"} and not objects:
            for i in ch(root,"obl"):
                if any(w(j)=="like" for j in ch(i,"case")) or phrase(tree(i)).lower().endswith("out of place"):
                    part("c","表语",tree(i));voice="系表结构"
                    for p in parts:
                        if p["role"]=="v":p["label"]="系动词"
    else:tense="未确定时态";voice="短语或省略结构"

    for i in ids:
        is_clause=rel(i) in ("acl","advcl","ccomp","csubj","xcomp")
        coord=rel(i) in ("conj","parataxis") and (pos(i) in ("VERB","AUX") or ch(i,"cop","nsubj"))
        if not (is_clause or coord):continue
        if rel(i)=="xcomp" and pos(i)=="ADJ" and not objects and not ch(i,"cop"):continue
        label,hint=clause_label(i)
        ct,cv=aspect(i)
        extra=""
        if ct!="非限定形式" and (ch(i,"nsubj","csubj","aux","cop") or tag(i) in ["VBD","VBZ","VBP"]):
            extra=ct+" · "+cv
        note(label,tree(i),hint,extra)
    for i in ch(root,"obl","advmod"):
        items=tree(i)
        if "role" in t[i] or negative(i):continue
        first=w(min(items))
        if first=="by" and voice=="被动语态":
            note("施事短语",items,"by 后给出了动作的执行者。")
        elif t[i]["rel"]=="obl:tmod" or w(i) in ("today","tomorrow","yesterday","now","then","already","recently","yet") or w(i).rstrip("s") in ("year","week","month","morning","afternoon","evening","day","hour","minute") or re.fullmatch(r"(?:1|2)\d{3}",w(i)) and first in ("since","until","in","before","after","by","from"):
            note("时间状语",items,"交代动作发生的时间或持续多久。")
        elif first=="because" and len(items)>1 and w(items[1])=="of":
            note("原因状语",items,"because of 后接名词或名词短语，说明原因。")
        elif ch(i,"case"):
            note("介词短语",items,"补充主句的信息，结合介词判断地点、方式、对象等关系。")
    if reviewed.get("note"):details.insert(0,reviewed["note"])
    if any(negative(i) for i in predicate):
        neg=[i for i in predicate if negative(i)]
        note("否定或限制",neg,"注意这个词如何改变谓语的肯定程度。")
    if existential:pattern="There be 存在句"
    elif fragment:pattern="未识别到完整主句"
    elif imperative:pattern="祈使句 · 省略主语 you"
    elif not subjects and not expletive:pattern="省略主语或句子片段"
    elif indirect and objects:pattern="主谓双宾"
    elif objects and any(p["label"]=="宾补" for p in parts):pattern="主谓宾补"
    elif voice=="系表结构":pattern="主系表"
    elif any(p["label"]=="宾语" for p in parts):pattern="主谓宾"
    elif any(p["role"] in ("c","o") for p in parts):pattern="主谓＋补足成分"
    else:pattern="主谓"
    if text.endswith("?") and not fragment:pattern="疑问句 · "+pattern
    if fragment:reason="没有可靠定位到限定谓语。可以查看下面的词性，或换用带主语和谓语的完整句子。"
    elif imperative:reason="用动词原形提出建议或指令，动作的执行者通常是省略的 you。"
    else:
        future=any(w(i) in ("will","shall","'ll") for i in aux)
        lead=next((t[i]["f"] for i in aux if tag(i)=="MD"),"")
        cues=[]
        if lead:cues.append(lead+(" 表示将来" if future else " 是情态动词，后接动词原形"))
        if "完成" in tense:cues.append("have 的相应形式加过去分词构成完成结构")
        if "进行" in tense:cues.append("be 的相应形式加 -ing 形式表示进行")
        if voice=="被动语态":cues.append("被动助动词与过去分词搭配，主语是动作的承受者")
        elif voice=="系表结构":cues.append("系动词把主语和说明身份、性质或状态的表语连接起来")
        if not cues:
            v=chain(root)[0];main=t[v]["f"]
            if tag(v)=="VBD":cues.append(f"{main} 是 {lemma(v)} 的过去式，主句用一般过去时")
            elif tag(v)=="VBZ":cues.append(f"{main} 是第三人称单数形式，与单数主语呼应")
            else:cues.append(f"由主句动词 {main} 的形式判断，这里用{tense}")
        reason="。".join(cues)+"。"
    for i in ids:
        x=t[i]
        x["posLabel"]="系动词" if rel(i)=="cop" else "情态动词" if tag(i)=="MD" else POS.get(pos(i),pos(i))
        x["dep"]=REL.get(x["rel"],REL.get(rel(i),"其他修饰成分"))
        if rel(i)=="root" and x.get("role")=="v":x["dep"]="主句谓语核心"
        if rel(i) in ("acl","advcl","ccomp","csubj") and pos(i)=="VERB":
            x["dep"]+="的核心动词"
        if x["rel"]=="compound:prt" and w(i)=="hard":
            x.update(dep="方式状语",posLabel="副词")
        if x["lemma"]=="raine" and w(i)=="raining":x["lemma"]="rain"
    return dict(words=t[1:],parts=parts,details=details,pattern=pattern,tense=tense,voice=voice,reason=reason)

if __name__=="__main__":
    for line in sys.stdin.buffer:
        try:
            text=json.loads(line.decode("utf-8-sig"))
            if not isinstance(text,str) or len(text)>3000:raise ValueError("请用较短的英语句子。")
            payload={"analysis":analyze(text)}
        except ValueError as ex:
            payload={"error":str(ex)}
        except Exception:
            payload={"error":"本句结构未能识别，请尝试缩短句子。"}
        print(json.dumps(payload,ensure_ascii=True),flush=True)

// Run with Node 22.7+ from the checkout. No downloaded learning packs required.
import assert from 'node:assert/strict';
import test from 'node:test';
import {anchor,chooseGap,example,examples,excerpt,gapParts,hideInLabel,normalizeAnswer,sameExample,sourceGroup,withExamples} from '../App/ui/contexts.js';
import {mergeNotes,reviewQueue} from '../App/ui/notebook.js';
import {preferences} from '../App/ui/reader.js';
import {infer} from '../App/ui/engine.js';
import {readFileSync} from 'node:fs';

const id='@boats';
const first={e:'Boats drift past the pier.',source:'A harbor · 第 1 段',loc:anchor({id:'own-123'},0)};
const next={e:'At noon, the boats sail back.',source:'A voyage · 第 2 章 · 第 4 段',loc:anchor({book:{id:'tides'},chapter:1},3)};
const prior={id,w:'boats',z:'船',time:10,updated:20,edited:true,...first};
const combined=withExamples(prior,[next,first,next]);

test('Legacy notes and richer notes survive a JSON round trip',()=>{
 const before=mergeNotes(new Map(),{notebook:[prior]},new Map());
 assert.equal(examples(before.get(id)).length,1);
 const prefs=JSON.parse(JSON.stringify({notebook:[{...combined,updated:30}]}));
 const after=mergeNotes(before,prefs,new Map());
 assert.deepEqual(examples(after.get(id)),[example(next),example(first)]);
 assert.equal(after.get(id).edited,true);
 assert.deepEqual(mergeNotes(after,{notebook:[prior]},new Map()),after);
 const old={id:'boats',w:'boats',z:'船',time:1,updated:1};
 assert.ok(mergeNotes(new Map(),{notebook:[old]},new Map()).has('boats'))
});
test('Identical text in different books remains distinct, and chapter filtering stays within a book',()=>{
 assert.equal(sameExample(next,{...next}),true);
 assert.equal(sameExample(next,{...next,loc:{...next.loc,book:'other'}}),false);
 assert.equal(sourceGroup(next),sourceGroup({...next,loc:{...next.loc,chapter:4}}));
 assert.equal(example({...first,loc:{article:'x',para:-1}}).loc,null)
});
test('Anchor lookup requires matching text and the exact paragraph',()=>{
 const rows=['Opening','Before','A long walk.',next.e,'Afterwards.'];
 assert.equal(excerpt(next,rows)[1],next.e);
 assert.equal(excerpt({...next,e:'Different text.'},rows),null);
 assert.equal(excerpt({...next,loc:{...next.loc,para:0}},rows),null);
 assert.equal(excerpt(next,[]),null)
});
test('Cloze alternates real sentences, honours filters and never masks substrings',()=>{
 assert.equal(chooseGap(combined,0).e,next.e);
 assert.equal(chooseGap(combined,1).e,first.e);
 assert.equal(chooseGap(combined,3,[next]).e,next.e);
 assert.equal(gapParts('rain','The train was late.'),null);
 assert.equal(gapParts('late','Late!'),null);
 assert.equal(gapParts('go','They went home.'),null);
 assert.deepEqual(gapParts('boats','Boats pull other boats.'),['','Boats',' pull other ','boats','.']);
 assert.equal(hideInLabel('Boats in spring','boats').toLowerCase().includes('boats'),false)
});
test('Typing equivalent apostrophes, hyphens, accents and case is accepted',()=>{
 assert.equal(normalizeAnswer('  DIDN’T '),normalizeAnswer("didn't"));
 assert.equal(normalizeAnswer('well‑known'),normalizeAnswer('well-known'));
 assert.equal(normalizeAnswer('cafe\u0301'),normalizeAnswer('CAFÉ'));
 assert.equal(gapParts("didn't",'He didn’t take it.')[1],'didn’t');
 assert.equal(gapParts('well-known','It is well‑known.')[1],'well‑known')
});
test('Cloze attempts share the vocabulary review schedule',()=>{
 const stats=infer([{w:id,kind:'cloze',ok:false,t:100}]).stats;
 const fresh={id:'@sails'};
 assert.deepEqual(reviewQueue([combined,fresh],stats,101),[fresh,combined]);
 assert.deepEqual(reviewQueue([fresh,combined],stats,stats.get(id).due),[combined,fresh])
});
test('Every starter example can be used in the trial exercise',()=>{
 const cards=JSON.parse(readFileSync(new URL('../App/ui/starter.json',import.meta.url)));
 for(const v of cards)assert.ok(gapParts(v.w,v.e),v.w)
});
test('Reading preferences are limited to supported values',()=>{
 assert.deepEqual(preferences({tone:'night',font:'sans',size:22,spacing:'2.3',marks:false}),
   {tone:'night',font:'sans',size:22,spacing:2.3,marks:false});
 assert.deepEqual(preferences({tone:'toString',font:'url()',size:99,spacing:0,marks:3}),preferences(null))
});

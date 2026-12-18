import test from 'node:test';
import assert from 'node:assert/strict';
import {textCandidate,combine,signature} from '../src/engine/normalizer.js';
import {requestAnswer} from '../src/providers/deepseek.js';
import {describe} from '../src/diagnostics/format.js';
const text='Which planet is closest to the Sun?\nMercury\nVenus\nEarth\nNext\n01:13';
test('visible text fallback requires review',()=>{const q=textCandidate(text);assert.equal(q.kind,'unknown');assert.deepEqual(q.options,['Mercury','Venus','Earth']);assert.equal(q.looksQuestion,false);});
test('ordinary text is not treated as a question',()=>assert.equal(textCandidate('Welcome\nRead this page\nNews'),null));
test('select best candidate across frames and report diagnostics',()=>{const a={kind:'single',question:'Which?',options:['A','B'],score:50};const b={...a,score:90};const r=combine([{frameId:0,result:{text,diagnostics:{iframes:1},candidates:[a]}},{frameId:1,result:{text:'Nested',diagnostics:{shadowRoots:1},candidates:[b]}}]);assert.equal(r.frames,2);assert.equal(r.candidate.score,90);assert.equal(r.diagnostics.shadowRoots,1);assert.match(describe(r),/Фреймов прочитано: 2/);assert.equal(signature(a),signature(b));});
test('DeepSeek provider parses mock JSON response',async()=>{const old=globalThis.fetch;try{globalThis.fetch=async(url,init)=>{assert.match(url,/api.deepseek.com/);assert.equal(JSON.parse(init.body).model,'deepseek-flash');return {ok:true,json:async()=>({choices:[{message:{content:'{"answer":"sample","indices":[]}'}}],usage:{total_tokens:12}})};};const {out,usage}=await requestAnswer({key:'mock',model:'deepseek-flash'},{kind:'text',question:'Training',options:[]},new AbortController().signal);assert.equal(out.answer,'sample');assert.equal(usage.total_tokens,12);}finally{globalThis.fetch=old;}});
test('DeepSeek provider reports HTTP failure',async()=>{const old=globalThis.fetch;try{globalThis.fetch=async()=>({ok:false,status:401,json:async()=>({})});await assert.rejects(requestAnswer({key:'mock',model:'deepseek-flash'},{},new AbortController().signal),/401/);}finally{globalThis.fetch=old;}});
test('keep separate question groups and deduplicate readers',()=>{
  const a={kind:'single',question:'1. Which number is even?',options:['One','Two'],score:90,top:-220,bottom:40,viewport:800,looksQuestion:true};
  const b={...a,question:'2. Which number is odd?',top:70,bottom:300};
  const c={...a,question:'3. Which number is prime?',top:900,bottom:1120};
  const r=combine([{frameId:0,result:{candidates:[a,{...a,score:75},b,c]}}]);
  assert.equal(r.candidates.length,3);assert.equal(r.candidate.question,b.question);assert.equal(r.candidates[2].question,c.question);
});

import {eligibleQuestions,nextQuestion,validateAnswer} from '../src/engine/queue.js';
test('automatic queue includes all independent questions, deduplicates and skips unreviewed fallback',()=>{
 const a={kind:'single',question:'First?',options:['A','B'],looksQuestion:true};
 const b={...a,question:'Second?'};
 const c={...a,question:'Third?',looksQuestion:false};
 const questions=eligibleQuestions([a,b,a,c]);assert.equal(questions.length,2);
 const cache=new Map();assert.equal(nextQuestion(questions,cache).question,'First?');
 cache.set(signature(a),{indices:[1]});assert.equal(nextQuestion(questions,cache).question,'Second?');
 cache.set(signature(b),{indices:[2]});assert.equal(nextQuestion(questions,cache),null);
});
test('queue validates recommendation indices and text before caching',()=>{
 const q={kind:'single',question:'Question?',options:['A','B']};
 assert.deepEqual(validateAnswer({indices:[2]},q),{indices:[2]});
 for(const ids of [[3],[1,2],[],['1']])assert.throws(()=>validateAnswer({indices:ids},q));
 assert.throws(()=>validateAnswer({answer:''},{kind:'text'}));
 assert.equal(validateAnswer({answer:'Example'},{kind:'text'}).answer,'Example');
});

import {crossCheck} from '../src/engine/answer-check.js';
test('answer consistency preserves mathematical signs and flags disagreement',()=>{
 const q={kind:'single',question:'Чему равна производная cos²3x?',options:['-3sin3x*cos3x','6cos3x*sin3x','-6cos3x*sin3x']};
 const wrong={indices:[2],selectedOptions:[q.options[1]],explanation:'2cos3x·(-sin3x)·3 = −6cos3x·sin3x.',uncertain:false};
 assert.equal(crossCheck(wrong,q).uncertain,true);
 assert.match(crossCheck(wrong,q).checkWarning,/Итог вычисления/);
 assert.equal(crossCheck({...wrong,indices:[3],selectedOptions:[q.options[2]]},q).uncertain,false);
 assert.equal(crossCheck({...wrong,selectedOptions:[q.options[2]],explanation:''},q).uncertain,true);
 assert.equal(crossCheck({indices:[3]},q).uncertain,true);
});

test('recover invalid indices only from unique exact option text, mark uncertain',()=>{
 const q={kind:'single',question:'Which?',options:['A','B','C']};
 const bad={indices:[9],selectedOptions:['B'],uncertain:false};
 const fixed=crossCheck(bad,q);assert.deepEqual(fixed.indices,[2]);assert.equal(fixed.uncertain,true);assert.match(fixed.checkWarning,/восстановлены/);
 assert.deepEqual(crossCheck({...bad,selectedOptions:['Missing']},q).indices,[9]);
 assert.deepEqual(crossCheck(bad,{...q,options:['B','B','C']}).indices,[9]);
});

import assert from 'node:assert/strict';
import {signature} from '../src/engine/normalizer.js';
// A mock Chrome API and DOM exercise the actual side-panel controller, with no paid requests.
const nodes=new Map();
const node=id=>{
 if(!nodes.has(id))nodes.set(id,{value:'',checked:['watch','highlight','followScroll','auto'].includes(id),hidden:id==='result',textContent:'',dataset:{},classList:{toggle(){}},replaceChildren(...items){this.items=items;}});
 return nodes.get(id);
};
globalThis.document={getElementById:node,createElement:()=>({})};
const listeners=[];const event=()=>({addListener(fn){listeners.push(fn);}});
const questions=[1,2,3,4].map(i=>({kind:'single',question:`Practice question ${i}?`,options:['One','Two'],looksQuestion:true,score:90,top:i*100,bottom:i*100+80,viewport:800}));
const tab={id:1,url:'https://example.test/practice'};
const paints=[];const calls=[];
globalThis.chrome={tabs:{query:async()=>[tab],onActivated:event(),onUpdated:event()},windows:{getCurrent:async()=>({id:1})},runtime:{onMessage:event()},storage:{local:{get:async()=>({key:'mock',model:'deepseek-flash'})}},scripting:{executeScript:async args=>{if(args.func){paints.push(args.args[0]);return [{result:{marked:args.args[0].length}}];}return args.files[0].includes('snapshot')?[{frameId:0,result:{candidates:questions,text:'Practice'}}]:[];}}};
globalThis.fetch=async (url,init)=>{const q=JSON.parse(JSON.parse(init.body).messages[1].content);calls.push(q.question);return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({indices:[2],selectedOptions:["Two"],uncertain:q.question===questions[1].question})}}]})};};
// Shorten polling for test execution. Keep request timeouts intact.
const interval=globalThis.setInterval;globalThis.setInterval=(fn,ms)=>interval(fn,Math.min(ms,50)).unref();
await import('../src/sidepanel/controller.js');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(predicate){for(let i=0;i<100;i++){if(predicate())return;await sleep(25);}throw Error('Timed out');}
await until(()=>node('connection').textContent.includes('найдено вопросов'));
assert.equal(node('auto').checked,true);
// Default-on mode starts the queue without a manual checkbox click.
await until(()=>paints.some(records=>records.length===4));
assert.deepEqual(calls,questions.map(q=>q.question));
assert.ok(paints.some(records=>records.length===4&&questions.every(q=>records.some(r=>r.signature===signature(q)))));
assert.ok(paints.some(records=>records.length===4&&records.some(r=>r.signature===signature(questions[1])&&r.uncertain===true)&&records.some(r=>r.signature===signature(questions[0])&&r.uncertain===false)));
await sleep(200);assert.equal(calls.length,4);
node('auto').checked=false;await node('auto').onchange();
assert.equal(node('batchStatus').textContent,'Автоматический анализ выключен.');
// Invalid answer format: retry once, skip only that question, then continue.
questions.push({...questions[0],question:'Invalid format?',top:500,bottom:580},{...questions[0],question:'After invalid format?',top:600,bottom:680});
globalThis.fetch=async (url,init)=>{const q=JSON.parse(JSON.parse(init.body).messages[1].content);calls.push(q.question);return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({indices:[q.question==='Invalid format?'?99:2],selectedOptions:q.question==='Invalid format?'?['nonexistent']:['Two']})}}]})};};
node('auto').checked=true;await node('auto').onchange();await until(()=>paints.some(records=>records.some(r=>r.signature===signature(questions[5]))));
assert.equal(calls.filter(s=>s==='Invalid format?').length,2);assert.equal(calls.filter(s=>s==='After invalid format?').length,1);assert.equal(node('auto').checked,true);
await until(()=>node('batchStatus').textContent.includes('пропущено: 1'));
node('auto').checked=false;await node('auto').onchange();
// New questions with API errors stop the queue rather than repeating paid requests.
questions.push({...questions[0],question:'New question?'});
globalThis.fetch=async()=>{calls.push('failed');return {ok:false,status:429,json:async()=>({})};};
node('auto').checked=true;await node('auto').onchange();await until(()=>!node('auto').checked);
await sleep(150);assert.equal(calls.filter(s=>s==='failed').length,1);assert.match(node('status').textContent,/429/);
console.log('PASS controller: default-on startup, all four requests and highlights without navigation; cache and API failure stop');

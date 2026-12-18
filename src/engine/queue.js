import {signature,cleanCandidate} from './normalizer.js';

// Only structured question candidates, never a raw page snapshot.
export function eligibleQuestions(candidates){
  const unique=new Map();
  for(const c of candidates){
    if(!c.looksQuestion||!c.question||!['single','multiple','text'].includes(c.kind))continue;
    if(c.kind!=='text'&&c.options.length<2)continue;
    const q=cleanCandidate(c);unique.set(signature(q),q);
  }
  return [...unique.values()];
}
export function nextQuestion(questions,completed){
  return questions.find(q=>!completed.has(signature(q)))||null;
}
function invalid(message){return Object.assign(new Error(message),{code:"INVALID_ANSWER"});}
export function validateAnswer(out,q){
  if(!out||typeof out!=='object')throw invalid('Некорректный ответ модели.');
  if(q.kind==='single'||q.kind==='multiple'){
    const ids=out.indices;
    if(!Array.isArray(ids)||!ids.length||!ids.every(i=>Number.isInteger(i)&&i>=1&&i<=q.options.length)|| (q.kind==='single'&&new Set(ids).size!==1))throw invalid('Модель вернула недопустимые номера вариантов.');
  }else if(!String(out.answer||'').trim())throw invalid('Модель вернула пустой ответ.');
  return out;
}

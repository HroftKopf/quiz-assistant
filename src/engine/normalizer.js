export const signature=q=>JSON.stringify([q.kind,q.question,q.options]);
export const cleanCandidate=c=>({kind:c.kind,question:c.question,options:c.options});
const normalize=s=>String(s||'').replace(/\s+/g,' ').trim();
const isQuestion=s=>/[?？]|_{2,}|\.{3,}|…|укажите|выберите|назовите|определите/i.test(s);
const skip=s=>/^(?:next|back|continue|submit|finish|skip|далее|назад|ответить|пропустить вопрос|отправить|\d{1,2}:\d{2})$/i.test(s)||/©|all rights reserved|все права защищены/i.test(s);
export function textCandidate(text){
  const lines=String(text||'').split('\n').map(normalize).filter(s=>s&&!skip(s));
  for(let i=0;i<lines.length;i++){
    if(!isQuestion(lines[i])||lines[i].length>1200)continue;
    const opts=[];
    for(let j=i+1;j<lines.length&&opts.length<12;j++){
      const s=lines[j];if(isQuestion(s)||s.length>250||/^(?:you will|choose the|select the|выберите|укажите)/i.test(s))break;
      if(!opts.includes(s))opts.push(s);
    }
    if(opts.length>=2)return {kind:'unknown',question:lines[i],options:opts,score:30,source:'visible text (review)',looksQuestion:false};
  }
  return null;
}
// Keep independent question groups, collapse alternate readers of the same block.
const canonical=s=>normalize(s).toLowerCase();
const optionKey=c=>JSON.stringify(c.options.map(canonical));
export function uniqueCandidates(raw){
  const ordered=[...raw].sort((a,b)=>b.score-a.score), result=[];
  for(const c of ordered){
    const duplicate=result.some(x=>{
      if(x.frameId!==c.frameId || x.kind!==c.kind || optionKey(x)!==optionKey(c))return false;
      const a=canonical(x.question),b=canonical(c.question);
      return a===b || (Number.isFinite(x.top)&&Number.isFinite(c.top)&&Math.abs(x.top-c.top)<45&&(a.includes(b)||b.includes(a)));
    });
    if(!duplicate)result.push(c);
  }
  return result.sort((a,b)=>(a.frameId||0)-(b.frameId||0)||(a.top??0)-(b.top??0));
}
export function viewportCandidate(candidates){
  const visible=candidates.filter(c=>Number.isFinite(c.top)&&c.bottom>0&&c.top<c.viewport);
  const full=visible.filter(c=>c.top>=0&&c.looksQuestion);
  if(full.length)return full[0];
  if(visible.length)return visible[0];
  return [...candidates].sort((a,b)=>b.score-a.score)[0]||null;
}
export function combine(results){
  const snapshots=results.filter(x=>x.result).map(x=>({...x.result,frameId:x.frameId}));
  const raw=snapshots.flatMap(s=>(s.candidates||[]).map(c=>({...c,frameId:s.frameId}))).filter(c=>c.question&&Array.isArray(c.options));
  const candidates=uniqueCandidates(raw);
  const text=snapshots.map(s=>s.text||'').filter(Boolean).join('\n\n').slice(0,10000);
  if(!candidates.length){const fallback=textCandidate(text);if(fallback)candidates.push(fallback);}
  return {candidate:viewportCandidate(candidates),candidates,selection:snapshots.find(s=>s.selection)?.selection,text,frames:snapshots.length,diagnostics:{characters:text.length,iframes:snapshots.reduce((n,s)=>n+(s.diagnostics?.iframes||0),0),shadowRoots:snapshots.reduce((n,s)=>n+(s.diagnostics?.shadowRoots||0),0),canvas:snapshots.reduce((n,s)=>n+(s.diagnostics?.canvas||0),0),candidates:candidates.length}};
}

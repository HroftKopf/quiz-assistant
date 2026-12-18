// Cross-check the selected IDs against independently reported option text.
// A mismatch is not evidence that either answer is correct: flag the mark as uncertain.
const normalize = s => String(s ?? '').normalize('NFC').replace(/[−–]/g,'-').replace(/\s+/g,' ').trim();
const formula = s => normalize(s).replace(/[·×⋅]/g,'*').replace(/\s+/g,'').replace(/[.;。]+$/,'');
export function crossCheck(out,q) {
  if(!out || typeof out !== 'object' || !['single','multiple'].includes(q.kind)) return out;
  const valid=ids=>Array.isArray(ids)&&ids.length>0&&ids.every(i=>Number.isInteger(i)&&i>=1&&i<=q.options.length)&&(q.kind!=='single'||new Set(ids).size===1);
  let ids=out.indices;
  if(!valid(ids)){
    // Recover only from unambiguous exact option text, never from a guessed index.
    const texts=out.selectedOptions;
    if(!Array.isArray(texts)||!texts.length||texts.some(s=>typeof s!=='string'))return out;
    const matches=texts.map(s=>q.options.map((o,i)=>normalize(o)===normalize(s)?i+1:0).filter(Boolean));
    if(matches.some(m=>m.length!==1))return out;
    ids=matches.map(m=>m[0]);
    if(!valid(ids))return out;
    out={...out,indices:ids,uncertain:true,checkWarning:'Некорректные номера восстановлены по точному тексту вариантов.'};
  }
  const chosen=[...new Set(ids)].sort((a,b)=>a-b).map(i=>normalize(q.options[i-1]));
  const warnings=out.checkWarning?[out.checkWarning]:[];
  if(!Array.isArray(out.selectedOptions)||out.selectedOptions.length!==chosen.length||
    out.selectedOptions.some(s=>typeof s!=='string')||
    JSON.stringify(out.selectedOptions.map(normalize).sort())!==JSON.stringify([...chosen].sort())) warnings.push('Номера вариантов не подтверждены их точным текстом.');
  // Only flag a final formula when it matches exactly one listed option, including its sign.
  // Do not guess equivalence of arbitrary mathematical expressions.
  if(q.kind==='single' && /(?:производн|дифференц|derivative|differentiat|вычисл|calculate)/i.test(q.question)) {
    const eq=String(out.explanation||'').split('=').at(-1);
    if(String(out.explanation||'').includes('=') && eq){
      const final=formula(eq);const matches=q.options.map((s,i)=>formula(s)===final?i+1:0).filter(Boolean);
      if(matches.length===1 && matches[0]!==ids[0])warnings.push('Итог вычисления совпадает с другим вариантом.');
    }
  }
  if(warnings.length)return {...out,uncertain:true,checkWarning:warnings.join(' ')};
  return out;
}

// Runs in the page's isolated world. Never reads input values or cookies.
globalThis.__qaLegacy = (() => {
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const visible = el => {
    if (!el || !el.getClientRects().length) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none';
  };
  const txt = el => norm(globalThis.__qaMathText(el));
  const type = el => el.getAttribute('role') || el.type || (el.tagName === 'TEXTAREA' ? 'text' : '');
  const label = el => {
    const linked = [...(el.labels || [])].map(txt).filter(Boolean).join(' ');
    const aria = (el.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => txt(document.getElementById(id))).filter(Boolean).join(' ');
    return linked || aria || norm(el.getAttribute('aria-label')) || txt(el.closest('label')) || txt(el) || txt(el.parentElement) || txt(el.parentElement?.parentElement);
  };
  const optionElement = (el, option) => {
    const candidates=[...(el.labels || []),el.closest('label'),el,el.parentElement,el.parentElement?.parentElement];
    return candidates.find(e=>e&&visible(e)&&txt(e)===option) || (visible(el)?el:null);
  };
  const raw = [...document.querySelectorAll('input[type=radio],input[type=checkbox],[role=radio],[role=checkbox],textarea,input[type=text],input:not([type]),[role=textbox]')];
  const controls = raw.filter(el => !(el.matches('[role=radio],[role=checkbox]') && el.querySelector('input[type=radio],input[type=checkbox]')) && (visible(el) || (['radio','checkbox'].includes(type(el)) && (Array.from(el.labels || []).some(visible) || visible(el.parentElement)))) && !el.disabled && !el.readOnly && !el.closest('header,nav,footer,[role=navigation]') && !/поиск|search|email|логин|login/i.test((el.placeholder || '')+' '+(el.name || '')+' '+(el.getAttribute('aria-label')||'')));
  const roots = new Map();
  const nav = /^(назад|далее|ответить|пропустить вопрос|следующий вопрос|предыдущий вопрос|завершить тест|сохранить ответ|введите текст|введите ответ|отправить|next|back|previous|submit|answer|skip|continue|finish|enter answer|enter text|next question|check answer|type your answer|your answer|\$)$/i;
  for (const control of controls) {
    const t = type(control), kind = t === 'radio' ? 'single' : t === 'checkbox' ? 'multiple' : 'text';
    let root = control.parentElement;
    for (let depth=0; root && depth<12 && root!==document.body; depth++,root=root.parentElement) {
      if (root.matches('header,nav,footer,[role=navigation]')) break;
      const inside = controls.filter(c => root.contains(c));
      const group = inside.filter(c => kind==='single' ? type(c)==='radio' : kind==='multiple' ? type(c)==='checkbox' : !['radio','checkbox'].includes(type(c)));
      if (inside.length!==group.length || group.length>(kind==='text'?1:30)) continue;
      if(kind==='single' && new Set(group.map(c=>c.name||'')).size>1)continue;
      if (kind!=='text' && group.length<2) continue;
      const opts = kind==='text'?[]:group.map(label);
      if (opts.some(o=>!o || o.length>1000) || new Set(opts).size!==opts.length) continue;
      const buttonTexts=[...root.querySelectorAll('button,[role=button]')].map(txt).filter(x=>nav.test(x));
      const lines=globalThis.__qaMathText(root).split(/\n+/).map(norm).filter(x=>x && !nav.test(x) && !buttonTexts.includes(x) && x!==buttonTexts.join('') && x!==buttonTexts.join(' '));
      const qlines=lines.filter(x=>!opts.includes(x));
      let question=qlines.join('\n');
      // Some component libraries put options on the same line.
      if(opts.length>1 && opts.every(opt=>question.includes(opt))) { for(const opt of opts) question=question.replace(opt,' '); }
      const rawQuestion=question.split('\n').map(norm).filter(x=>x&&!nav.test(x)).join('\n');
      question=globalThis.__qaQuestionText.clean(rawQuestion);
      if(question.length<8 || question.length>2200) continue;
      const r=root.getBoundingClientRect();
      const inView=r.bottom>0 && r.top<innerHeight && r.right>0 && r.left<innerWidth;
      const looksQuestion=kind==='text'?(globalThis.__qaQuestionText.looks(question)||(/(?:введите|type|enter|write|check|show|list|give|укажите|напишите|назовите|впишите|вычислите|найдите)\b/i.test(question)&&buttonTexts.some(t=>/^(?:check answer|ответить|submit|answer|отправить)$/i.test(t)))||(/(?:это|is|are)\s*[:：]$/iu.test(question)&&buttonTexts.some(t=>/^(?:check answer|ответить|submit|answer|отправить)$/i.test(t)))):globalThis.__qaQuestionText.structuredLooks(question,rawQuestion);
      const score=(kind==='text'?24:45)+Math.min(opts.length,10)*3+(looksQuestion?20:0)+(inView?10:0)-depth*2-Math.max(0,question.length-350)/50;
      const key=group[0];
      const old=roots.get(key);
      if(!old || old.score<score) roots.set(key,{kind,question,options:opts,score,looksQuestion,top:r.top,bottom:r.bottom,viewport:innerHeight,textField:kind==='text'?control:null,elements:kind==='text'?[]:group.map((el,i)=>optionElement(el,opts[i]))});
    }
  }
  const candidates=[...roots.values()].sort((a,b)=>a.top-b.top);
  const best=[...candidates].sort((a,b)=>b.score-a.score)[0];
  const selection=(window.getSelection()?.toString()||'').split(/\n+/).map(norm).filter(Boolean).join('\n');
  return {candidates,candidate:best||null,selection:selection.slice(0,8000)};
})();

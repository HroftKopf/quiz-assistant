// Isolated world: local read-only snapshot of rendered page content.
(() => {
  const norm = s => String(s || '').replace(/\s+/g,' ').trim();
  const hidden = 'script,style,noscript,template,header,footer,nav,[role=navigation],[aria-hidden=true],input,textarea,select,[contenteditable=true]';
  const rendered = el => {
    if (!el || el.closest(hidden) || !el.getClientRects().length) return false;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return s.visibility === 'visible' && s.display !== 'none' && s.opacity !== '0' && r.width>0 && r.height>0;
  };
  const visible = el => { if(!rendered(el))return false; const r=el.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth; };
  const roots = [document];
  let visited=0;
  for (let i=0;i<roots.length && i<64;i++) {
    for (const el of roots[i].querySelectorAll('*')) {
      if(++visited>18000) break;
      if(el.shadowRoot) roots.push(el.shadowRoot);
    }
  }
  const text = el => norm(globalThis.__qaMathText(el));
  const nav = /^(next|previous|back|continue|submit|finish|skip|далее|назад|ответить|пропустить вопрос|завершить|отправить)$/i;
  const qlike = globalThis.__qaQuestionText.structuredLooks;
  const candidates=[];
  const excluded = el => el.closest('a,nav,header,footer,[role=navigation],form[role=search]');
  for (const root of roots) {
    let n=0;
    for(const parent of root.querySelectorAll('div,ul,ol,fieldset,section,[role=radiogroup],[role=group]')) {
      if(++n>8000) break;
      if(!rendered(parent)||excluded(parent))continue;
      const kids=[...parent.children].filter(rendered);
      if(kids.length<2||kids.length>20)continue;
      // Match repeated visible rows, even if they have no native inputs.
      const options=kids.map(text);
      if(options.some(s=>!s||s.length>350||nav.test(s))||new Set(options).size!==options.length)continue;
      const structural=kids.every(el=>el.tagName===kids[0].tagName);
      const semantic=kids.every(el=>el.matches('button,label,[role=radio],[role=checkbox],[role=option]')||el.querySelector('input[type=radio],input[type=checkbox],[role=radio],[role=checkbox]'));
      const classes=kids.map(el=>[...el.classList].filter(x=>!/(selected|active|checked|focus)/i.test(x)).sort().join(' '));
      const repeated=structural && classes[0] && classes.every(s=>s===classes[0]);
      if(!semantic&&!repeated)continue;
      const r=kids[0].getBoundingClientRect();
      if(!semantic && !kids.every(el=>{const a=el.getBoundingClientRect();return Math.abs(a.width-r.width)<Math.max(20,r.width*.2)&&Math.abs(a.height-r.height)<Math.max(20,r.height*.5);}))continue;
      let block=parent, question='', rawQuestion='', questionBlock=parent;
      for(let d=0;block&&d<5;d++,block=block.parentElement){
        const parts=[], rawParts=[];
        for(const node of block.childNodes){
          if(node.nodeType===Node.TEXT_NODE){if(norm(node.textContent)){parts.push(norm(node.textContent));rawParts.push(norm(node.textContent));}continue;}
          if(node.nodeType!==Node.ELEMENT_NODE||node===parent||node.contains(parent)||!rendered(node))continue;
          const raw=globalThis.__qaMathText(node);rawParts.push(raw);
          const s=norm(globalThis.__qaQuestionText.clean(raw)); if(s&&!nav.test(s)&&!options.includes(s)&&s.length<=1600)parts.push(s);
        }
        if(parts.length){question=parts.join(' ');rawQuestion=rawParts.join('\n');questionBlock=block;if(qlike(question,rawQuestion))break;}
      }
      if(!question||!qlike(question,rawQuestion)||question.length>1600)continue;
      const multiple=kids.some(el=>el.matches('[role=checkbox]')||el.querySelector('input[type=checkbox],[role=checkbox]')) || /несколько|multiple|select all|choose all|укажите \d+ варианта/i.test(question);
      const bounds=questionBlock.getBoundingClientRect();
      candidates.push({kind:multiple?'multiple':'single',question,options,looksQuestion:true,score:semantic?91:72,source:semantic?'semantic DOM':'repeated rows',top:bounds.top,bottom:bounds.bottom,viewport:innerHeight,elements:kids});
    }
  }
  globalThis.__qaDom={candidates,roots,visible,hidden,norm};
})();

// Read explicitly labelled practice cards, including command entry and button choices.
// Never read answer values, hidden content, solution panels or submit controls.
(() => {
  const {roots,norm}=globalThis.__qaDom;
  const marker=/^task\s+(\d+)\s+of\s+(\d+)(?:\s+(type your answer|choose one|choose all|click the line|true or false))?$/i;
  const mode=/^(type your answer|choose one|choose all|click the line|true or false)$/i;
  const ignore=/^(?:check answer|show answer|hide answer|your answer|report a problem|next|back|continue|start over|submit|\$)$/i;
  const rendered=el=>!!el?.getClientRects().length&&getComputedStyle(el).visibility==='visible'&&getComputedStyle(el).opacity!=='0'&&!el.closest('[hidden],[aria-hidden=true],details:not([open]),header,nav,footer');
  const text=el=>norm(globalThis.__qaMathText(el));
  const candidates=[], blocks=[];
  const isSolution=el=>!!el.closest('details,[data-answer],[data-solution],[class*="solution" i],[class*="feedback" i],[class*="explanation" i]');
  for(const root of roots){
    const found=new Set();
    for(const el of root.querySelectorAll('span,div,p,small,strong,li')){
      if(!rendered(el)||isSolution(el))continue;
      const m=text(el).match(marker);if(!m||Number(m[1])>Number(m[2]))continue;
      // Reject markers encompassing a complete card, not just its task label.
      if([...el.children].some(c=>marker.test(text(c))))continue;
      let card=el.parentElement;
      for(let d=0;card&&d<8;d++,card=card.parentElement){
        if(card===document.body||card.matches('main,header,nav,footer'))break;
        if(found.has(card))break;
        const headings=[...card.querySelectorAll('h2,h3,h4,h5,[role=heading]')].filter(n=>rendered(n)&&!isSolution(n));
        if(headings.length>1)break;
        if(headings.length!==1)continue;
        const heading=headings[0];
        if(!text(heading))continue;
        const labels=[...card.querySelectorAll('span,small,p,div')].filter(n=>rendered(n)&&!isSolution(n)&&mode.test(text(n)));
        const hint=(m[3]||labels.map(text)[0]||'').toLowerCase();
        if(!hint)continue;
        let kind=hint==='type your answer'?'text':hint==='choose all'?'multiple':'single';
        const fields=[...card.querySelectorAll('input:not([type]),input[type=text],textarea,[role=textbox]')].filter(n=>rendered(n)&&!isSolution(n)&&!n.disabled&&!n.readOnly);
        let elements=[];
        if(kind==='text'){if(fields.length!==1)continue;}
        else{
          const selector='button,[role=button],[role=radio],[role=checkbox],[role=option]';
          elements=[...card.querySelectorAll(selector)].filter(n=>rendered(n)&&!isSolution(n)&&!n.disabled&&!ignore.test(text(n))&&text(n)&&!n.closest('a'));
          elements=elements.filter(n=>!elements.some(p=>p!==n&&p.contains(n)));
          if(hint==='click the line'){
            // Some labs expose code lines as interactive divs rather than buttons.
            if(elements.length<2)elements=[...card.querySelectorAll('[data-line],[tabindex="0"]')].filter(n=>rendered(n)&&!isSolution(n)&&text(n)&&!ignore.test(text(n)));
          }
          if(elements.length<2||elements.length>40)continue;
        }
        const options=elements.map(text);
        if(hint==='true or false'&&(options.length!==2||!options.some(x=>/^true$/i.test(x))||!options.some(x=>/^false$/i.test(x))))continue;
        if(options.some(s=>!s||s.length>1000))continue;
        // Preserve code/logs shown alongside the question, excluding selectable lines and feedback.
        const snippets=[...card.querySelectorAll('pre')].filter(n=>rendered(n)&&!isSolution(n)&&!elements.some(e=>n.contains(e)||e.contains(n))).map(n=>n.innerText.trim()).filter(Boolean);
        const question=[text(heading),...snippets].join('\n\n');
        if(question.length>12000)continue;
        const r=card.getBoundingClientRect();
        candidates.push({kind,question,options,looksQuestion:true,score:150,source:'labelled practice card',top:r.top,bottom:r.bottom,viewport:innerHeight,elements,textField:kind==='text'?fields[0]:null});
        blocks.push(card);found.add(card);break;
      }
    }
  }
  globalThis.__qaTaskCards={candidates,blocks};
})();

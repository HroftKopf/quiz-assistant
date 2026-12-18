// Executed in the extension's isolated world. No click, input or submit events.
// Recommendations are matched against an exact local question + ordered options.
export function paintRecommendations(records, generation=0){
  const marker='data-qa-recommendation-v06';
  const old=globalThis.__qaPaintState;
  if(old&&generation<old.generation)return {marked:0,stale:true};
  const state=old||{nodes:new Set(),styles:new Map(),timer:0,generation:0};
  globalThis.__qaPaintState=state;state.generation=generation;
  clearTimeout(state.timer);
  const normalize=s=>String(s||'').replace(/\s+/g,' ').trim();
  const desired=new Map(), answers=new Map();
  state.badges??=new Map();
  const list=Array.isArray(records)?records:[];
  for(const record of list){
    const matches=(globalThis.__qaHighlightTargets||[]).filter(t=>t.signature===record.signature).sort((a,b)=>b.score-a.score);
    if(typeof record.answer==='string'&&record.answer.trim()){
      const target=matches.find(t=>t.textField?.isConnected&&t.textField.getClientRects().length&&!t.textField.disabled&&!t.textField.readOnly&&t.textField.matches('input:not([type]),input[type=text],textarea,[role=textbox]'));
      if(target){const el=target.textField;const color=record.uncertain?'uncertain':'yes';desired.set(el,color);answers.set(el,{text:record.answer.trim().slice(0,2000),color});}
      continue;
    }
    if(!Array.isArray(record.indices)||!record.indices.length)continue;
    // If two readers find the same question, use the best available mapping.
    const findElement=(target,i)=>{
      const el=target.elements[i-1];if(!el?.isConnected)return null;
      const expected=normalize(target.options[i-1]);
      const native=el.matches('input[type=radio],input[type=checkbox]');
      const alternatives=native?[...(el.labels||[]),el.closest('label'),el.parentElement,el]:[el];
      for(const node of alternatives){
        if(!node?.isConnected||!node.getClientRects().length)continue;
        const rect=node.getBoundingClientRect();const style=getComputedStyle(node);
        if(!rect.width||!rect.height||style.visibility==='hidden'||style.opacity==='0')continue;
        const current=normalize(globalThis.__qaMathText?.(node)??node.innerText??node.textContent??'');
        if(current===expected||normalize(node.getAttribute('aria-label'))===expected)return node;
        if(node===el&&native){
          const labels=[...(el.labels||[]),el.closest('label'),el.parentElement].filter(Boolean);
          if(labels.some(n=>normalize(globalThis.__qaMathText?.(n)??n.innerText??n.textContent)===expected))return node;
        }
      }
      return null;
    };
    for(const target of matches){
      const nodes=record.indices.map(i=>Number.isInteger(i)&&i>=1&&i<=target.elements.length?findElement(target,i):null);
      if(nodes.every(Boolean)){for(const node of nodes){const color=record.uncertain===true||desired.get(node)==='uncertain'?'uncertain':'yes';desired.set(node,color);}break;}
    }
  }
  for(const el of state.nodes)if(!desired.has(el))el.removeAttribute(marker);
  const roots=new Set();
  for(const [el,color] of desired){
    const root=el.getRootNode();roots.add(root);
    if(!state.styles.get(root)?.isConnected){
      const style=document.createElement('style');
      style.textContent=`[${marker}="yes"] { outline: 3px solid #16a34a !important; outline-offset: 3px !important; background-color: rgba(34,197,94,.12) !important; } [${marker}="uncertain"] { outline: 3px solid #f59e0b !important; outline-offset: 3px !important; background-color: rgba(245,158,11,.16) !important; }`;
      (root===document?(document.head||document.documentElement):root).appendChild(style);
      state.styles.set(root,style);
    }
    if(el.getAttribute(marker)!==color)el.setAttribute(marker,color);
  }
  for(const [root,style] of state.styles)if(!roots.has(root)){style.remove();state.styles.delete(root);}
  for(const [el,badge] of state.badges)if(!answers.has(el)||!badge.host.isConnected){badge.host.remove();state.badges.delete(el);}
  for(const [el,answer] of answers){
    let badge=state.badges.get(el);
    if(!badge){
      const host=document.createElement('div');host.setAttribute('data-qa-text-hint','');host.setAttribute('aria-hidden','true');
      const shadow=host.attachShadow({mode:'closed'});const label=document.createElement('div');
      label.style.cssText='font: 13px/1.35 system-ui,sans-serif; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 100px; overflow: hidden; background: #fff; padding: 5px 9px; border: 2px solid; border-radius: 6px; box-shadow: 0 2px 6px #0002;';
      shadow.append(label);document.documentElement.append(host);badge={host,label};state.badges.set(el,badge);
    }
    const {host,label}=badge, rect=el.getBoundingClientRect();const width=Math.max(80,Math.min(420,rect.width,innerWidth-16));
    const visible=rect.bottom>0&&rect.top<innerHeight&&rect.right>0&&rect.left<innerWidth;
    const css=`position:fixed;z-index:2147483646;pointer-events:none;display:${visible?'block':'none'};width:${width}px;left:${Math.max(8,Math.min(rect.right-width,innerWidth-width-8))}px;top:${Math.max(0,rect.bottom+4)}px;`;
    if(badge.css!==css){host.style.cssText=css;badge.css=css;}
    const msg='Рекомендация: '+answer.text;if(label.textContent!==msg)label.textContent=msg;
    label.style.borderColor=answer.color==='uncertain'?'#f59e0b':'#16a34a';label.style.color='#17212b';
    if(visible){const height=host.getBoundingClientRect().height;const top=rect.bottom+4+height>innerHeight?Math.max(0,rect.top-height-4):Math.max(0,rect.bottom+4);if(host.style.top!==top+'px')host.style.top=top+'px';}
  }
  state.nodes=new Set(desired.keys());
  // Automatically remove visual marks after the side panel stops renewing them.
  if(desired.size)state.timer=setTimeout(()=>{for(const el of state.nodes)el.removeAttribute(marker);for(const style of state.styles.values())style.remove();for(const badge of state.badges.values())badge.host.remove();state.badges.clear();state.nodes.clear();state.styles.clear();},10000);
  return {marked:desired.size};
}

(() => {
  const dom=globalThis.__qaDom, text=globalThis.__qaText;
  const legacy=globalThis.__qaLegacy?.candidates||[];
  const task=globalThis.__qaTaskCards||{candidates:[],blocks:[]};
  const insideCard=c=>task.blocks.some(b=>{const r=b.getBoundingClientRect();return c.top>=r.top-2&&c.bottom<=r.bottom+2;});
  const candidates=[...task.candidates,...dom.candidates.filter(c=>!insideCard(c)),...legacy.filter(c=>!insideCard(c)).map(c=>({...c,source:'native controls'}))];
  // Keep actual nodes in the isolated world; never serialize DOM nodes to the panel.
  globalThis.__qaHighlightTargets=candidates.filter(c=>(c.kind==='text'&&c.textField)||(c.elements?.length===c.options.length&&c.options.length>0)).map(c=>({signature:JSON.stringify([c.kind,c.question,c.options]),elements:c.elements,options:c.options,score:c.score,textField:c.textField}));
  const serialized=candidates.map(({elements,textField,...c})=>c);
  const out={candidates:serialized,text:text.text,selection:text.selection,diagnostics:{characters:text.text.length,shadowRoots:dom.roots.length-1,iframes:document.querySelectorAll('iframe,frame').length,canvas:document.querySelectorAll('canvas').length,candidates:candidates.length}};
  delete globalThis.__qaTaskCards;delete globalThis.__qaDom;delete globalThis.__qaText;delete globalThis.__qaLegacy;
  return out;
})();

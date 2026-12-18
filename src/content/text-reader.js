(() => {
  const {roots,visible,norm}=globalThis.__qaDom;
  const chunks=[];
  let total=0;
  // Walk visible text nodes, not input values, hidden data, scripts or cookies.
  for(const root of roots){
    const base=root===document?document.body:root;
    if(!base)continue;
    const walker=document.createTreeWalker(base,NodeFilter.SHOW_TEXT);
    let node, last=null, count=0;
    while((node=walker.nextNode())&&++count<25000&&total<10000){
      const el=node.parentElement,s=norm(node.textContent);
      if(!s||!visible(el))continue;
      const rect=document.createRange();rect.selectNodeContents(node);
      const r=rect.getBoundingClientRect();
      if(!r.width||!r.height||r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth)continue;
      const block=el.closest('p,li,button,label,h1,h2,h3,h4,div,[role=radio],[role=checkbox]')||el;
      if(last===block&&chunks.length){chunks[chunks.length-1]+=' '+s;}else{chunks.push(s);last=block;}
      total+=s.length+1;
    }
  }
  globalThis.__qaText={text:chunks.join('\n').slice(0,10000),selection:String(getSelection()?.toString()||'').trim().slice(0,8000)};
})();

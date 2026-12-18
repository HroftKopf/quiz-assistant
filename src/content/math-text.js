(() => {
  globalThis.__qaMathText = el => {
    if(!el)return '';
    let value=el.innerText ?? el.textContent ?? '';
    if(!el.querySelectorAll)return value;
    const mapSup={'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','+':'⁺','-':'⁻','−':'⁻','(':'⁽',')':'⁾'};
    const mapSub={'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉','+':'₊','-':'₋','−':'₋','(':'₍',')':'₎'};
    const encode=(s,tag)=>{const m=tag==='SUP'?mapSup:mapSub;return [...s].every(c=>m[c])?[...s].map(c=>m[c]).join(''):(tag==='SUP'?'^(':'_(')+s+')';};
    // MathML and explicitly marked HTML fractions: preserve the operator rather than
    // concatenating numerator and denominator when the bar is CSS or browser-rendered.
    const formulaSelector='img[data-formula]';
    const formulaText=n=>{
      const raw=n.getAttribute('data-formula')||'';
      if(raw.length>2000)return '';
      try{return decodeURIComponent(raw);}catch{return raw;}
    };
    const shown=n=>n.getClientRects().length&&getComputedStyle(n).visibility==='visible'&&getComputedStyle(n).opacity!=='0'&&!n.closest('[hidden],[aria-hidden=true],script,style,template,noscript');
    // Reconstruct only branches containing visible formula images; other branches
    // retain normal innerText and the existing MathML/HTML math handling.
    const imageNodes=[...(el.matches?.(formulaSelector)?[el]:[]),...el.querySelectorAll(formulaSelector)].filter(shown);
    if(imageNodes.length){
      const paths=new Set();for(const img of imageNodes){for(let n=img;n;n=n.parentElement){paths.add(n);if(n===el)break;}}
      const walk=n=>{
        if(n.nodeType===3)return n.textContent;
        if(n.nodeType!==1||n.matches('script,style,template,noscript,input,textarea,select,[hidden],[aria-hidden=true]'))return '';
        const style=getComputedStyle(n);
        if(style.display==='none'||style.visibility!=='visible'||style.opacity==='0')return '';
        if(n.matches(formulaSelector))return paths.has(n)?formulaText(n):'';
        if(n.localName==='br')return '\n';
        if(n.localName==='sup'||n.localName==='sub')return encode([...n.childNodes].map(walk).join(''),n.tagName);
        if(!paths.has(n))return globalThis.__qaMathText(n);
        return [...n.childNodes].map(c=>{
          const t=walk(c);if(!t||c.nodeType!==1)return t;
          const d=getComputedStyle(c).display;
          return /^(block|flow-root|flex|grid|list-item|table|table-row|table-cell)$/.test(d)?'\n'+t+'\n':t;
        }).join('');
      };
      return walk(el);
    }
    const fractions='mfrac,.fraction,.frac,[data-fraction]';
    const plainText=n=>n.innerText ?? n.textContent ?? '';
    const render=n=>{
      if(n.nodeType===3)return n.textContent;
      if(n.nodeType!==1)return '';
      const tag=n.localName.toLowerCase();
      if(tag==='sup'||tag==='sub')return encode(n.textContent,tag.toUpperCase());
      const children=[...n.children];
      if(tag==='msup'&&children.length===2)return render(children[0])+encode(render(children[1]),'SUP');
      if(tag==='msub'&&children.length===2)return render(children[0])+encode(render(children[1]),'SUB');
      if(n.matches(fractions)){
        let a,b;
        if(tag==='mfrac'&&children.length===2)[a,b]=children;
        else {
          a=children.find(c=>c.matches('.numerator,.num,.top,[data-numerator]'));
          b=children.find(c=>c.matches('.denominator,.den,.bottom,[data-denominator]'));
          if(!a&&!b&&children.length===2)[a,b]=children;
        }
        if(a&&b&&a!==b)return '('+render(a)+')/('+render(b)+')';
      }
      return [...n.childNodes].map(render).join('');
    };
    const mathSelector=fractions+',math,msup,msub';
    const mathNodes=[...(el.matches?.(mathSelector)?[el]:[]),...el.querySelectorAll(mathSelector)].filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility==='visible');
    for(const n of mathNodes.filter(n=>!mathNodes.some(p=>p!==n&&p.contains(n)))){
      const plain=plainText(n),changed=render(n);
      if(!plain||changed===plain)continue;
      if(value.includes(plain)&&value.indexOf(plain)===value.lastIndexOf(plain)){value=value.replace(plain,changed);continue;}
      // Chromium innerText may expose MathML tokens as mathematical italic Unicode
      // with layout spaces. Match only a unique compact sequence, preserving other text.
      if(n.namespaceURI==='http://www.w3.org/1998/Math/MathML'){
        const chars=[...value],mapped=[];let compact='';
        for(let i=0;i<chars.length;i++)for(const c of chars[i].normalize('NFKC'))if(!/\s/.test(c)){for(let j=0;j<c.length;j++)mapped.push(i);compact+=c;}
        const key=plain.normalize('NFKC').replace(/\s/g,'');
        const start=compact.indexOf(key);
        if(key&&start>=0&&start===compact.lastIndexOf(key)){
          const a=mapped[start],b=mapped[start+key.length-1];
          if(a!==undefined&&b!==undefined)value=chars.slice(0,a).join('')+changed+chars.slice(b+1).join('');
        }
      }
    }
    const parents=new Set([...el.querySelectorAll('sup,sub')].filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility==='visible').map(n=>n.parentElement));
    for(const parent of parents){
      const plain=parent.innerText ?? parent.textContent ?? '';
      if(!plain||value.indexOf(plain)<0||value.indexOf(plain)!==value.lastIndexOf(plain))continue;
      // Restrict replacement to inline runs whose DOM text is identical to visible text.
      if(plain!==parent.textContent)continue;
      const walk=n=>n.nodeType===3?n.textContent:n.nodeType!==1?'':n.matches('sup,sub')?encode(n.textContent,n.tagName):[...n.childNodes].map(walk).join('');
      const changed=[...parent.childNodes].map(walk).join('');
      if(changed!==plain)value=value.replace(plain,changed);
    }
    return value;
  };
})();

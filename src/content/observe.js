(() => {
  if(globalThis.__qaObserver)return true;
  let timer=0, last=0;
  const notify=()=>{timer=0;last=Date.now();chrome.runtime.sendMessage({type:'quiz:changed'}).catch(()=>{});};
  const schedule=()=>{if(timer)return;timer=setTimeout(notify,Math.max(250,650-(Date.now()-last)));};
  const observer=new MutationObserver(records=>{
    if(records.some(r=>{const el=r.target.nodeType===1?r.target:r.target.parentElement;if(el?.closest('[data-qa-text-hint]'))return false;if(r.type==='childList'&&[...r.addedNodes,...r.removedNodes].length&&[...r.addedNodes,...r.removedNodes].every(n=>n.nodeType===1&&n.hasAttribute('data-qa-text-hint')))return false;return r.type==='childList'||r.type==='characterData'||['class','hidden','aria-hidden','style'].includes(r.attributeName);}))schedule();
  });
  observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','hidden','aria-hidden','style']});
  globalThis.__qaObserver=observer;
  addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule);addEventListener('load',schedule,true);
  return true;
})();

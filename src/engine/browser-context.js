import {combine} from './normalizer.js';
export async function activePage(){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!Number.isInteger(tab?.id))throw Error('Нет активной вкладки.');
  if(!tab.url)throw Error('Нет доступа к вкладке. Нажмите Q именно на странице сайта.');
  const url=new URL(tab.url);
  if(!['http:','https:'].includes(url.protocol))throw Error('Откройте обычную HTTP/HTTPS-страницу.');
  return {id:tab.id,origin:url.origin,url:tab.url};
}
export const samePage=(a,b)=>a?.id===b?.id&&a?.origin===b?.origin;
const files=['src/content/snapshot.bundle.js'];
export async function readPage(scope=null){
  const tab=await activePage();
  if(scope&&!samePage(scope,tab))throw Error('Вкладка или сайт изменились.');
  let data,limited=false;
  try{data=await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},files});}
  catch{limited=true;try{data=await chrome.scripting.executeScript({target:{tabId:tab.id},files});}catch(e){throw Error('Не удалось прочитать страницу: '+e.message);}}
  if(!samePage(tab,await activePage()))throw Error('Вкладка изменилась во время считывания.');
  try{await chrome.scripting.executeScript({target:limited?{tabId:tab.id}:{tabId:tab.id,allFrames:true},files:['src/content/observe.js']});}catch{}
  return {tab,...combine(data),limited};
}

import {paintRecommendations} from '../content/highlight.js';
export async function paintPage(tab,records,generation){
  if(!tab?.id)return 0;
  const args=[records,generation];
  let result;
  try{result=await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},func:paintRecommendations,args});}
  catch{result=await chrome.scripting.executeScript({target:{tabId:tab.id},func:paintRecommendations,args});}
  return result.reduce((sum,frame)=>sum+(frame.result?.marked||0),0);
}

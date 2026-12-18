import {activePage,samePage,readPage,paintPage} from '../engine/browser-context.js';
import {signature,cleanCandidate} from '../engine/normalizer.js';
import {eligibleQuestions,validateAnswer} from '../engine/queue.js';
import {requestAnswer,presets,checkConfig,permissionPattern,requestTimeoutMs} from '../providers/index.js';
import {parseBank} from '../providers/bank.js';
import {describe} from '../diagnostics/format.js';
import {defaults,loadSettings,saveSettings,clearKey} from '../storage/settings.js';
const $=id=>document.getElementById(id);
let config={...defaults}, lastObserved='', stable=0, lastAuto='', scanning=false, pending=null, epoch=0, answerText='';
const cache=new Map();
const pageAnswers=new Map();
let paintScope=null, paintGeneration=Date.now()*1000;
const paintStatus=s=>{$('highlightStatus').textContent=s;};
const sameDocument=(a,b)=>!!a&&!!b&&samePage(a,b)&&a.url===b.url;
async function repaint(tab=paintScope){
  if(!tab)return;
  const generation=++paintGeneration;
  const records=$('highlight').checked&&$('watch').checked&&sameDocument(paintScope,tab)?[...pageAnswers.values()]:[];
  try{const count=await paintPage(tab,records,generation);if(generation!==paintGeneration)return;
    paintStatus(!$('highlight').checked?'Подсветка выключена.':count?`Отмечено ответов: ${count}. Зелёный — рекомендация, оранжевый — сомнение.`:records.length?'Ответ есть, но не сопоставлен с элементами страницы.':cache.get(signature(form()))?.uncertain?'Ответ требует проверки; нет сопоставленного варианта.':'Подсветка ожидает ответ модели.');
  }catch{if(generation===paintGeneration)paintStatus('Не удалось подсветить варианты в доступной части страницы.');}
}
function changePaintScope(tab){
  if(sameDocument(paintScope,tab))return;
  const previous=paintScope;pageAnswers.clear();paintScope=tab;
  if(previous)void paintPage(previous,[],++paintGeneration).catch(()=>{});
}
function rememberHighlight(out,q){
  if(manualEditing||!paintScope||!questionList.some(c=>signature(c)===signature(q)))return;
  const sig=signature(q);
  const ids=Array.isArray(out.indices)?out.indices:[];
  if(ids.length&&ids.every(i=>Number.isInteger(i)&&i>=1&&i<=q.options.length)&&(['single','multiple'].includes(q.kind))&&(q.kind!=='single'||new Set(ids).size===1)){
    pageAnswers.set(sig,{signature:sig,indices:[...new Set(ids)],uncertain:out.uncertain===true});
  }else if(q.kind==='text'&&!out.missing&&typeof out.answer==='string'&&out.answer.trim()){
    pageAnswers.set(sig,{signature:sig,answer:out.answer.trim().slice(0,2000),uncertain:out.uncertain===true});
  }else pageAnswers.delete(sig);
  const scope=paintScope;
  // Refresh DOM references after network latency before marking a recommendation.
  void readPage(scope).then(r=>{if(sameDocument(scope,r.tab)&&sameDocument(scope,paintScope))void repaint(r.tab);}).catch(()=>{});
}
$('highlight').onchange=()=>void repaint();
let questionList=[], chosenSignature="", listFingerprint="";
let batchController=null, batchCount=0;
const batchFailures=new Map();
const batchStatus=s=>{$('batchStatus').textContent=s;};
let autoScope=null, autoGeneration=0, readGeneration=0, lastRead='', manualEditing=false, ready=false;
const connection=(message,state='wait')=>{ $('connection').textContent=message; $('connection').dataset.state=state; };
const status=(s,error=false)=>{$('status').textContent=s;$('status').classList.toggle('error',error===true);$('status').classList.toggle('warning',error==='warning');};
const kindNames={single:'Один вариант',multiple:'Несколько вариантов',text:'Текст',unknown:'Не определён'};
function syncType(){ $('optionLabel').hidden=$('type').value==='text'; $('kind').textContent=kindNames[$('type').value]; }
function form(){return {kind:$('type').value,question:$('question').value.trim(),options:$('type').value==='text'?[]:$('options').value.split('\n').map(s=>s.trim()).filter(Boolean)};}
function invalidate(){epoch++;pending?.abort();pending=null;$('solve').disabled=false;$('result').hidden=true;answerText='';}
function setForm(q){if(signature(form())!==signature(q)) invalidate();$('question').value=q.question;$('type').value=q.kind;$('options').value=q.options.join('\n');syncType();}
function syncQuestionList(r){
  questionList=r.candidates||[];
  const fingerprint=JSON.stringify(questionList.map(signature));
  if(fingerprint!==listFingerprint){
    listFingerprint=fingerprint;
    $('questionList').replaceChildren(...questionList.map((q,i)=>{
      const opt=document.createElement('option');opt.value=String(i);opt.textContent=`${i+1}. ${q.question.replace(/^\d+[.)]\s*/, '').replace(/\s+/g,' ').slice(0,120)}`;return opt;
    }));
  }
  $('questionNav').hidden=questionList.length<2;
  const chosen=questionList.find(q=>signature(q)===chosenSignature);
  const current=(!$('followScroll').checked&&chosen)?chosen:r.candidate;
  if(current){chosenSignature=signature(current);const i=questionList.findIndex(q=>signature(q)===chosenSignature);$('questionList').value=String(i);$('prevQuestion').disabled=i<=0;$('nextQuestion').disabled=i<0||i>=questionList.length-1;}
  return current;
}
function pickQuestion(index){
  const q=questionList[index];if(!q)return;
  $('followScroll').checked=false;manualEditing=false;chosenSignature=signature(q);lastRead=chosenSignature;
  $('questionList').value=String(index);$('prevQuestion').disabled=index<=0;$('nextQuestion').disabled=index>=questionList.length-1;
  lastObserved='';stable=0;lastAuto='';setForm(cleanCandidate(q));status(`Вопрос ${index+1} из ${questionList.length}.`);void scan();
}
$('questionList').onchange=()=>pickQuestion(Number($('questionList').value));
$('prevQuestion').onclick=()=>pickQuestion(Number($('questionList').value)-1);
$('nextQuestion').onclick=()=>pickQuestion(Number($('questionList').value)+1);
$('followScroll').onchange=()=>{manualEditing=false;lastRead='';lastObserved='';lastAuto='';void scan();};
$('read').onclick=async()=>{
  const gen=++readGeneration;
  try{const r=await readPage();if(gen!==readGeneration)return;
    changePaintScope(r.tab);showDiagnostics(r);const candidate=syncQuestionList(r);connection('Доступ есть · '+r.tab.origin,'ok');
    if(r.selection){if(autoScope)stopAuto('Автоматический анализ приостановлен.');manualEditing=true;setForm({kind:'unknown',question:r.selection,options:[]});status('Выделенный текст считан.');}
    else if(candidate){manualEditing=false;const q=cleanCandidate(candidate);lastRead=signature(q);setForm(q);status('Вопрос считан.');}
    else if(r.text){if(autoScope)stopAuto('Автоматический анализ приостановлен.');manualEditing=true;setForm({kind:'unknown',question:r.text,options:[]});status('Видимый текст считан. Проверьте его перед отправкой.');}else{status('В доступной части страницы нет видимого текста.',true);}
  }catch(e){if(gen===readGeneration)connection(e.message,'error');}
};
function editManually(){manualEditing=true;if(autoScope)stopAuto('Автоматические запросы приостановлены для ручного ввода.');invalidate();}
$('type').onchange=()=>{editManually();syncType();};for(const id of ['question','options']) $(id).oninput=editManually;
function toggleProvider(){const bank=$('provider').value==='bank';$('apiFields').hidden=bank;$('bankFields').hidden=!bank;$('forget').hidden=bank;}
function showSettings(){for(const id of ['provider','endpoint','model','format'])$(id).value=config[id];$('key').value='';$('key').placeholder=config.key?'Ключ сохранён':'sk-…';$('bank').value=JSON.stringify(config.bank||[],null,2);toggleProvider();}
$('provider').onchange=()=>{const p=presets[$('provider').value];for(const id of ['endpoint','model','format'])$(id).value=p[id];$('key').value='';$('key').placeholder='sk-…';toggleProvider();};
$('bankFile').onchange=async()=>{try{const file=$('bankFile').files[0];if(!file)return;if(file.size>2e6)throw Error('Файл слишком большой (максимум 2 МБ).');const raw=await file.text();parseBank(raw);$('bank').value=raw;}catch(e){status(e.message,true);}};
function configured(){try{checkConfig(config);return true;}catch(e){status(e.message,true);$('settings').open=true;return false;}}
$('save').onclick=async()=>{try{const provider=$('provider').value,endpoint=$('endpoint').value.trim(),format=$('format').value;const same=provider===config.provider&&endpoint===config.endpoint&&format===config.format;
 const next={provider,endpoint,format,model:$('model').value.trim(),key:provider==='bank'?'':$('key').value.trim()||(same?config.key:''),bank:provider==='bank'?parseBank($('bank').value):config.bank};checkConfig(next);
 if(provider!=='bank'){const granted=await chrome.permissions.request({origins:[permissionPattern(endpoint)]});if(!granted)throw Error('Доступ к API-серверу не предоставлен.');}
 stopAuto('');invalidate();cache.clear();pageAnswers.clear();void repaint();await saveSettings(next);config=next;showSettings();$('settings').open=false;status('Настройки сохранены.');}catch(e){status(e.message,true);}};
$('forget').onclick=async()=>{stopAuto('');invalidate();cache.clear();pageAnswers.clear();void repaint();await clearKey();config.key='';$('key').value='';$('key').placeholder='sk-…';stopAuto('Ключ удалён.');};
function render(out,q){
  if(out.missing){answerText="";$('answer').textContent="Нет ответа в базе";$('explanation').textContent=out.explanation;$('certainty').textContent="Нет совпадения";$('result').hidden=false;return;}
  const idx=Array.isArray(out.indices)?[...new Set(out.indices.filter(i=>Number.isInteger(i)&&i>=1&&i<=q.options.length))]:[];
  if(q.kind==='single' && idx.length!==1) throw Error('Модель не вернула ровно один допустимый номер. Повторите запрос.');
  if(q.kind==='multiple' && !idx.length) throw Error('Модель не вернула допустимые номера. Повторите запрос.');
  answerText=idx.length?idx.map(i=>`${i}. ${q.options[i-1]}`).join('\n'):String(out.answer||'').trim();
  if(!answerText) throw Error('Модель вернула пустой ответ. Повторите запрос.');
  $('answer').textContent=answerText;$('explanation').textContent=[out.checkWarning?`Проверка: ${out.checkWarning}`:'',String(out.explanation||'')].filter(Boolean).join('\n\n');$('certainty').textContent=out.uncertain?'Есть сомнения':config.provider==='bank'?'Локальная база':'Ответ модели';$('certainty').classList.toggle('warning',out.uncertain===true);$('result').hidden=false;
}
async function solve(q=form(),force=false){
  if(!configured())return;
  if(!q.question || (['single','multiple'].includes(q.kind)&&q.options.length<2)){status('Нужны текст вопроса и не менее двух вариантов для выбора.',true);return;}
  const sig=signature(q); if(pending&&!force)return;
  invalidate();const token=epoch;
  if(!force&&cache.has(sig)){try{render(cache.get(sig),q);rememberHighlight(cache.get(sig),q);status('Ответ из кэша.');}catch(e){status(e.message,true);}return;}
  const controller=new AbortController();pending=controller;$('solve').disabled=true;status('Источник анализирует вопрос…');
  const timer=setTimeout(()=>controller.abort(),requestTimeoutMs(config));
  try{
    const {out,usage}=await requestAnswer(config,q,controller.signal);if(token!==epoch)return;
    if(!out?.missing)validateAnswer(out,q);render(out,q);rememberHighlight(out,q);cache.set(sig,out);if(cache.size>100)cache.delete(cache.keys().next().value);
    status(out.checkWarning?`Ответ требует проверки: ${out.checkWarning}`:`Готово${usage?.total_tokens?` · ${usage.total_tokens} токенов`:''}.`,out.uncertain?'warning':false);
  }catch(e){if(token===epoch)status(e.name==='AbortError'?'Превышено время ожидания. Повторите запрос.':e.message,true);}
  finally{clearTimeout(timer);if(token===epoch){pending=null;$('solve').disabled=false;}}
}
$('solve').onclick=()=>{if(autoScope)stopAuto('Автоматические запросы приостановлены для ручного запроса.');void solve(form(),true);};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(answerText);status('Ответ скопирован.');}catch{status('Не удалось скопировать. Выделите ответ вручную.',true);}};
function stopAuto(message,error=false){
  autoGeneration++;autoScope=null;batchController?.abort();batchController=null;batchCount=0;batchFailures.clear();batchStatus('Автоматический анализ выключен.');$('auto').checked=false;lastObserved='';stable=0;lastAuto='';
  if(pending)invalidate();if(message)status(message,error);
}
function resetPage(){
  const previous=paintScope;pageAnswers.clear();paintScope=null;if(previous)void paintPage(previous,[],++paintGeneration).catch(()=>{});
  readGeneration++;lastRead='';manualEditing=false;questionList=[];chosenSignature='';listFingerprint='';$('questionNav').hidden=true;$('followScroll').checked=true;stopAuto('');invalidate();
  setForm({kind:'unknown',question:'',options:[]});status('');
  $('diagnostics').textContent='—';$('visibleText').value='';connection('Проверяем доступ к вкладке…');
}
$('watch').onchange=()=>{
  readGeneration++;
  if(!$('watch').checked){void repaint();stopAuto('Автоматическое считывание отключено.');connection('Считывание на паузе.');return;}
  manualEditing=false;lastRead='';void scan();
};
$('auto').onchange=async()=>{
  const gen=++autoGeneration;batchController?.abort();batchController=null;batchCount=0;batchFailures.clear();autoScope=null;lastObserved='';stable=0;lastAuto='';
  if(!$('auto').checked){stopAuto('Автоматические запросы отключены.');return;}
  if(!configured()){stopAuto('');return;}
  try{const scope=await activePage();await readPage(scope);if(gen!==autoGeneration||!$('auto').checked)return;
    autoScope=scope;$('watch').checked=true;$('followScroll').checked=true;manualEditing=false;status('Автоматический анализ всех найденных вопросов включён.');void scan();}
  catch(e){if(gen===autoGeneration)stopAuto(e.message,true);}
};
chrome.tabs.onActivated.addListener(async ({windowId})=>{
  if(windowId!==(await chrome.windows.getCurrent()).id)return;
  resetPage();void scan();
});
chrome.tabs.onUpdated.addListener(async (tabId,change)=>{
  if(!change.url)return;
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(tab?.id!==tabId)return;
  if(paintScope&&change.url!==paintScope.url)resetPage();
  else if(autoScope){try{if(new URL(change.url).origin!==autoScope.origin)resetPage();}catch{resetPage();}}
  lastRead='';void scan();
});
chrome.runtime.onMessage.addListener((message)=>{
  if(message?.type==='quiz:activate')void (async()=>{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(tab?.id!==message.tabId)return;
    manualEditing=false;lastRead='';$('watch').checked=true;void scan();
  })();
});
async function scan(){
  if(!ready||!$('watch').checked||scanning)return;
  scanning=true;const gen=readGeneration;
  try{
    const r=await readPage();if(gen!==readGeneration||!$('watch').checked)return;
    if(autoScope&&!sameDocument(autoScope,r.tab))stopAuto('Вкладка изменилась. Автоматические запросы отключены.');
    changePaintScope(r.tab);void repaint(r.tab);
    showDiagnostics(r);
    const candidate=syncQuestionList(r);
    if(!candidate){
      connection('Доступ есть · '+r.tab.origin+(r.text?' · видимый текст найден, структура не определена':' · видимого текста нет'),'wait');lastObserved='';stable=0;lastAuto='';
      if(!manualEditing&&lastRead){lastRead='';setForm({kind:'unknown',question:'',options:[]});}
      if(!manualEditing)status(r.text?'Откройте «Диагностика и видимый текст», чтобы проверить локальный снимок.':'Проверьте диагностику: возможно, содержимое находится в недоступном фрейме.');
      return;
    }
    connection('Доступ есть · '+r.tab.origin+' · '+(r.candidates.length>1?`найдено вопросов: ${r.candidates.length}`:candidate.looksQuestion?'вопрос найден':'текст распознан, требуется проверка'),'ok');
    const q=cleanCandidate(candidate),sig=signature(q);
    if(!manualEditing&&sig!==lastRead){lastRead=sig;setForm(q);status('Вопрос считан автоматически.');}
    if(!manualEditing&&cache.has(sig)&&$('result').hidden){try{render(cache.get(sig),q);rememberHighlight(cache.get(sig),q);status('Ответ из кэша.');}catch{}}
    if(!$('auto').checked||!autoScope||manualEditing)return;
    const eligible=eligibleQuestions(questionList);
    if(!eligible.length){batchStatus('Нет вопросов, подходящих для автоматического анализа. Проверьте тип и варианты.');lastObserved='';stable=0;return;}
    const fingerprint=JSON.stringify(eligible.map(signature));
    if(fingerprint!==lastObserved){lastObserved=fingerprint;stable=1;setTimeout(()=>void scan(),350);return;}
    stable++;if(stable>=2)void processQueue(eligible,r.tab);
  }catch(e){if(gen===readGeneration){connection(e.message,'error');if(autoScope)stopAuto('Автоматические запросы отключены: '+e.message,true);}}
  finally{scanning=false;}
}
// A single independent worker: scrolling only changes the UI, not the in-flight request.
async function processQueue(questions,tab){
  if(batchController||pending||!sameDocument(autoScope,tab)||!$('auto').checked||manualEditing)return;
  const scope=autoScope, generation=autoGeneration;
  const valid=()=>generation===autoGeneration&&sameDocument(scope,autoScope)&&$('auto').checked&&$('watch').checked&&!manualEditing;
  for(const q of questions){const out=cache.get(signature(q));if(out&&!pageAnswers.has(signature(q))&&(out.indices?.length||(q.kind==='text'&&out.answer)))rememberHighlight(out,q);}
  const done=questions.filter(q=>cache.has(signature(q))).length;
  const skipped=questions.filter(q=>(batchFailures.get(signature(q))||0)>=2).length;
  const next=questions.find(q=>!cache.has(signature(q))&&(batchFailures.get(signature(q))||0)<2);
  batchStatus(`Обработано: ${done} из ${questions.length}${skipped?` · пропущено: ${skipped}`:""}`);
  if(!next)return;
  if(batchCount>=100){stopAuto('Достигнут лимит 100 автоматических запросов за запуск. Включите режим снова для продолжения.');return;}
  const controller=new AbortController();batchController=controller;batchCount++;
  const timer=setTimeout(()=>controller.abort(),requestTimeoutMs(config));
  batchStatus(`Обработано: ${done} из ${questions.length} · анализ следующего…`);
  try{
    const {out}=await requestAnswer(config,next,controller.signal);
    if(!valid()||!sameDocument(scope,await activePage())||!valid())return;
    if(!out?.missing)validateAnswer(out,next);
    cache.set(signature(next),out);
    rememberHighlight(out,next);
    if(signature(form())===signature(next)){render(out,next);status(out.checkWarning?`Ответ требует проверки: ${out.checkWarning}`:'Готово.',out.uncertain?'warning':false);}
    batchStatus(`Обработано: ${done+1} из ${questions.length}`);
  }catch(e){if(valid()&&e.code==='INVALID_ANSWER'){
      const sig=signature(next), count=(batchFailures.get(sig)||0)+1;batchFailures.set(sig,count);
      if(signature(form())===sig)status(count===1?'Некорректный ответ модели. Один повторный запрос.':'Вопрос пропущен после двух некорректных ответов. Можно повторить вручную.',true);
      batchStatus(`Обработано: ${done} из ${questions.length} · ${count===1?'повтор запроса':'вопрос пропущен'}`);
    }else if(valid())stopAuto(e.name==='AbortError'?'Автоматический анализ остановлен: превышено время ожидания.':`Автоматический анализ остановлен: ${e.message}`,true);}
  finally{clearTimeout(timer);if(batchController===controller){batchController=null;if(valid())setTimeout(()=>void scan(),100);}}
}
let debounce;
chrome.runtime.onMessage.addListener((message,sender)=>{
  if(message?.type!=='quiz:changed')return;
  void activePage().then(tab=>{if(tab.id!==sender.tab?.id)return;clearTimeout(debounce);debounce=setTimeout(()=>void scan(),200);}).catch(()=>{});
});
// Low-frequency fallback for navigations, new shadow roots and missed observer events.
setInterval(()=>void scan(),2500);
function showDiagnostics(r){$('diagnostics').textContent=describe(r);if($('visibleText').value!==(r.text||''))$('visibleText').value=r.text||'';}
$('useText').onclick=()=>{const text=$('visibleText').value.trim();if(!text)return;editManually();setForm({kind:'unknown',question:text,options:[]});status('Текст страницы перенесён. Проверьте его перед отправкой.');};
(async()=>{try{config=await loadSettings();showSettings();$('settings').open=config.provider!=='bank'&&!config.key;syncType();}catch(e){status(e.message,true);}finally{ready=true;if($('auto').checked)await $('auto').onchange();void scan();}})();

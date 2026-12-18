"""Local synthetic training pages, no live sites or API keys. Requires playwright and Chromium."""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
STYLE='<style>body{font:18px sans-serif}.row{display:block;width:240px;padding:12px;border:1px solid #ccc;margin:5px}main{width:500px;padding:15px}</style>'
NATIVE='<main><p>Which number is even?</p><div><label class="row"><input type="radio" name="q">One</label><label class="row"><input type="radio" name="q">Two</label></div></main>'
CUSTOM='<main><p>Water freezes at _____ degrees Celsius.</p><div class="choices"><div class="row"><span>Zero</span></div><div class="row"><span>Ten</span></div><div class="row"><span>Twenty</span></div></div></main>'
MULTI='<main><p>Choose all prime numbers?</p><div><label class="row"><input type="checkbox">Two</label><label class="row"><input type="checkbox">Three</label><label class="row"><input type="checkbox">Four</label></div></main>'
TEXT='<main><p>What is the capital of Italy?</p><textarea></textarea></main>'
PLAIN='<main><p>Which planet is closest to the Sun?</p><p>Mercury</p><p>Venus</p><p>Earth</p><p hidden>PRIVATE HIDDEN</p><input value="PRIVATE VALUE"></main>'
SHADOW='<div id="host"></div><script>document.getElementById("host").attachShadow({mode:"open"}).innerHTML='+json.dumps(STYLE+CUSTOM)+'</script>'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1000,'height':800})
    def snapshot(html, frame=None):
        page.set_content(STYLE+html)
        f=frame() if frame else page
        return f.evaluate((ROOT/'src/content/snapshot.bundle.js').read_text())
    def assert_candidate(name,html,kind,word,frame=None):
        r=snapshot(html,frame);cs=r['candidates'];assert any(c['kind']==kind and word in c['question'] for c in cs),(name,r);print('PASS',name)
    assert_candidate('native',NATIVE,'single','even')
    assert_candidate('custom',CUSTOM,'single','freezes')
    assert_candidate('multi',MULTI,'multiple','prime')
    assert_candidate('text',TEXT,'text','capital')
    assert_candidate('shadow',SHADOW,'single','freezes')
    import html
    assert_candidate('frame',f'<iframe width="650" height="500" srcdoc="{html.escape(STYLE+CUSTOM,quote=True)}"></iframe>','single','freezes',lambda:page.frames[1])
    r=snapshot(PLAIN);assert 'Mercury' in r['text'] and 'PRIVATE' not in r['text'],r;print('PASS visible text and private fields')
    # Multiple independent groups, including off-screen questions and a scroll transition.
    questions=''.join(f'<section style="margin-bottom:90px"><p>{i}. Practice question {i}: What is the correct choice?</p><div>'+''.join(f'<label class="row"><input type="radio" name="q{i}">{choice} {i}</label>' for choice in ['One','Two','Three','Four'])+'</div></section>' for i in range(1,5))
    r=snapshot('<main>'+questions+'</main>')
    def combined(snap):
        import subprocess
        code="import {combine} from './src/engine/normalizer.js'; console.log(JSON.stringify(combine(JSON.parse(process.argv[1]))));"
        return json.loads(subprocess.check_output(['node','--input-type=module','-e',code,json.dumps([{'frameId':0,'result':snap}])],cwd=ROOT))
    result=combined(r)
    assert len(result['candidates'])==4,result['candidates']
    assert all(len(q['options'])==4 and q['question'].startswith(str(i)+'.') and all(o.endswith(str(i)) for o in q['options']) for i,q in enumerate(result['candidates'],1)),result
    assert result['candidate']['question'].startswith('1.'),result
    page.evaluate('window.scrollTo(0,document.querySelectorAll("section")[1].offsetTop-5)')
    page.wait_for_timeout(100)
    result2=combined(page.evaluate((ROOT/'src/content/snapshot.bundle.js').read_text()))
    assert len(result2['candidates'])==4 and result2['candidate']['question'].startswith('2.'),result2
    print('PASS four independent question groups and scroll tracking')
    # Real Chromium DOM highlighting, using mocked model recommendations.
    source=(ROOT/'src/content/highlight.js').read_text().replace('export function paintRecommendations','function paintRecommendations')
    marker='[data-qa-recommendation-v06="yes"]'
    def paint(f, records, generation=1):
        return f.evaluate('(args)=>{'+source+';return paintRecommendations(...args)}',[records,generation])
    def record(c, ids):
        return {'signature':json.dumps([c['kind'],c['question'],c['options']],ensure_ascii=False,separators=(',',':')),'indices':ids}
    r=snapshot(NATIVE);q=next(c for c in r['candidates'] if c['kind']=='single' and 'even' in c['question']);assert paint(page,[record(q,[2])])['marked']==1
    assert page.locator(marker).inner_text()=='Two';assert page.locator(marker).evaluate('(el)=>getComputedStyle(el).outlineStyle')=='solid';assert page.locator('input:checked').count()==0
    assert paint(page,[],2)['marked']==0 and page.locator(marker).count()==0
    assert paint(page,[record(q,[2])],1).get('stale') and page.locator(marker).count()==0
    print('PASS native highlight, CSS, no input selection, clear and stale generation')
    r=snapshot(MULTI);q=next(c for c in r['candidates'] if c['kind']=='multiple');assert paint(page,[record(q,[1,2])],3)['marked']==2
    assert page.locator(marker).all_inner_texts()==['Two','Three'] and page.locator('input:checked').count()==0
    print('PASS multi-choice highlight')
    r=snapshot(CUSTOM);q=next(c for c in r['candidates'] if 'freezes' in c['question']);assert paint(page,[record(q,[1])],4)['marked']==1;assert page.locator(marker).inner_text()=='Zero'
    page.locator('.row').first.evaluate('(el)=>el.textContent="Changed"');assert paint(page,[record(q,[1])],5)['marked']==0
    print('PASS custom controls and changed option rejection')
    r=snapshot(SHADOW);q=next(c for c in r['candidates'] if 'freezes' in c['question']);assert paint(page,[record(q,[1])],6)['marked']==1;assert page.locator(marker).inner_text()=='Zero'
    print('PASS open shadow highlighting')
    r=snapshot('<main>'+questions+'</main>');qs=combined(r)['candidates'];assert paint(page,[record(qs[0],[2]),record(qs[2],[4])],7)['marked']==2;assert page.locator(marker).all_inner_texts()==['Two 1','Four 3']
    assert paint(page,[record(qs[0],[99])],8)['marked']==0;assert page.locator(marker).count()==0
    print('PASS independent groups and invalid index rejection')
    assert paint(page,[record(q,[2]) for q in qs],9)['marked']==4
    assert page.locator(marker).all_inner_texts()==['Two 1','Two 2','Two 3','Two 4']
    print('PASS simultaneous highlight of all four questions')
    r=snapshot('<main><p>Чему равна производная (cos<sup>2</sup>3x)?</p><div><label class="row"><input type="radio" name="q">6cos3x*sin3x</label><label class="row"><input type="radio" name="q">-6cos3x*sin3x</label></div></main>')
    qs=combined(r)['candidates'];assert any('cos²3x' in q['question'] for q in qs),qs
    print('PASS mathematical superscript preserved')
    r=snapshot(NATIVE);q=next(c for c in r['candidates'] if c['kind']=='single' and 'even' in c['question']);rec=record(q,[2]);
    page.evaluate('(sig)=>{const t=globalThis.__qaHighlightTargets.find(x=>x.signature===sig);globalThis.__qaHighlightTargets.unshift({...t,score:999,elements:[t.elements[0],t.elements[0]]})}',rec['signature'])
    assert paint(page,[rec],10)['marked']==1 and page.locator(marker).inner_text()=='Two'
    print('PASS alternate valid target if highest-ranked mapping is wrong')
    orange='[data-qa-recommendation-v06="uncertain"]'
    assert paint(page,[{**rec,'uncertain':True}],11)['marked']==1
    assert page.locator(marker).count()==0 and page.locator(orange).inner_text()=='Two'
    assert page.locator(orange).evaluate('(el)=>getComputedStyle(el).outlineColor')=='rgb(245, 158, 11)'
    assert paint(page,[rec],12)['marked']==1 and page.locator(orange).count()==0
    assert page.locator(marker).inner_text()=='Two'
    assert paint(page,[],13)['marked']==0 and page.locator(marker).count()==0
    print('PASS uncertain orange highlight, color transition, cleanup')
    r=snapshot('<main><p>Чему равна производная (1/x<sup>3</sup>)?</p><div><label class="row"><input type="radio" name="q"><span class="fraction"><span class="numerator">1</span><span class="denominator">3√x</span></span></label><label class="row"><input type="radio" name="q"><span class="fraction"><span class="numerator">-3</span><span class="denominator">x<sup>4</sup></span></span></label></div></main>')
    q=combined(r)['candidate'];assert q['options']==['(1)/(3√x)','(-3)/(x⁴)'],q
    assert paint(page,[{**record(q,[2]),'uncertain':True}],14)['marked']==1
    assert page.locator(orange).count()==1
    print('PASS explicit HTML fractions and amber highlighting')
    r=snapshot('<main><p>Which expression?</p><div><label class="row"><input type="radio" name="q"><math><mfrac><mn>1</mn><mi>x</mi></mfrac></math></label><label class="row"><input type="radio" name="q"><math><mfrac><mn>3</mn><msup><mi>x</mi><mn>4</mn></msup></mfrac></math></label></div></main>')
    q=combined(r)['candidate'];assert q['options']==['(1)/(x)','(3)/(x⁴)'],q
    print('PASS MathML fractions and exponents')
    # Online Test Pad-style inline image containing a URL-encoded math operator.
    slash='<img width="8" height="16" data-formula="%2F%20" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">'
    r=snapshot('<main><p>Чему равна производная (1/x<sup>3</sup>)?</p><div>'+''.join(f'<div class="row"><label><input type="radio" name="q"><span><p>{a}{slash}<em>{b}</em></p></span></label></div>' for a,b in [('1','3√x'),('1','√x<sup>3</sup>'),('-3','x<sup>4</sup>')])+'</div></main>')
    q=combined(r)['candidate'];assert q['options']==['1/ 3√x','1/ √x³','-3/ x⁴'],q
    assert paint(page,[record(q,[3])],15)['marked']==1
    print('PASS URL-encoded formula images, exponents, native highlight')
    r=snapshot('<main><p>Which expression?</p><div><label class="row"><input type="radio" name="q">'+slash+'<span hidden><img data-formula="SECRET"></span></label><label class="row"><input type="radio" name="q">'+slash.replace('%2F%20','%2B')+'</label></div></main>')
    q=combined(r)['candidate'];assert q['options']==['/','+'],q
    print('PASS image-only options and hidden formula exclusion')
    # Definition-style prompts with site chrome, as in the screenshot.
    definitions=''.join(f'<section><div>Вопрос {i}: <a href="#">Показать ответы</a></div><p>{stem} — это:</p><p>Варианты ответа:</p><div>'+''.join(f'<label class="row"><input type="radio" name="q{i}">{a} {i}</label>' for a in ['указание на выполнение действий','процесс выполнения вычислений','система правил'])+'</div></section>' for i,stem in enumerate(['Алгоритм','Информация','Программа'],1))
    r=snapshot('<main>'+definitions+'</main>'); qs=combined(r)['candidates']
    assert len(qs)==3,qs
    assert all(q['kind']=='single' and q['looksQuestion'] and q['question']==stem+' — это:' and len(q['options'])==3 for q,stem in zip(qs,['Алгоритм','Информация','Программа'])),qs
    assert paint(page,[record(q,[3]) for q in qs],16)['marked']==3
    print('PASS definition prompts, UI label exclusion, independent highlight mapping')
    # Mixed native controls with declarative stems and separate section headings.
    stems=['Алгоритм — это:', 'Свойствами алгоритма являются:', 'К средствам обработки информации относятся:', 'Признаки корректного решения']
    groups=[]
    for i in range(20):
        stem=stems[i%len(stems)]+('' if i<4 else f' {i+1}')
        typ='checkbox' if i%2 else 'radio'
        groups.append(f'<section><div>Вопрос {i+1}: <a href="#">Показать ответы</a></div><p>{stem}</p><p>Варианты ответа:</p><div>'+''.join(f'<label class="row"><input type="{typ}" name="q{i}">Вариант {i+1}.{j}</label>' for j in range(1,4))+'</div></section>')
    r=snapshot('<main>'+''.join(groups)+'</main>'); qs=combined(r)['candidates']
    assert len(qs)==20,[(q['question'],q['kind']) for q in qs]
    assert all(q['looksQuestion'] and q['question']==stems[i%len(stems)]+('' if i<4 else f' {i+1}') and q['kind']==('multiple' if i%2 else 'single') for i,q in enumerate(qs)),qs
    print('PASS 20 independent declarative questions, including multiple choice and off-screen groups')
    r=snapshot('<main><p>Свойствами алгоритма являются:</p><div class="choices">'+''.join(f'<div class="row">{a}</div>' for a in ['массовость','дискретность','результативность'])+'</div></main>');q=combined(r)['candidate'];assert q['looksQuestion'] and q['question']=='Свойствами алгоритма являются:',q
    print('PASS declarative stem with custom controls')
    # Mixed lab cards reconstructed from the visible TecAdmin layout.
    lab = '<main>'+''.join([
        '<article><div><span>Task 1 of 3</span> <span>Type your answer</span></div><h3>Which command validates the configuration?</h3><div>Your answer <input type="text" placeholder="Type your answer"></div><button>Check answer</button><details><summary>Show answer</summary><p>SECRET SOLUTION</p></details></article>',
        '<article><div><span>Task 2 of 3</span> <span>Choose one</span></div><h3>Why was the configuration not loaded?</h3><div><button>A Inactive configuration</button><button>B Invalid permissions</button><button>C Incorrect hostname</button></div><details><summary>Show answer</summary><p>SECRET SOLUTION</p></details></article>',
        '<article><div><span>Task 3 of 3</span> <span>Click the line</span></div><h3>Identify the broken line.</h3><pre>test.log: syntax error</pre><div><button>1 server {</button><button>2 listen 80</button><button>3 }</button></div></article>'
    ])+'</main>'
    r=snapshot(lab);qs=combined(r)['candidates']
    assert len(qs)==3,qs
    assert [q['kind'] for q in qs]==['text','single','single'],qs
    assert qs[0]['question']=='Which command validates the configuration?',qs
    assert qs[1]['options']==['A Inactive configuration','B Invalid permissions','C Incorrect hostname'],qs
    assert 'test.log: syntax error' in qs[2]['question'] and 'SECRET SOLUTION' not in str(qs),qs
    assert paint(page,[record(qs[1],[1]),record(qs[2],[2])],19)['marked']==2
    print('PASS labelled mixed lab cards, preserved log, isolated options and highlighting')
    # True/false and two text entry cards; no submission or field mutation.
    lab2 = '<main>'+''.join([
        '<article><div><span>Task 7 of 9</span> <span>True or false</span></div><h3>A script saved as <code>/etc/cron.daily/backup.sh</code> (executable) will run every day.</h3><div><button>True</button><button>False</button></div></article>',
        '<article><div><span>Task 8 of 9</span> <span>Type your answer</span></div><h3>Show the cron service log on Ubuntu.</h3><div>$ <input type="text" placeholder="Type your answer"></div><button>Check answer</button></article>',
        '<article><div><span>Task 9 of 9</span> <span>Type your answer</span></div><h3>Check that the cron service itself is running.</h3><div>$ <input placeholder="Type your answer"></div><button>Check answer</button></article>'
    ])+'</main>'
    r=snapshot(lab2);qs=combined(r)['candidates'];assert len(qs)==3,qs
    assert [q['kind'] for q in qs]==['single','text','text'],qs
    assert qs[0]['options']==['True','False'],qs
    assert all(q['looksQuestion'] for q in qs),qs
    def text_record(c, answer, uncertain=False):
        return {'signature':json.dumps([c['kind'],c['question'],c['options']],ensure_ascii=False,separators=(',',':')),'answer':answer,'uncertain':uncertain}
    records=[record(qs[0],[2]),text_record(qs[1],'journalctl -u cron'),text_record(qs[2],'systemctl is-active cron',True)]
    assert paint(page,records,20)['marked']==3
    assert page.locator('[data-qa-text-hint]').count()==2
    assert page.locator('input').evaluate_all('(els)=>els.every(e=>e.value==="")')
    assert page.locator('input'+orange).count()==1
    assert page.locator('button'+marker).inner_text()=='False'
    # The injected text must not contaminate the next snapshot.
    again=page.evaluate((ROOT/'src/content/snapshot.bundle.js').read_text());assert 'journalctl -u cron' not in str(again)
    assert [q['question'] for q in combined(again)['candidates']]==[q['question'] for q in qs]
    assert paint(page,records,21)['marked']==3 and page.locator('[data-qa-text-hint]').count()==2
    assert paint(page,[],22)['marked']==0 and page.locator('[data-qa-text-hint]').count()==0
    print('PASS true/false cards and text hints, no input changes, rescan, cleanup')
    # Russian fill-in question with standard field.
    r=snapshot('<main><section><p>Минимальная значимая неделимая часть слова — это ...</p><input type="text" placeholder="Введите текст"><button>Ответить</button></section></main>');q=combined(r)['candidate']
    assert q['kind']=='text' and q['looksQuestion'] and 'часть слова' in q['question'],q
    assert paint(page,[text_record(q,'морфема')],23)['marked']==1
    assert page.locator('input').input_value()=='' and page.locator('[data-qa-text-hint]').count()==1
    print('PASS Russian fill-in text field and non-invasive hint')
    browser.close()

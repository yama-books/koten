// Real-browser integration checks. Synthetic quotations exist ONLY in this test server.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile,stat,mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium,webkit } from 'playwright';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const html=readFileSync(path.join(root,'conj/index.html'),'utf8');
const items=new Function(html.match(/const F=a=>a;[\s\S]*?\n\];/)![0]+';return items;')();
const ids=['naku','kanasi','itadura','beshi_aux'];
const gates={publicEnabled:true,humanApprovalStatus:'approved',quotationStatus:'approved',finalComplianceStatus:'approved',releaseQaStatus:'approved'};
const metadata={records:ids.map(id=>{
  const item=items.find((e:any)=>e.id===id);assert.ok(item,id);
  return {...gates,exampleId:'test-only-'+id,partOfSpeech:item.label,lemma:item.lemma,conjugationType:item.kind,form:'終止形',classification:'standard',formQuizEligible:true,typeQuizEligible:true};
})};
const quotations={records:ids.map(id=>{
  const item=items.find((e:any)=>e.id===id);
  return {...gates,exampleId:'test-only-'+id,itemId:id,quotationExcerpt:'操作検証：'+item.lemma+'。',originalTarget:item.lemma,source:'テスト専用（教材ではありません）'};
})};
const privatePreview=process.argv.includes('--private-preview');
let privatePreviewMetadata:any=null,privatePreviewQuotations:any=null;
if(privatePreview){
  const privatePath=process.env.CONJ_PRIVATE_BANK_PATH;
  assert.ok(privatePath,'CONJ_PRIVATE_BANK_PATH is required for private preview');
  assert.ok(!path.resolve(privatePath).startsWith(root+path.sep),'private preview corpus must stay outside the repository');
  const bank=JSON.parse(readFileSync(path.join(root,'conj/data/conjugation-quiz-bank-127.meta.json'),'utf8'));
  // The private 127-row corpus covers the representative records only, not the 2026-12 collected batch.
  bank.records=bank.records.filter((record:any)=>!record.batch);
  const held=JSON.parse(readFileSync(privatePath,'utf8'));
  assert.equal(bank.records?.length,127);assert.equal(held.records?.length,127);
  const localOnly={publicEnabled:true,quotationStatus:'approved',finalComplianceStatus:'approved',releaseQaStatus:'approved'};
  privatePreviewMetadata={records:bank.records.map((record:any)=>({...record,...localOnly}))};
  privatePreviewQuotations={records:held.records.map((record:any)=>({...record,...localOnly}))};
}
let fixtures=false;
const types:Record<string,string>={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url||'/','http://localhost');
    if(privatePreview && url.pathname.endsWith('/conjugation-quiz-bank-127.meta.json')){res.setHeader('cache-control','no-store');res.setHeader('content-type','application/json');res.end(JSON.stringify(privatePreviewMetadata));return;}
    if(privatePreview && url.pathname.endsWith('/conjugation-quiz-examples.json')){res.setHeader('cache-control','no-store');res.setHeader('content-type','application/json');res.end(JSON.stringify(privatePreviewQuotations));return;}
    if((fixtures || privatePreview) && url.pathname.endsWith('/drill-quiz-eligibility.json')){res.setHeader('content-type','application/json');res.end('{"records":[]}');return;}
    if(fixtures && url.pathname.endsWith('/conjugation-quiz-bank-127.meta.json')){res.setHeader('content-type','application/json');res.end(JSON.stringify(metadata));return;}
    if(fixtures && url.pathname.endsWith('/conjugation-quiz-examples.json')){res.setHeader('content-type','application/json');res.end(JSON.stringify(quotations));return;}
    const mount=url.pathname.startsWith('/conj/')?'conj':url.pathname.startsWith('/100/')?'packages/hyakunin/dist':null;
    if(!mount || req.method!=='GET'){res.writeHead(404).end();return;}
    const base=path.join(root,mount);
    let file=path.resolve(base,'.'+decodeURIComponent(url.pathname.slice(url.pathname.startsWith('/conj/')?5:4)));
    if(!file.startsWith(base+path.sep) && file!==base){res.writeHead(404).end();return;}
    if((await stat(file)).isDirectory())file=path.join(file,'index.html');
    res.setHeader('content-type',(types[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');
    res.end(await readFile(file));
  }catch{res.writeHead(404).end();}
});
await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
const port=(server.address() as any).port;
if(privatePreview){
  console.log(`Private local preview: http://127.0.0.1:${port}/conj/ (127 approved examples; press Ctrl+C to stop)`);
  await new Promise<void>(resolve=>process.once('SIGINT',resolve));
  await new Promise<void>(resolve=>server.close(()=>resolve()));
  process.exit(0);
}
const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch({headless:true});
if(process.argv.includes('--internal-127-qa')){
  const privatePath=process.env.CONJ_PRIVATE_BANK_PATH;
  assert.ok(privatePath,'CONJ_PRIVATE_BANK_PATH is required for internal quotation QA');
  const held=JSON.parse(readFileSync(privatePath,'utf8'));
  const bank=JSON.parse(readFileSync(path.join(root,'conj/data/conjugation-quiz-bank-127.meta.json'),'utf8'));
  // The private 127-row corpus covers the representative records only, not the 2026-12 collected batch.
  bank.records=bank.records.filter((record:any)=>!record.batch);
  const page=await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/conj/`);
  await page.waitForFunction("!document.getElementById('quizMode').disabled");
  const result=await page.evaluate(({bank,held})=>{
    const gate={quotationStatus:'approved',finalComplianceStatus:'approved',releaseQaStatus:'approved'};
    const prepared={...bank,records:bank.records.map((record:any)=>({...record,...gate,publicEnabled:true}))};
    const payload={records:held.records.map((record:any)=>({...record,...gate}))};
    const resolved=quizAdapter.resolveQuizRecords(prepared,payload,items);
    const seen=new Set(resolved.map((record:any)=>record.exampleId));
    let rendered=0;const renderErrors:string[]=[];
    for(const record of resolved)for(const mode of ['form','type']){
      try{
        document.getElementById('quizMode').value=mode;
        current={...record.tableItem};answered=false;answers={};blankSlots=new Set();
        quizState=quizEngine.createQuizState({example:record,quizMode:mode,choiceScope:'all',supportLevel:0,rowMode:'omitted'});
        quizChoices=mode==='form'?quizEngine.buildFormChoices():quizEngine.buildTypeChoices({example:record,masterEntries:quizMaster,scope:'all'});
        render();
        if(document.querySelectorAll('#exampleText mark').length!==1 || document.querySelectorAll('#formBody > tr').length!==6 || quizChoices.length<2)throw Error('missing marker, row, or choice');
        rendered++;
      }catch(error){renderErrors.push(record.exampleId+':'+mode+':'+String(error));}
    }
    return {items:items.length,resolved:resolved.length,missing:bank.records.filter((record:any)=>!seen.has(record.exampleId)).map((record:any)=>record.exampleId),
      rendered,renderErrors,byPos:Object.fromEntries(['動詞','形容詞','形容動詞','助動詞'].map(pos=>[pos,resolved.filter((record:any)=>record.partOfSpeech===pos).length]))};
  },{bank,held});
  console.log(JSON.stringify(result));
  await page.close();await browser.close();await new Promise<void>(resolve=>server.close(()=>resolve()));
  assert.equal(result.resolved,127,'all human-approved records must link to the current renderer in internal QA');
  assert.equal(result.rendered,254,'all 127 records must render in both modes');
  process.exit(0);
}
const viewports=[{width:360,height:640},{width:375,height:667},{width:375,height:812},{width:390,height:664},{width:768,height:1024},{width:820,height:1180},{width:1180,height:820},{width:1440,height:900}];
const themes=['coffee','matcha','indigo','sumi','sakura'];
// --viewports=820x1180,768x1024 で、画面の大きさを絞る（手元で分けて並行に流すため。CI は全部を見る）。
const onlyViewports=process.argv.find(arg=>arg.startsWith('--viewports='))?.slice('--viewports='.length).split(',');
const selectedViewports=onlyViewports?viewports.filter(v=>onlyViewports.includes(`${v.width}x${v.height}`))
  :process.argv.includes('--smoke')?viewports.slice(0,1):viewports;
if(onlyViewports&&selectedViewports.length!==onlyViewports.length)throw Error('画面の大きさの指定が違います: '+onlyViewports.join(' '));
const expectedCases=selectedViewports.length*themes.length*2*4;
const failures:string[]=[];let cases=0,masterCases=0,realCases=0;
// Windows WebKit's full-page capture can stall; geometry/interaction checks still run.
const output=process.argv.includes('--webkit')?undefined:process.env.CONJ_QUIZ_ARTIFACT_DIR;
// 品詞 select は hidden の互換ブリッジ。画面からは範囲チップ/設定で選ぶため、同じ change 経路を直接起こす。
async function setPos(page:any,value:string){
  await page.evaluate((v:string)=>{const el=document.getElementById('pos') as HTMLSelectElement;el.value=v;el.dispatchEvent(new Event('change'));},value);
}
// 用例の本文が読めない状態。問題バンクの分と、活用表用の用例の分（一覧）の両方を止める。
async function withholdQuotations(target:any){
  for(const name of ['conjugation-quiz-examples.json','drill-quiz-eligibility.json'])
    await target.route('**/'+name,(route:any)=>route.fulfill({contentType:'application/json',body:'{"records":[]}'}));
}
// 出題設定は、閉じたあと（close のとき）に問題を出し直す。待たないと、外された古い選択肢を測ることがある。
async function redrawn(page:any){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0))));
  await page.waitForFunction(()=>!window.ConjRecordSaving);
  // 低い画面では「この設定で始める」と「ヒントを見る」が同じ位置に来る。0.5秒以内の2回目は二度押しとして
  // 受け取らない（noteScreenSwap）ので、人が次を押すまでの時間がたったことにする。
  await page.evaluate('swapPress=null');
}
async function chooseMode(page:any,mode:string){
  if(await page.locator('#quizMode').inputValue()===mode)return;
  if(await page.locator('.quiz-mode-tabs').isVisible())await page.locator(`[data-quiz-mode="${mode}"]`).click();
  else{
    await page.locator('#openQuizModes').click();
    await page.locator(`#studyDialog label:has(input[name="studyMode"][value="${mode}"])`).click();
    await page.locator('#startStudy').click();
    await redrawn(page);
  }
  assert.equal(await page.locator(`[data-quiz-mode="${mode}"]`).getAttribute('aria-pressed'),'true');
  if(await page.locator('#openQuizModes').isVisible())assert.match(await page.locator('#openQuizModes').innerText(),{table:/活用表/,form:/活用形/,type:/活用の種類/,lemma:/終止形/}[mode]);
}
async function setExample(page:any,shown:boolean){
  await page.locator('#rangeChip').click();
  await page.locator('#showExample').setChecked(shown);
  await page.locator('#startStudy').click();
  await redrawn(page);
}
async function setAdvanced(page:any,id:string,value:string){
  await page.locator('#rangeChip').click();
  if(id==='supportLevel')await page.locator('#supportLevel').setChecked(value==='2');
  else{
    if(!await page.locator('#typeDetails').evaluate((el:HTMLDetailsElement)=>el.open))await page.locator('#typeDetails > summary').click();
    await page.selectOption('#'+id,value);
  }
  await page.locator('#startStudy').click();
  await redrawn(page);
}
try{
  // Range sharing uses real UI, separate contexts, and the same four quiz modes.
  // A 320px viewport covers the narrowest UI and a tablet covers the roomy grid.
  for(const width of [320,820]){
    const context=await browser.newContext({viewport:{width,height:width===320?568:1180},reducedMotion:'reduce'});
    const teacher=await context.newPage();
    await teacher.goto(`http://127.0.0.1:${port}/conj/`);
    await teacher.waitForFunction("window.ConjRecordReady && !document.getElementById('quizMode').disabled");
    await teacher.locator('#rangeChip').click();
    await teacher.locator('#rangeDetails summary').click();
    await teacher.locator('#rangeUncheckAll').click();
    assert.equal(await teacher.locator('#rangeCodeGenerate').isDisabled(),true);
    await teacher.locator('input[data-range-group="verb"][value="yodan"]').check();
    assert.match(await teacher.locator('#rangeCount').innerText(),/^1 \/ 41/);
    assert.ok(await teacher.locator('#rangeVerbList label').evaluateAll(labels=>labels.every(el=>el.getBoundingClientRect().height>=44)));
    assert.equal(await teacher.locator('#rangeProgress').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
    await teacher.locator('#teacherRangeDetails > summary').click();
    await teacher.locator('#rangeShareDetails summary').click();
    await teacher.locator('#rangeCodeGenerate').click();
    const code=await teacher.locator('#rangeCodeOutput').innerText();
    const url=await teacher.locator('#rangeShareLink').inputValue();
    assert.equal(new URL(url).searchParams.get('range'),code);
    await teacher.locator('#rangeShowQR').click();
    await teacher.locator('#rangeQRCanvas').waitFor({state:'visible'});
    const qr=await teacher.locator('#rangeQRCanvas').evaluate(el=>{
      const c=el as HTMLCanvasElement;
      return {width:c.width,height:c.height,pixels:Array.from(c.getContext('2d')!.getImageData(0,0,c.width,c.height).data)};
    });
    const {default:jsQR}=await import('jsqr');
    assert.equal(jsQR(new Uint8ClampedArray(qr.pixels),qr.width,qr.height)?.data,url,'range QR contains only the share URL');
    assert.ok(await teacher.locator('#studyDialog .study-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'range dialog no horizontal overflow');
    const studentContext=await browser.newContext({viewport:{width,height:width===320?568:1180}});
    const student=await studentContext.newPage();
    await student.goto(`http://127.0.0.1:${port}/conj/`);
    await student.waitForFunction("window.ConjRecordReady && !document.getElementById('quizMode').disabled");
    await setPos(student,'aux');
    const before=await student.evaluate(()=>({range:localStorage.getItem('conjRangePreferences'),record:localStorage.getItem('katsuyoProtoV37')}));
    await student.goto(url);
    await student.waitForFunction("window.ConjRecordReady && !document.getElementById('quizMode').disabled");
    assert.match(await student.locator('#rangeChip').innerText(),/先生指定/);
    for(const mode of ['table','form','type','lemma']){
      await chooseMode(student,mode);
      assert.equal(await student.evaluate("!!current && ConjRange.verbFamily(current)==='yodan'"),true,mode+' stays inside assigned range');
    }
    await student.locator('#rangeChip').click();
    assert.equal(await student.locator('input[data-range-group="verb"][value="yodan"]').isDisabled(),true);
    await student.locator('#rangeCodeInput').fill('wrong');
    await student.locator('#rangeCodeApply').click();
    assert.equal(await student.locator('#rangeCodeMessage').getAttribute('data-error'),'true');
    assert.equal(await student.evaluate(()=>localStorage.getItem('conjTeacherRangeCode')),code);
    await student.locator('#closeStudy').click();
    await student.reload();
    await student.waitForFunction("window.ConjRecordReady && !document.getElementById('quizMode').disabled");
    assert.match(await student.locator('#rangeChip').innerText(),/先生指定/);
    await student.locator('#rangeChip').click();
    await student.locator('#teacherRangeRelease').click();
    assert.match(await student.locator('#rangeChip').innerText(),/助動詞/);
    assert.deepEqual(await student.evaluate(()=>({range:localStorage.getItem('conjRangePreferences'),record:localStorage.getItem('katsuyoProtoV37')})),before);
    await student.locator('#rangeCodeInput').fill(code);
    await student.locator('#rangeCodeApply').click();
    assert.match(await student.locator('#rangeChip').innerText(),/先生指定/);
    await student.locator('#teacherRangeRelease').click();
    await studentContext.close();await context.close();
    console.log('teacher range: code, URL, QR, restore, four modes, layout and reduced motion '+width+'px PASS');
  }
  // Every published example (the 124 representative ones and the 2026-12 collected batch): each links to the renderer, highlights its
  // reviewed occurrence, and their CHJ works join the single source list.
  const real=await browser.newPage({viewport:{width:375,height:812}});await real.goto(`http://127.0.0.1:${port}/conj/`);
  await real.waitForFunction("!document.getElementById('quizMode').disabled");
  const published=JSON.parse(readFileSync(path.join(root,'conj/data/conjugation-quiz-examples.json'),'utf8')).records;
  const publishedBank=JSON.parse(readFileSync(path.join(root,'conj/data/conjugation-quiz-bank-127.meta.json'),'utf8'));
  assert.equal(published.length,publishedBank.counts.publicEnabled);
  // The drill's own examples join the same pool when their eligibility record allows at least one question.
  const readData=(name:string)=>JSON.parse(readFileSync(path.join(root,'conj/data',name),'utf8')).records;
  const drillFlags=new Map<string,any>(readData('drill-quiz-eligibility.json').map((r:any)=>[r.id,r]));
  const drill=[...readData('aux-examples.json'),...readData('word-examples.json')].map((r:any)=>({...r,flags:drillFlags.get(r.id)})).filter((r:any)=>r.flags.form||r.flags.type);
  assert.ok(drill.length>900,'the drill examples are read');
  // 活用表用の用例には百人一首も入っている。『日本語歴史コーパス』から引いたものとして並べない。
  const creditGroups:string[]=await real.evaluate(()=>[...document.querySelectorAll('li')].filter(li=>li.querySelector('ul')).map(li=>li.textContent||''));
  const chjGroup=creditGroups.filter(text=>text.includes('日本語歴史コーパス'));
  assert.equal(chjGroup.length,1,'one CHJ group in the source list');
  assert.ok(chjGroup[0].includes('源氏物語')&&!chjGroup[0].includes('小倉百人一首'),'the CHJ group must not claim 百人一首');
  const readingAudit=await real.evaluate(()=>{
    const entries=[...quizMasterPractice.lemma,...quizRecords];
    return [...new Map(entries.map(entry=>{
      const item=entry.tableItem,kana=lemmaHeadingText(item),written=lemmaTerminalWritten(item);
      return [item.lemma,{lemma:item.lemma,kana,written,
        correct:quizEngine.evaluateAnswer({quizMode:'lemma',example:entry,selectedLemma:kana,
          expectedLemma:written,historicalKana:kana,kanjiAllowed:!lemmaKanjiOnly(item)}).correct}];
    })).values()];
  });
  assert.equal(readingAudit.length,491,'audit every distinct master and published lemma');
  for(const row of readingAudit){assert.match(row.kana,/^[ぁ-ゖ]+$/u,row.lemma+' must have historical hiragana');assert.equal(row.correct,true,row.lemma+' kana is accepted');}
  assert.equal(readingAudit.find(row=>row.lemma==='御覧ず')?.kana,'ごらんず');
  assert.equal(readingAudit.find(row=>row.lemma==='神妙')?.kana,'しんめうなり');
  assert.equal(readingAudit.find(row=>row.lemma==='渺茫')?.kana,'べうばうたり');
  await chooseMode(real,'lemma');
  await real.setViewportSize({width:375,height:667});
  await real.evaluate(()=>{
    const ex=quizRecords.find(entry=>entry.lemma==='悔ゆ');
    current={...ex.tableItem};answered=false;answers={};blankSlots=new Set();
    quizState=quizEngine.createQuizState({example:ex,quizMode:'lemma',choiceScope:'near',supportLevel:0,rowMode:'omitted'});
    quizState.masteryStage=0;quizChoices=[];render();
  });
  assert.ok(await real.locator('#exampleText').evaluate(el=>el.getBoundingClientRect().height<=312),'long terminal example must stay within its mobile height budget');
  assert.equal(await real.locator('#exampleText mark').evaluate(el=>el.getClientRects().length),1,'long example keeps the marked word together');
  assert.equal(await real.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'long terminal example must not widen the page');
  await real.evaluate(()=>{
    const ex=quizRecords.find(entry=>entry.lemma==='御覧ず');
    current={...ex.tableItem};answered=false;answers={};blankSlots=new Set();
    quizState=quizEngine.createQuizState({example:ex,quizMode:'lemma',choiceScope:'near',supportLevel:0,rowMode:'omitted'});
    quizState.masteryStage=0;quizChoices=[];render();
  });
  await real.locator('#quizLemmaInput').fill('ごらんず');await real.locator('#check').click();
  await real.waitForFunction(()=>!window.ConjRecordSaving&&document.getElementById('feedback')?.textContent?.startsWith('正解'));
  assert.match(await real.locator('#feedback').innerText(),/^正解/,'quoted 御覧ず accepts ごらんず through the actual UI');
  assert.deepEqual(await real.evaluate('quizRecords.map(r=>r.exampleId)'),[...published.map((r:any)=>r.exampleId),...drill.map((r:any)=>'drill:'+r.id)],'all published and allowed drill examples resolve at runtime');
  assert.equal(await real.evaluate("quizRecords.some(r=>r.exampleId==='aux-289'||r.exampleId==='aux-290')"),false,'未確認 examples stay held');
  await chooseMode(real,'form');
  for(const pos of ['verb','adj','adjv','aux']){
    await setPos(real,pos);
    await real.locator('#quizPrompt').waitFor({state:'visible'});
    assert.notEqual(await real.evaluate('quizState.example.origin'),'master',`published example is used for ${pos}`);
    assert.equal(await real.locator('#exampleText mark').count(),1,`one marked target for ${pos}`);
    const displayedTarget=await real.evaluate(()=>{
      const ex=quizState.example;
      return ex.source==='今昔物語集'
        ?ex.originalTarget.replace(/[ァ-ヶヽヾ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60))
        :ex.originalTarget;
    });
    assert.equal(await real.locator('#exampleText mark').innerText(),displayedTarget,`marked text is the displayed target for ${pos}`);
    // 百人一首の歌には番号と作者を添える。ほかの用例は作品名だけ。どちらが出るかは引いた問題で変わる。
    const foot=await real.evaluate(()=>{
      const {source,tableItem:{poem}}=quizState.example;
      return poem?`小倉百人一首 ${kansuji(poem)}番（${poemAuthors[poem]}）`:source;
    });
    assert.equal(await real.locator('#exampleFoot').innerText(),foot,`source line under the example for ${pos}`);
  }
  // 抽選しだいで見落とさないよう、全用例を1件ずつ描いて、印と出典の行を確かめる。
  const drawn=await real.evaluate(()=>{
    const wrong:string[]=[];let poems=0;
    for(const ex of quizRecords){
      current={...ex.tableItem};answered=false;answers={};blankSlots=new Set();
      quizState=quizEngine.createQuizState({example:ex,quizMode:'form',choiceScope:'near',supportLevel:0,rowMode:'omitted'});
      quizState.masteryStage=0;quizChoices=[];render();
      const marks=document.querySelectorAll('#exampleText mark').length,foot=document.getElementById('exampleFoot')!.textContent;
      const {poem}=ex.tableItem,line=poem?`小倉百人一首 ${kansuji(poem)}番（${poemAuthors[poem]}）`:ex.source;
      if(poem)poems++;
      if(marks!==1||foot!==line||!foot||foot.includes('undefined')||foot.includes('（）'))wrong.push(`${ex.exampleId}: ${marks} ${foot} / ${line}`);
    }
    return {wrong,poems,total:quizRecords.length};
  });
  assert.deepEqual(drawn.wrong,[],'every example has one marked target and its own source line');
  assert.ok(drawn.poems>0&&drawn.poems<drawn.total,'both poems and prose are drawn');
  await chooseMode(real,'form');
  // Repeated targets keep the reviewed occurrence (aux-013 and aux-055 use the second match).
  for(const [id,occurrence] of [['aux-012',0],['aux-013',1],['aux-054',0],['aux-055',1]] as const){
    assert.equal(await real.evaluate(`quizRecords.find(r=>r.exampleId==='${id}').targetOccurrence`),occurrence,id);
  }
  const credits=await real.locator('#sourceCreditsList').innerText();
  assert.match(credits,/日本語歴史コーパス/);
  for(const work of new Set([...published.map((r:any)=>r.source),...drill.filter((r:any)=>r.origin==='chj').map((r:any)=>r.work)])) assert.ok(credits.includes(`『${work}』`),`source list includes ${work}`);
  await real.close();
  // With the quotation payload withheld, the public table still supplies usable practice.
  const empty=await browser.newPage({viewport:{width:375,height:812}});
  await withholdQuotations(empty);
  await empty.goto(`http://127.0.0.1:${port}/conj/`);
  await empty.waitForFunction("!document.getElementById('quizMode').disabled");
  assert.deepEqual(await empty.evaluate('({form:quizMasterPractice.form.length,type:quizMasterPractice.type.length,lemma:quizMasterPractice.lemma.length})'),
    {form:124,type:180,lemma:180},'the actual runtime must include every cleared source example');
  assert.equal(await empty.locator('.quiz-mode-tabs button').count(),4,'all modes exist in the main card');
  assert.ok(await empty.locator('.quiz-mode-tabs').isVisible() || await empty.locator('#openQuizModes').isVisible(),'mode entry is visible on the main screen');
  await setExample(empty,false);
  await chooseMode(empty,'form');await empty.locator('#quizPrompt').waitFor({state:'visible'});
  assert.equal(await empty.locator('#quizEmpty').isHidden(),true);
  assert.equal(await empty.locator('#quizChoices button').count(),6);
  assert.equal(await empty.evaluate('quizRecords.length'),0,'withheld payload leaves no quoted records');
  assert.equal(await empty.evaluate('quizState.example.origin'),'master');
  assert.equal(await empty.locator('#quizPrompt').innerText(),'例文の部分の活用形を答えなさい。');
  assert.equal(await empty.locator('#quizPrompt .quiz-target-swatch').innerText(),'','shading sample contains no answer text');
  assert.equal(await empty.getByRole('img',{name:'網掛け',exact:true}).count(),1,'shading sample has an accessible description');
  assert.equal(await empty.locator('#quizPrompt .quiz-target-swatch').evaluate(el=>getComputedStyle(el).backgroundImage),
    await empty.locator('#exampleText mark').evaluate(el=>getComputedStyle(el).backgroundImage),
    'prompt sample matches the marked example');
  assert.equal(await empty.locator('#examplePanel').isVisible(),true,'original sentence is visible '+JSON.stringify(await empty.evaluate('({example:current.example,target:current.target,display:document.getElementById("examplePanel").style.display,rect:document.getElementById("examplePanel").getBoundingClientRect().toJSON()})')));
  assert.equal(await empty.locator('#exampleText mark').count(),1,'one marked target');
  assert.equal(await empty.locator('#tablePanel').isVisible(),false,'table begins hidden without leaving a blank frame');
  if(output){await mkdir(output,{recursive:true});await empty.screenshot({path:path.join(output,'master-form-mobile.png'),fullPage:true,timeout:15000});}
  const formAnswer=await empty.evaluate('quizState.example.form');
  await empty.locator('#quizChoices button').evaluateAll((buttons,value)=>{(buttons.find(b=>(b as HTMLElement).dataset.canonical===value) as HTMLButtonElement).click();},formAnswer);
  await empty.waitForFunction(()=>!window.ConjRecordSaving);
  assert.match(await empty.locator('#feedback').innerText(),/^正解/);
  assert.equal(await empty.locator('#quizChoices .is-correct').count(),1);
  assert.match(await empty.evaluate('stats.quiz.events.at(-1).exampleId'),/^master:form:/);
  await empty.locator('#next').click();
  await empty.locator('#reveal').click();
  assert.equal(await empty.locator('#tablePanel').getAttribute('data-support'),'partial');
  assert.equal(await empty.locator('#tablePanel').isVisible(),true);
  await empty.locator('#reveal').click();
  assert.equal(await empty.locator('#tablePanel').getAttribute('data-support'),'full');
  await chooseMode(empty,'type');
  assert.equal(await empty.evaluate('quizState.example.origin'),'master');
  assert.ok(await empty.locator('#quizChoices button').count()>=2);
  assert.equal(await empty.evaluate('quizState.choiceScope'),'near');
  assert.equal(await empty.evaluate('quizState.shortLabels'),false);
  assert.equal(await empty.evaluate('document.querySelector("#quizChoices .quiz-choice-label").textContent===quizChoices[0].formalLabel'),true);
  assert.equal(await empty.locator('#examplePanel').isVisible(),true);
  assert.equal(await empty.locator('#exampleText mark').count(),1);
  const typeAnswer=await empty.evaluate('quizChoices.find(c=>c.canonicals.includes(quizState.example.conjugationType)).canonical');
  await empty.locator('#quizChoices button').evaluateAll((buttons,value)=>{(buttons.find(b=>(b as HTMLElement).dataset.canonical===value) as HTMLButtonElement).click();},typeAnswer);
  await empty.waitForFunction(()=>!window.ConjRecordSaving);
  assert.match(await empty.locator('#feedback').innerText(),/^正解/);
  assert.match(await empty.evaluate('stats.quiz.events.at(-1).exampleId'),/^master:type:/);
  if(output)await empty.screenshot({path:path.join(output,'master-type-mobile.png'),fullPage:true,timeout:15000});
  // Terminal-form text grading is independently recorded, with a visible kana-only warning.
  await chooseMode(empty,'lemma');
  await empty.setViewportSize({width:375,height:667}); // iPhone SE2 CSS viewport
  assert.equal(await empty.evaluate("lemmaHeadingText({lemma:'死ぬ'})"),'しぬ','approved verb must retain its kana-only answer alternative');
  assert.equal(await empty.evaluate("lemmaHeadingText({lemma:'蹴る'})"),'ける','approved verb must retain its kana-only answer alternative');
  assert.equal(await empty.evaluate("quizEngine.evaluateAnswer({quizMode:'lemma',example:{},selectedLemma:'しぬ',expectedLemma:'死ぬ',historicalKana:lemmaHeadingText({lemma:'死ぬ'})}).correct"),true,'死ぬ and しぬ must both be accepted');
  async function assertLemmaCenter(page:any,phase:string){
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const rects=await page.evaluate(()=>{
      const box=(selector:string)=>{const r=document.querySelector(selector)!.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,center:(r.left+r.right)/2};};
      const card=box('main.card'),example=box('#examplePanel'),input=box('#quizLemmaInput'),table=box('#tablePanel');
      return {card,example,input,table,text:box('#exampleText'),source:box('#exampleFoot'),
        sourceWritingMode:getComputedStyle(document.getElementById('exampleFoot')!).writingMode,
        tableVisible:getComputedStyle(document.getElementById('tablePanel')!).display!=='none',
        areas:getComputedStyle(document.querySelector('main.card .study-layout')!).gridTemplateAreas,
        overflow:document.documentElement.scrollWidth>window.innerWidth+1,
        graded:document.querySelector('main.card')!.classList.contains('quiz-lemma-graded'),
        fontSize:parseFloat(getComputedStyle(document.getElementById('exampleText')!).fontSize)};
    });
    if(rects.tableVisible){
      assert.match(rects.areas,/"example table".*"quiz quiz"/s,phase+' revealed table must be next to example');
      assert.ok(rects.table.left>=rects.example.right-1,phase+' revealed table must be on the right');
      if(!rects.graded){
        assert.equal(await page.locator('.quiz-example-form-bubble').count(),0,phase+' hint does not show grading bubble');
        assert.equal(await page.locator('#formBody > tr.quiz-lemma-terminal-answer').count(),0,phase+' hint does not reveal yellow answer');
        assert.ok(rects.table.bottom<=rects.input.top+1,phase+' input follows side-by-side hint table');
      }else{
      assert.equal(await page.locator('#formBody > tr.quiz-lemma-terminal-answer').count(),1,'terminal answer is highlighted');
      assert.ok((await page.locator('#formBody > tr').nth(2).getAttribute('class'))?.includes('quiz-lemma-terminal-answer'));
      const markers=page.locator('#formBody > tr.quiz-lemma-example-form .quiz-example-form-bubble');
      assert.equal(await markers.count(),1,phase+' shows exactly one example-form bubble');
      assert.equal(await markers.locator('.quiz-example-form-bubble-text').innerText(),'例文はこれ',phase+' shows the requested marker text');
      const actualRow=await page.locator('#formBody > tr.quiz-lemma-example-form').evaluate(tr=>Array.from(tr.parentElement!.children).indexOf(tr));
      const expectedForm=await page.evaluate('quizState.example.form');
      assert.equal(actualRow,['未然形','連用形','終止形','連体形','已然形','命令形'].indexOf(expectedForm),
        phase+' bubble points to the form used in the example, not automatically the terminal form');
      }
    }else{
      assert.match(rects.areas,/"example".*"quiz".*"table"/s,phase+' initial hidden table must stay stacked');
      assert.ok(Math.abs(rects.example.center-rects.card.center)<5,phase+' example must be centered');
    }
    assert.ok(rects.fontSize>=16,phase+' example must stay readable');
    assert.equal(rects.sourceWritingMode,'vertical-rl',phase+' source must be vertical');
    assert.ok(rects.source.right<=rects.text.left-1,phase+' source must stay beside the example without overlap');
    assert.ok(Math.abs(rects.input.center-rects.card.center)<5,phase+' input must be centered');
    assert.equal(rects.overflow,false,phase+' must not cause horizontal scroll');
  }
  async function setTerminalQuestion(id:string){
    await empty.evaluate((itemId:string)=>{
      const ex=quizMasterPractice.lemma.find((entry:any)=>entry.itemId===itemId);
      if(!ex)throw Error('missing cleared master lemma example for '+itemId);
      current={...ex.tableItem};answers={};selected=null;answered=false;blankSlots=new Set();
      quizState=quizEngine.createQuizState({example:ex,quizMode:'lemma',choiceScope:'near',supportLevel:0,rowMode:'omitted'});
      quizState.masteryStage=0;quizChoices=[];render();
    },id);
    assert.equal(await empty.locator('#quizLemmaInput').isVisible(),true,'typed lemma input shown');
    assert.equal(await empty.locator('#quizChoices').isVisible(),false,'classification choices hidden');
  }
  await setTerminalQuestion('nu_verb');
  assert.equal(await empty.locator('.quiz-example-form-bubble').count(),0,'bubble is absent before grading');
  await assertLemmaCenter(empty,'initial mobile lemma');
  assert.equal(await empty.locator('#quizLemmaResultIcon').isHidden(),true,'grade mark begins hidden');
  assert.equal(await empty.locator('#quizLemmaKanjiBan').isVisible(),true,'寝 must warn 漢字不可');
  assert.equal(await empty.locator('#quizLemmaKanjiBan').innerText(),'漢字不可');
  await empty.locator('#reveal').click();
  await assertLemmaCenter(empty,'first hint');
  assert.equal(await empty.locator('#formBody > tr').nth(2).getAttribute('class').then(s=>s?.includes('quiz-masked')),true,'terminal row stays masked with hint');
  await empty.locator('#reveal').click();
  await assertLemmaCenter(empty,'second hint');
  assert.equal(await empty.locator('#formBody > tr').nth(2).getAttribute('class').then(s=>s?.includes('quiz-masked')),true,'terminal row stays masked after second hint');
  assert.equal(await empty.locator('#quizLemmaKanjiBan').isVisible(),true,'kana-only warning stays present after hints');
  await empty.evaluate(()=>{void navigator.locks.request('koten:conj-record',()=>new Promise<void>(resolve=>{window.syntheticReleaseAnswer=resolve;}));});
  await empty.waitForFunction(()=>typeof window.syntheticReleaseAnswer==='function');
  await empty.locator('#quizLemmaInput').fill('寝');await empty.locator('#check').click();
  await empty.waitForFunction(()=>window.ConjRecordSaving===true);
  assert.equal(await empty.evaluate(()=>{const before=current.id;nextQuestion();return current.id===before;}),true,'next question waits for the answer to be persisted');
  await empty.evaluate(()=>window.syntheticReleaseAnswer());
  await empty.waitForFunction(()=>!window.ConjRecordSaving&&document.getElementById('feedback')?.textContent?.startsWith('不正解'));
  assert.match(await empty.locator('#feedback').innerText(),/^不正解/,'bare 寝 is insufficient');
  assert.equal(await empty.locator('#quizLemmaResultIcon').isVisible(),true,'grade mark should appear after wrong answer');
  assert.equal(await empty.locator('#quizLemmaResultIcon').getAttribute('alt'),'不正解');
  assert.match(await empty.locator('#quizLemmaResultText').innerText(),/^不正解/);
  await assertLemmaCenter(empty,'graded wrong');
  await empty.setViewportSize({width:320,height:568});
  await assertLemmaCenter(empty,'iPhone SE compact graded');
  await empty.setViewportSize({width:375,height:812});
  await setTerminalQuestion('nu_verb');
  await empty.locator('#quizLemmaInput').fill('ぬ');await empty.locator('#check').click();
  await empty.waitForFunction(()=>!window.ConjRecordSaving&&document.getElementById('feedback')?.textContent?.startsWith('正解'));
  assert.match(await empty.locator('#feedback').innerText(),/^正解/);
  assert.equal(await empty.locator('#quizLemmaResultIcon').isVisible(),true);
  assert.equal(await empty.locator('#quizLemmaResultIcon').getAttribute('alt'),'正解');
  assert.equal(await empty.locator('#quizLemmaResultText').innerText(),'正解');
  assert.equal(await empty.locator('#feedback').isVisible(),false,'terminal mode uses only the input status');
  assert.equal(await empty.locator('.quiz-lemma-heading label').isVisible(),false,'redundant terminal heading is hidden');
  assert.equal(await empty.getByLabel('終止形の解答').count(),1,'answer retains its accessible name');
  assert.equal(await empty.locator('#quizLemmaInput').evaluate(el=>getComputedStyle(el).backgroundColor),
    await empty.locator('#formBody > tr').nth(2).locator('td').first().evaluate(el=>getComputedStyle(el).backgroundColor),
    'correct input and terminal answer row share the yellow background');
  await assertLemmaCenter(empty,'graded correct');
  // Simulate a sentence in the 連体形: the yellow terminal row must remain separate.
  await empty.evaluate(()=>{quizState.example.form='連体形';renderQuizUI();});
  await assertLemmaCenter(empty,'example form differs from terminal form');
  assert.equal(await empty.locator('#formBody > tr.quiz-lemma-terminal-answer.quiz-lemma-example-form').count(),0,
    'the terminal highlight and the sentence-form marker are independent');
  await empty.setViewportSize({width:320,height:568});
  await assertLemmaCenter(empty,'compact graded correct');
  await empty.setViewportSize({width:375,height:812});
  assert.equal(await empty.evaluate('stats.quiz.events.at(-1).quizMode'),'lemma');
  await setTerminalQuestion('ku');
  assert.equal(await empty.locator('#quizLemmaKanjiBan').isVisible(),true,'来 must warn 漢字不可');
  await empty.locator('#quizLemmaInput').fill('来');await empty.locator('#check').click();
  await empty.waitForFunction(()=>!window.ConjRecordSaving&&document.getElementById('feedback')?.textContent?.startsWith('不正解'));
  assert.match(await empty.locator('#feedback').innerText(),/^不正解/);
  await setTerminalQuestion('ku');
  await empty.locator('#quizLemmaInput').fill('く');await empty.locator('#check').click();
  await empty.waitForFunction(()=>!window.ConjRecordSaving&&document.getElementById('feedback')?.textContent?.startsWith('正解'));
  assert.match(await empty.locator('#feedback').innerText(),/^正解/);
  await setTerminalQuestion('kohu');
  // The already-approved example has an ambiguous suffix; never invent a row.
  assert.equal(await empty.evaluate('quizState.example.form'),null,'unknown example form stays unlabelled');
  assert.equal(await empty.locator('#quizLemmaKanjiBan').isHidden(),true,'ordinary inflected kanji spelling is allowed');
  assert.equal(await empty.locator('#quizLemmaNote').innerText(),'歴史的仮名遣いの平仮名でもOK');
  assert.match(await empty.locator('#quizLemmaNote').evaluate(el=>getComputedStyle(el).fontFamily),/Zen Maru Gothic/);
  await empty.locator('#quizLemmaInput').fill('こふ');
  await empty.locator('#quizLemmaInput').press('Enter');
  await empty.waitForFunction(()=>!window.ConjRecordSaving&&document.getElementById('feedback')?.textContent?.startsWith('正解'));
  assert.match(await empty.locator('#feedback').innerText(),/^正解/,'historical hiragana is accepted by Enter');
  assert.equal(await empty.locator('.quiz-example-form-bubble').count(),0,'unverified form receives no misleading bubble');
  assert.equal(await empty.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'),true,'lemma input does not overflow mobile viewport');
  await empty.setViewportSize({width:375,height:812});
  for(const pos of ['verb','adj','adjv','aux']){
    await setPos(empty,pos);
    for(const mode of ['form','type']){
      await chooseMode(empty,mode);
      assert.equal(await empty.locator('#quizEmpty').isHidden(),true,`master ${mode} ${pos}`);
      assert.equal(await empty.evaluate('quizState.example.origin'),'master');
      assert.ok(await empty.locator('#quizChoices button').count()>=2,`master choices ${mode} ${pos}`);
    }
  }
  await setPos(empty,'verb');
  await chooseMode(empty,'table');assert.ok(await empty.locator('#formBody > tr').count()===6);
  await empty.locator('#rangeChip').click();await empty.locator('#studyDialog label:has(input[name="studyMode"][value="type"])').click();await empty.locator('#startStudy').click();
  // 記録の保存を待ってから切り替わることがある。
  await empty.locator('[data-quiz-mode="type"][aria-pressed="true"]').waitFor({timeout:3000});
  await redrawn(empty);
  assert.equal(await empty.locator('#quizEmpty').isHidden(),true);
  await chooseMode(empty,'table');
  assert.equal(await empty.locator('#showExample').isChecked(),false,'drill example preference is preserved');
  assert.equal(await empty.locator('#showExample').isEnabled(),true,'drill example control is restored');
  await setExample(empty,true);
  assert.equal(await empty.locator('#examplePanel').isVisible(),true,'drill example control still works');
  await chooseMode(empty,'type');await setPos(empty,'verb');
  await empty.evaluate(()=>{forgetLevels();stats.quiz.events=Array.from({length:20},(_,i)=>({exampleId:'mastery-'+i,quizMode:'type',partOfSpeech:'動詞',correct:true,maxHintLevel:0}));startSession();});
  assert.equal(await empty.evaluate('quizState.choiceScope'),'part_of_speech');
  assert.equal(await empty.evaluate('quizState.shortLabels'),true);
  assert.equal(await empty.evaluate('quizState.rowMode'),'select','level 4 asks the verb row');
  assert.equal(await empty.locator('#levelBadge').innerText(),'用言 レベル4');
  await empty.locator('#levelBadge').click();
  assert.match(await empty.locator('#levelSteps [aria-current]').innerText(),/いまここ\s*4/);
  await empty.locator('#closeLevelDialog').click();
  assert.equal(await empty.evaluate('document.querySelector("#quizChoices .quiz-choice-label").textContent===quizChoices[0].label'),true);
  await empty.close();
  for(const viewport of selectedViewports){
    // Every published example at this width: one mark on the target, no sideways scroll,
    // the hint button stays on screen and the example does not run under the choices.
    const realContext=await browser.newContext({viewport,isMobile:viewport.width<701,hasTouch:viewport.width<701});
    const realErrors:string[]=[];
    // 用例は1700件ほどあるので、2つのモードを半分ずつ、4ページで同時に見る。
    await Promise.all([['form',0],['form',1],['type',0],['type',1]].map(async ([mode,part]:any)=>{
      const realPage=await realContext.newPage();realPage.on('pageerror',error=>realErrors.push(error.message));
      await realPage.addInitScript(()=>localStorage.setItem('conjInstallNoticeDismissed','true'));
      await realPage.goto(`http://127.0.0.1:${port}/conj/`);
      await realPage.waitForFunction("!document.getElementById('quizMode').disabled");
      await realPage.evaluate('document.fonts.ready');
      await chooseMode(realPage,mode);
      const problems=await realPage.evaluate(async({mode,part})=>{
        const out:string[]=[];
        const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const keys:Record<string,string>={'動詞':'verb','形容詞':'adj','形容動詞':'adjv','助動詞':'aux'};
        const all=quizRecords;
        // A record held for one question kind (holdReasons) is only asked in the other.
        for(const record of all.filter((r:any)=>mode==='form'?r.formQuizEligible===true:r.typeQuizEligible===true).filter((_:any,i:number)=>i%2===part)){
          // Narrow the pool to one record so the real picker and renderer show it.
          quizRecords=[record];(document.getElementById('pos') as HTMLSelectElement).value=keys[record.partOfSpeech];
          nextQuestion();await frames();
          const id=record.exampleId+' '+mode;
          if(quizState?.example?.exampleId!==record.exampleId){out.push(id+': not shown');continue;}
          const marks=document.querySelectorAll('#exampleText mark');
          const expectedTarget=record.source==='今昔物語集'
            ? record.originalTarget.replace(/[ァ-ヶヽヾ]/g,(c:string)=>String.fromCharCode(c.charCodeAt(0)-0x60)) : record.originalTarget;
          if(marks.length!==1||marks[0].textContent!==expectedTarget) out.push(id+': mark');
          if(record.source==='今昔物語集' && /[ァ-ヶヽヾ]/.test(document.getElementById('exampleText')!.textContent!)) out.push(id+': katakana remains');
          if(record.partOfSpeech==='助動詞' && record.lemma==='ず' && document.getElementById('trackLeft')!.dataset.trackNote!=='（ザリ活用）') out.push(id+': incorrect supplementary heading');
          if(document.documentElement.scrollWidth>innerWidth+1) out.push(id+': horizontal overflow');
          const text=document.getElementById('exampleText')!.getBoundingClientRect();
          const choices=document.getElementById('quizChoices')!.getBoundingClientRect();
          // Vertical text grows leftwards, so a too-narrow column clips without any page scroll.
          const card=document.querySelector('main.card')!.getBoundingClientRect();
          for(const [name,box] of [['example',text],['work name',document.getElementById('exampleFoot')!.getBoundingClientRect()]] as const){
            if(box.left<card.left-1||box.right>card.right+1||box.left<0) out.push(id+': '+name+' outside the card');
          }
          const sideBySide=choices.left>=text.right-1||text.left>=choices.right-1;
          if(!sideBySide && text.bottom>choices.top+1 && text.top<choices.bottom-1) out.push(id+': example under choices');
        }
        quizRecords=all;
        return out;
      },{mode,part});
      assert.deepEqual(problems,[],`${viewport.width}x${viewport.height} real ${mode}`);
      if(mode==='form'&&part===0){
        // 活用形の問いは、採点すると正解の行の横に短い理由、結果の下に理由の文を出す。吹き出しの語と表の幅の組ごとに、本文の長い1件で見る。
        // 採点は記録を書く。同時に採点する「難」の検査と記録が混ざらないよう、別のコンテキストで開く。
        const reasonContext=await browser.newContext({viewport,isMobile:viewport.width<701,hasTouch:viewport.width<701});
        const reasonPage=await reasonContext.newPage();reasonPage.on('pageerror',error=>realErrors.push(error.message));
        await reasonPage.addInitScript(()=>localStorage.setItem('conjInstallNoticeDismissed','true'));
        await reasonPage.goto(`http://127.0.0.1:${port}/conj/`);
        await reasonPage.waitForFunction("!document.getElementById('quizMode').disabled");
        await chooseMode(reasonPage,'form');
        const reasons=await reasonPage.evaluate(async()=>{
          const all=quizRecords,out:string[]=[],names=['未然形','連用形','終止形','連体形','已然形','命令形'],seen=new Set<string>();let shown=0;
          for(const record of all.filter((r:any)=>r.formQuizEligible).sort((a:any,b:any)=>b.quotationExcerpt.length-a.quotationExcerpt.length)){
            const kind=record.formReasonTag+(record.tableItem.forms2?'2':'1')+(record.hardNote?'難':'');
            if(seen.has(kind))continue;seen.add(kind);
            quizRecords=[record];(document.getElementById('pos') as HTMLSelectElement).value=({'動詞':'verb','形容詞':'adj','形容動詞':'adjv'} as any)[record.partOfSpeech]??'aux';
            (window as any).startSession();nextQuestion();shown++;
            if(document.querySelector('.quiz-example-form-bubble,.quiz-form-reason'))out.push(record.exampleId+': reason before grading');
            (document.querySelector('#quizChoices button') as HTMLButtonElement).click();
            for(let t=0;t<1500&&(!quizState.answered||(window as any).ConjRecordSaving);t++)await new Promise(resolve=>setTimeout(resolve,20));if(!quizState.answered||(window as any).ConjRecordSaving)throw Error(record.exampleId+': not graded and saved within 30 s');
            for(let i=0;i<4;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
            const bubbles=[...document.querySelectorAll('.quiz-example-form-bubble')],bubble=bubbles[0];
            if(bubbles.length!==1){out.push(record.exampleId+': '+bubbles.length+' bubbles');continue;}
            if(names[[...document.querySelectorAll('#formBody > tr')].indexOf(bubble.closest('tr')!)]!==record.form)out.push(record.exampleId+': bubble on another row');
            if(bubble.textContent!==record.formReasonTag.replace(' ','')+(record.hardNote?'難':''))out.push(record.exampleId+': bubble '+bubble.textContent);
            const text=document.getElementById('feedback')!.textContent!;
            if(text.endsWith(record.formReason)===!!record.hardNote||!text.includes('正答：'+record.form))out.push(record.exampleId+': feedback '+text);
            const b=bubble.getBoundingClientRect();if(b.left<0||b.right>innerWidth+0.5)out.push(record.exampleId+': cut off at the screen edge');
            if(document.documentElement.scrollWidth>innerWidth+1)out.push(record.exampleId+': horizontal overflow');
          }
          quizRecords=all;
          return {out,shown};
        });
        await reasonContext.close();
        assert.deepEqual(reasons.out,[],`${viewport.width}x${viewport.height} form reasons`);
        assert.ok(reasons.shown>50,'form reasons shown '+reasons.shown);
      }
      if(mode==='type'&&part===0){
        // 「難」の用例は、答え合わせで印と解説を出す。活用形が1つに決まらないものは、1つに決めて示さず、当てはまりうる2つを書く。
        const openForms=async(lemma:boolean)=>realPage.evaluate(async(lemma:boolean)=>{
          const all=quizRecords,out:string[]=[],names=['未然形','連用形','終止形','連体形','已然形','命令形'];let shown=0;
          for(const record of all.filter((r:any)=>r.hardNote&&!(lemma&&r.formDisputed))){
            quizRecords=[record];(document.getElementById('pos') as HTMLSelectElement).value=({'動詞':'verb','形容詞':'adj'} as any)[record.partOfSpeech]??'aux';
            // 10問の区切りで結果画面に替わらないよう、1問ごとに始め直す。
            (window as any).startSession();nextQuestion();shown++;
            if(lemma){quizState.selectedAnswer='あ';(window as any).gradeQuiz();}
            else (document.querySelector('#quizChoices button') as HTMLButtonElement).click();
            for(let t=0;t<1500&&(!quizState.answered||(window as any).ConjRecordSaving);t++)await new Promise(resolve=>setTimeout(resolve,20));if(!quizState.answered||(window as any).ConjRecordSaving)throw Error(record.exampleId+': not graded and saved within 30 s');
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            const id=record.exampleId+(lemma?' lemma':' type'),event=stats.quiz.events.at(-1);
            if(quizState.example.exampleId!==record.exampleId||event.exampleId!==record.exampleId)out.push(id+': not shown');
            if(record.formCandidates&&event.form!==null)out.push(id+': form recorded');
            if(record.formCandidates&&document.querySelector('#formBody .quiz-answer'))out.push(id+': one form is marked');
            const marked=[...document.querySelectorAll('#formBody > tr')].flatMap((tr,i)=>{const bubble=tr.querySelector('.quiz-example-form-bubble');return bubble?[names[i]+bubble.textContent]:[];});
            const {labels}=record.hardNote;
            const expected=lemma?names.filter(f=>(record.formCandidates||[record.form]).includes(f)).map(f=>f+(labels?.[f]?.join('')??(record.formCandidates?'どちらか':'例文はこれ'))+'難'):[];
            if(marked.join()!==expected.join())out.push(id+': bubble '+marked);
            const note=document.getElementById('quizHardNote')!;
            const head=record.formCandidates?record.formCandidates.join('か')+'か、この例文では活用形を特定できない「'+record.originalTarget+'」です':'この例文の「'+record.originalTarget+'」は'+record.form+'です';
            if(note.textContent!=='難'+head+record.hardNote.text||!note.getClientRects().length)out.push(id+': note '+note.textContent);
            if(getComputedStyle(note).textAlign!=='left')out.push(id+': note is not left-aligned');
            for(const e of [note,...document.querySelectorAll('.quiz-example-form-bubble,.quiz-example-form-bubble .hard-badge')]){const b=e.getBoundingClientRect();if(b.left<0||b.right>innerWidth+0.5)out.push(id+': cut off at the screen edge '+e.className);}
            if(document.documentElement.scrollWidth>innerWidth+1)out.push(id+': horizontal overflow');
          }
          quizRecords=all;
          return {out,shown};
        },lemma);
        const openType=await openForms(false);
        await chooseMode(realPage,'lemma');
        const openLemma=await openForms(true);
        const open=published.map((r:any)=>publishedBank.records.find((b:any)=>b.exampleId===r.exampleId)).filter((r:any)=>r.hardNote).length+drill.filter((r:any)=>r.flags.hardNote).length;
        assert.deepEqual([...openType.out,...openLemma.out],[],'open forms');
        assert.deepEqual([openType.shown,openLemma.shown],[open,open-publishedBank.counts.supplement2026_12.formDisputed]);
      }
      if(part===0)realCases+=published.filter((r:any)=>{const m=publishedBank.records.find((b:any)=>b.exampleId===r.exampleId);return mode==='form'?m.formQuizEligible:m.typeQuizEligible;}).length
        +drill.filter((r:any)=>mode==='form'?r.flags.form:r.flags.type).length;
    }));
    assert.deepEqual(realErrors,[],`page errors with published examples ${viewport.width}`);
    await realContext.close();
    const context=await browser.newContext({viewport,isMobile:viewport.width<701,hasTouch:viewport.width<701});
    // The 百人一首・table practice below runs with the quotation payload withheld.
    await withholdQuotations(context);
    const page=await context.newPage();const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>localStorage.setItem('conjInstallNoticeDismissed','true'));
    await page.goto(`http://127.0.0.1:${port}/conj/`);
    await page.waitForFunction("!document.getElementById('quizMode').disabled");
    await page.evaluate('document.fonts.ready');
    for(const theme of themes){
      await page.evaluate(`applyConjTheme('${theme}')`);
      for(const mode of ['form','type']){
        await chooseMode(page,mode);
        assert.equal(await page.evaluate('quizState.example.origin'),'master',`${viewport.width} ${theme} ${mode}`);
        assert.equal(await page.locator('#quizEmpty').isHidden(),true);
        assert.equal(await page.locator('#exampleText mark').count(),1);
        assert.equal(await page.locator('#tablePanel').isVisible(),false);
        assert.ok(await page.locator('#quizChoices button').count()>=2);
        assert.equal(await page.evaluate('document.documentElement.scrollWidth>innerWidth+1'),false,'master horizontal overflow');
        const action=await page.locator('#reveal').boundingBox();
        assert.ok(action && action.y+action.height<=viewport.height+1,'master action stays in view');
        masterCases++;
      }
    }
    // Real 百人一首 sentences never run under the answer buttons, the buttons
    // stay reachable after a hint or an answer, and choices keep a fixed order.
    const sweep=await page.evaluate(async()=>{
      const w=window as any;
      const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      // Smooth scrolling needs a moment; wait until the button is on screen or give up.
      const onScreen=async(id:string)=>{for(let t=0;t<30;t++){if(document.getElementById(id)!.getBoundingClientRect().bottom<=innerHeight+1)return true;await new Promise(resolve=>setTimeout(resolve,50));}return false;};
      const overlap=(a:DOMRect,b:DOMRect)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
      const problems:string[]=[];let checked=0;
      for(const mode of ['form','type']){
        const select=document.getElementById('quizMode') as HTMLSelectElement;
        select.value=mode;select.dispatchEvent(new Event('change'));
        for(let i=0;i<12;i++){
          // 記録の保存が済むまでは次へ進めない。10問の区切りで結果画面に替わらないよう、途中で始め直す。
          for(let t=0;t<1500&&w.ConjRecordSaving;t++)await new Promise(resolve=>setTimeout(resolve,20));
          if(i%6===0)w.startSession();else w.nextQuestion();
          await frames();
          if((0,eval)('quizState').answered)problems.push(mode+' #'+i+': the next question did not appear');
          const text=document.getElementById('exampleText')!;
          const tag=mode+' '+text.textContent!.slice(0,8);
          const range=document.createRange();range.selectNodeContents(text);
          const box=text.getBoundingClientRect();
          const buttons=[...document.querySelectorAll('#quizAnswerPanel button,.card .actions button')]
            .filter(e=>(e as HTMLElement).offsetParent).map(e=>e.getBoundingClientRect());
          const rects=[...range.getClientRects()].filter(r=>r.width&&r.height);
          const detail=(r:DOMRect)=>{
            const style=getComputedStyle(text);
            return ` [font=${style.fontSize}; inline=${text.style.fontSize||'auto'}; box=${box.top.toFixed(1)}..${box.bottom.toFixed(1)}; rect=${r.top.toFixed(1)}..${r.bottom.toFixed(1)}; client/scroll=${text.clientHeight}/${text.scrollHeight}; wrap=${style.whiteSpace}; class=${text.className}]`;
          };
          const under=rects.find(r=>buttons.some(b=>overlap(r,b)));
          const outside=rects.find(r=>r.top<box.top-2||r.bottom>box.bottom+2);
          if(under)problems.push(tag+': sentence under a button'+detail(under));
          if(outside)problems.push(tag+': sentence outside its box'+detail(outside));
          if(mode==='form' && (0,eval)('quizChoices').map((c:any)=>c.canonical).join()!=='未然形,連用形,終止形,連体形,已然形,命令形')problems.push(tag+': form choices out of order');
          w.hintQuiz();
          if(!await onScreen('reveal'))problems.push(tag+': hint button below the screen');
          (document.querySelector('#quizChoices .quiz-choice') as HTMLButtonElement).click();
          if(!await onScreen('next'))problems.push(tag+': next button below the screen');
          if(document.querySelector('.card .study-layout')!.getBoundingClientRect().top<0)problems.push(tag+': sentence scrolled away');
          checked++;
        }
      }
      return {problems:[...new Set(problems)],checked};
    });
    assert.deepEqual(sweep.problems,[],`${viewport.width}x${viewport.height} master sentence/action sweep`);
    assert.equal(sweep.checked,24);
    assert.deepEqual(errors,[],`${viewport.width} master page errors`);await context.close();
  }
  fixtures=true;
  for(const viewport of selectedViewports){
    const context=await browser.newContext({viewport,isMobile:viewport.width<701,hasTouch:viewport.width<701});
    const page=await context.newPage();const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>localStorage.setItem('conjInstallNoticeDismissed','true'));
    await page.goto(`http://127.0.0.1:${port}/conj/`);
    await page.waitForFunction("!document.getElementById('quizMode').disabled");
    // The four short names are visible at every viewport, including short SE screens.
    assert.deepEqual(await page.locator('.quiz-mode-tabs button:visible').allTextContents(),['活用表','活用形','活用の種類','終止形']);
    if(viewport.width<=700 && viewport.height<=700)
      assert.equal(await page.locator('#openQuizModes').isVisible(),false,'short-screen shortcut is replaced by the four tabs');
    if(output && viewport.width===375 && viewport.height===812){
      await mkdir(output,{recursive:true});await page.screenshot({path:path.join(output,'mode-entry-mobile.png'),fullPage:true,timeout:15000});
    }
    await page.waitForFunction("!!document.getElementById('conj-hyakunin-font-faces')");
    await page.evaluate('document.fonts.ready');
    assert.equal(await page.evaluate('quizRecords.length'),4,'all fixtures must resolve to the actual renderer');
    for(const theme of themes){
      await page.evaluate(`applyConjTheme('${theme}')`);
      for(const mode of ['form','type'])for(const pos of ['verb','adj','adjv','aux']){
        const tag=`${viewport.width}x${viewport.height} ${theme} ${mode} ${pos}`;
        try{
          await chooseMode(page,mode);await setPos(page,pos);
          await setAdvanced(page,'supportLevel','0');if(mode==='type') {await setAdvanced(page,'rowMode','omitted');await setAdvanced(page,'choiceScope','near');}
          await page.waitForTimeout(60);
          assert.equal(await page.locator('#formBody > tr').count(),6,tag);
          assert.equal(await page.locator('.editable-answer').count(),0,tag);
          assert.equal(await page.locator('#tablePanel').getAttribute('data-support'),'hidden',tag);
          assert.equal(await page.locator('#kind').innerText(),'',tag+' answer leak');
          assert.equal(await page.locator('#check').isHidden(),true,tag);
          assert.equal(await page.locator('#levelBadge').innerText(),(pos==='aux'?'助動詞':'用言')+' レベル1',tag);
          if(output && theme==='coffee' && mode==='form' && pos==='verb' && viewport.width===375 && viewport.height===812){
            await mkdir(output,{recursive:true});await page.screenshot({path:path.join(output,'quiz-before-hint.png'),fullPage:true,timeout:15000});
          }
          assert.equal(await page.locator('#quizChoices button').count(),mode==='form'?6:pos==='adj'||pos==='adjv'?2:4,tag);
          if(viewport.width>=701){
            const choicesFit=await page.locator('#quizChoices').evaluate(element=>element.scrollHeight<=element.clientHeight+1 && getComputedStyle(element).overflowY!=='scroll');
            assert.equal(choicesFit,true,tag+' desktop/iPad choices must fit without inner scrolling');
          }
          await page.evaluate('window.__quizTableBefore=document.querySelector("#formBody > tr")');
          await page.locator('#reveal').click();
          assert.equal(await page.locator('#tablePanel').getAttribute('data-support'),'partial',tag);
          assert.ok(await page.locator('#formBody > tr.quiz-masked').count()>0,tag);
          await page.locator('#reveal').click();
          assert.equal(await page.locator('#tablePanel').getAttribute('data-support'),'full',tag);
          assert.equal(await page.evaluate('window.__quizTableBefore===document.querySelector("#formBody > tr")'),true,tag+' renderer replaced');
          const correct=await page.evaluate('quizState.example.'+(mode==='form'?'form':'conjugationType'));
          await page.locator('#quizChoices button').evaluateAll((buttons,value)=>{(buttons.find(b=>(b as HTMLElement).dataset.canonical===value) as HTMLButtonElement).click();},correct);
          await page.waitForFunction(()=>!window.ConjRecordSaving);
          await page.waitForTimeout(50);
          assert.match(await page.locator('#feedback').innerText(),/^正解/,tag);
          assert.equal(await page.locator('#quizChoices .is-correct').count(),1,tag);
          await page.waitForFunction(()=>{const image=document.querySelector('#quizChoices .is-correct .quiz-correct-mark') as HTMLImageElement|null;return image?.complete && image.naturalWidth>0;});
          assert.equal(await page.locator('#quizChoices .is-correct .quiz-correct-mark').getAttribute('src'),'./img/result-ok.png',tag+' existing correct mark image');
          assert.equal(await page.locator('#tablePanel').getAttribute('data-support'),'answered',tag);
          assert.equal(await page.locator('#formBody .quiz-masked').count(),0,tag);
          // 活用形が決まらない用例では、文中の活用形の行を示さない。
          assert.equal(await page.locator('#formBody .quiz-answer').count(),await page.evaluate('quizState.example.form===null?0:1'),tag);
          assert.equal(await page.evaluate('stats.quiz.events.at(-1).maxHintLevel'),2,tag);
          assert.equal(await page.evaluate('stats.quiz.events.at(-1).hintCount'),2,tag);
          const geometry=await page.evaluate(`(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,
            rowMin:Math.min(...[...document.querySelectorAll('#formBody > tr')].map(r=>r.getBoundingClientRect().height)),
            choiceMin:Math.min(...[...document.querySelectorAll('#quizChoices button')].map(r=>r.getBoundingClientRect().width)),
            choiceMinH:Math.min(...[...document.querySelectorAll('#quizChoices button')].map(r=>r.getBoundingClientRect().height)),
            transform:document.querySelector('.card .study-layout').style.transform}))()`);
          assert.equal(geometry.overflow,false,tag+' horizontal overflow');assert.ok(geometry.rowMin>=43.5,tag+' row height');assert.ok(geometry.choiceMin>=24,tag+' choice width');assert.ok(geometry.choiceMinH>=39.5,tag+' choice height');
          await page.locator('#next').scrollIntoViewIfNeeded();const next=await page.locator('#next').boundingBox();assert.ok(next && next.y>=0 && next.y+next.height<=viewport.height+1,tag+' next action');
          if(output && theme==='coffee' && mode==='form' && pos==='verb' && [375,820,1440].includes(viewport.width)){
            await mkdir(output,{recursive:true});await page.screenshot({path:path.join(output,`quiz-${viewport.width}-${viewport.height}.png`),fullPage:true,timeout:15000});
          }
          cases++;
        }catch(error){const message=tag+': '+String(error);failures.push(message);console.error(message);throw error;}
      }
    }
    // Independent response does not count the answer-feedback table as a hint.
    await chooseMode(page,'form');await setPos(page,'verb');await setAdvanced(page,'supportLevel','0');
    await page.locator('#quizChoices button').evaluateAll((buttons)=>{(buttons.find(b=>(b as HTMLElement).dataset.canonical==='終止形') as HTMLButtonElement).click();});
    await page.waitForFunction(()=>!window.ConjRecordSaving);
    assert.equal(await page.evaluate('stats.quiz.events.at(-1).maxHintLevel'),0);
    // Type/row correctness, text input and stable row-button order.
    await chooseMode(page,'type');await setAdvanced(page,'rowMode','select');
    await page.locator('#quizChoices button').evaluateAll((buttons)=>{(buttons.find(b=>(b as HTMLElement).dataset.canonical==='カ行四段活用') as HTMLButtonElement).click();});
    await page.waitForFunction(()=>!window.ConjRecordSaving);
    const order=await page.locator('#quizRowAnswer button').allTextContents();
    await page.locator('#quizRowAnswer button').filter({hasText:/^ガ$/}).click();assert.deepEqual(await page.locator('#quizRowAnswer button').allTextContents(),order);
    await page.waitForFunction(()=>!window.ConjRecordSaving);
    assert.equal(await page.evaluate('stats.quiz.events.at(-1).typeCorrect'),true);assert.equal(await page.evaluate('stats.quiz.events.at(-1).rowCorrect'),false);
    // Row first, then type: either order grades once both are chosen (the text-input row mode is retired).
    await page.evaluate('nextQuestion()');
    await redrawn(page);   // 並びが変わり、いま押した「ガ」と同じ位置に「カ」が来ることがある
    await page.locator('#quizRowAnswer button').filter({hasText:/^カ$/}).click();
    await page.locator('#quizChoices button').evaluateAll((buttons)=>{(buttons.find(b=>(b as HTMLElement).dataset.canonical==='カ行四段活用') as HTMLButtonElement).click();});
    await page.waitForFunction(()=>!window.ConjRecordSaving);
    assert.equal(await page.evaluate('stats.quiz.events.at(-1).correct'),true);
    const counts=[];
    for(const scope of ['near','part_of_speech','cross_pos','all']){await setAdvanced(page,'choiceScope',scope);counts.push(await page.locator('#quizChoices button').count());}
    assert.ok(counts[0]<=counts[1] && counts[1]<=counts[2] && counts[2]<=counts[3]);
    // Choices read like vertical text: right column top to bottom, then the next column to the left.
    // With every predicate type in short labels, the columns are regular verbs, irregular verbs, adjectives.
    await setPos(page,'verb');
    const columns=await page.locator('#quizChoices button').evaluateAll(buttons=>{
      const cells=buttons.map(b=>{const r=b.getBoundingClientRect();return {t:b.querySelector('.quiz-choice-label')!.textContent,x:Math.round(r.left),y:Math.round(r.top)};});
      return [...new Set(cells.map(c=>c.x))].sort((a,b)=>b-a).map(x=>cells.filter(c=>c.x===x).sort((a,b)=>a.y-b.y).map(c=>c.t).join('/'));
    });
    assert.deepEqual(columns,['四/上一/上二/下一/下二','カ変/サ変/ナ変/ラ変','ク/シク/ナリ/タリ'],'short predicate choices in three vertical columns');
    await setAdvanced(page,'choiceScope','part_of_speech');
    const verbColumns=await page.locator('#quizChoices button').evaluateAll(buttons=>{
      const cells=buttons.map(b=>{const r=b.getBoundingClientRect();return {t:b.dataset.canonical,x:Math.round(r.left),y:Math.round(r.top)};});
      return [...new Set(cells.map(c=>c.x))].sort((a,b)=>b-a).map(x=>cells.filter(c=>c.x===x).sort((a,b)=>a.y-b.y).length);
    });
    assert.deepEqual(verbColumns,[5,4],'regular and irregular verb types in their own columns');
    await setAdvanced(page,'choiceScope','all');
    await setPos(page,'aux');
    assert.ok(await page.locator('#quizChoices button').evaluateAll(buttons=>buttons.every(button=>button.textContent?.includes('助動詞') || !button.querySelector('small'))));
    const beforeRowRegression=await page.evaluate('JSON.stringify(stats)');
    const beforeRowLedger=await page.evaluate(()=>localStorage.getItem('katsuyoProtoV37'));
    for(const pos of ['verb','adj','adjv','aux']){
      await setPos(page,pos);
      for(const stage of [3,5])for(const requested of ['auto','select']){
        await page.evaluate(({stage,requested})=>{
          forgetLevels();
          stats.quiz={events:Array.from({length:stage===3?18:38},()=>({quizMode:'type',partOfSpeech:quizState.example.partOfSpeech,correct:true,maxHintLevel:0}))};
          quizSettings.choiceScope='auto';quizSettings.rowMode=requested;raiseLevels();nextQuizQuestion();
        },{stage,requested});
        assert.equal(await page.evaluate('quizState.masteryStage'),stage);
        assert.equal(await page.locator('#quizRowAnswer').isVisible(),pos==='verb',pos+' stage '+stage+' '+requested);
        if(pos!=='verb'){
          assert.equal(await page.locator('main.card').evaluate(el=>el.classList.contains('quiz-table-dialog-mode')),false);
          // A wrong verb choice must also grade immediately instead of waiting for a hidden row.
          const answer=await page.evaluate('quizChoices.find(c=>c.rowRequired)?.canonical ?? quizChoices[0].canonical');
          await page.locator('#quizChoices button').evaluateAll((buttons,value)=>{(buttons.find(b=>(b as HTMLElement).dataset.canonical===value) as HTMLButtonElement).click();},answer);
          await page.waitForFunction(()=>!window.ConjRecordSaving);
          assert.equal(await page.evaluate('quizState.answered'),true);
          assert.equal(await page.evaluate('quizState.evaluation.rowCorrect'),null);
        }
      }
    }
    await page.evaluate(({saved,ledger})=>{localStorage.setItem('katsuyoProtoV37',ledger);stats=JSON.parse(saved);forgetLevels();raiseLevels();nextQuizQuestion();},{saved:beforeRowRegression,ledger:beforeRowLedger});
    // Saved old data and new event fields survive importing/exporting the existing envelope.
    const saved=await page.evaluate('JSON.stringify(stats)');
    page.once('dialog',dialog=>dialog.accept());
    await page.evaluate(()=>importRecordFromText(ConjRecordTransfer.exportRecord(localStorage)));
    assert.equal(await page.evaluate('JSON.stringify(stats)'),saved);
    await page.reload();await page.waitForFunction("!document.getElementById('quizMode').disabled");assert.equal(await page.evaluate('JSON.stringify(stats)'),saved);
    await chooseMode(page,'table');assert.equal(await page.locator('#quizAnswerPanel').isHidden(),true);
    // Identification answers are counted in the record screen (running totals, not the 1000-event log).
    const record=await page.evaluate(`({events:stats.quiz.events.length,totals:stats.quiz.totals.total,correct:stats.correctCells+stats.quiz.totals.correct,
      donut:["verb","adj","adjv","aux"].reduce((sum,key)=>sum+(stats.byPos[key]||0)+(stats.quiz.totals.byPos[key]||0),0)})`) as any;
    assert.ok(record.totals>0 && record.totals===record.events,'every identification answer enters the running totals');
    assert.equal(await page.locator('#scoreValue').innerText(),String(record.correct));
    await page.locator('#openRecord').click();
    await page.waitForFunction(`document.getElementById('recordCorrectCells').textContent===${JSON.stringify(String(record.correct))}`);
    assert.equal(await page.locator('#recordBreakdownTotal').innerText(),String(record.donut));
    assert.equal(await page.locator('#quizRecordSummary').count(),0,'the separate identification table is retired');
    assert.equal(await page.locator('#formBars li').count(),6);assert.ok(await page.locator('#kindRings li').count()>0);
    // The learner must never pan the record screen sideways. (WebKit counts the scaled shell of
    // the tablet/PC layout in scrollWidth, so the screen clips it with overflow-x:hidden.)
    assert.ok(await page.evaluate(`(s=>getComputedStyle(s).overflowX==='hidden' || s.scrollWidth<=s.clientWidth)(document.getElementById('recordScreen'))
      && document.documentElement.scrollWidth<=innerWidth`),`${viewport.width}x${viewport.height} record screen scrolls sideways`);
    assert.deepEqual(errors,[],`${viewport.width} page errors`);await context.close();
    console.log(`checked ${viewport.width}x${viewport.height}: ${cases} cases`);
  }
}finally{await browser.close();await new Promise<void>(resolve=>server.close(()=>resolve()));}
console.log(`check:conj-quiz: ${realCases} published-example screens; ${cases}/${expectedCases} approved-fixture cases; ${masterCases}/${selectedViewports.length*themes.length*2} held-bank master cases; hints, row modes, 4 scopes, record roundtrip/reload`);
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
assert.equal(cases,expectedCases);

import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';
const base=process.env.MOBILE_DEMO_URL||'http://127.0.0.1:8770',root=process.cwd(),mode=process.argv[2]||'inspect',width=Number(process.argv[3]||1440),height=Number(process.argv[4]||900);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const profile=path.join(root,'.taste-skill/chrome-qa-v0100-'+Date.now());fs.mkdirSync(profile,{recursive:true});const portfile=path.join(profile,'DevToolsActivePort');fs.rmSync(portfile,{force:true});
const chrome=spawn(process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new',`--user-data-dir=${profile}`,'--remote-debugging-port=0','--no-first-run','--disable-extensions','--disable-gpu',`--window-size=${width},${height}`,'about:blank'],{stdio:'ignore'});
let ws;const guard=setTimeout(()=>{chrome.kill();process.exit(2)},180000);
try{
 let port;for(let i=0;i<100&&!port;i++){await sleep(100);try{port=Number(fs.readFileSync(portfile,'utf8').split('\n')[0])}catch{}}if(!port)throw Error('no Chrome');
 const ver=await(await fetch(`http://127.0.0.1:${port}/json/version`)).json();ws=new WebSocket(ver.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));let id=0;const pending=new Map(),logs=[],requests=[];
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id)}else if(m.method==='Network.requestWillBeSent')requests.push(m.params.request.url);else if(m.method==='Runtime.exceptionThrown')logs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Network.loadingFailed'&&!m.params.canceled)logs.push(m.params.errorText)});
 const send=(method,params={},sessionId)=>new Promise(resolve=>{const n=++id;pending.set(n,resolve);ws.send(JSON.stringify({id:n,method,params,sessionId}))});
 const {result:{targetId}}=await send('Target.createTarget',{url:'about:blank'});const {result:{sessionId}}=await send('Target.attachToTarget',{targetId,flatten:true});
 const S=async(m,p)=>{const r=await send(m,p,sessionId);if(r.error)throw Error(JSON.stringify(r.error));return r.result};
 const evTop=async expression=>{const r=await S('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value};
 const ev=expression=>evTop(`(()=>{const f=document.querySelector('#mobile-preview');return f?f.contentWindow.eval(${JSON.stringify(expression)}):eval(${JSON.stringify(expression)})})()`);
 const wait=async expression=>{for(let i=0;i<150;i++){if(await ev(expression))return;await sleep(70)}console.log('Browser errors before timeout:',JSON.stringify(logs));await shot('.taste-skill/shots/record-error.png');throw Error('wait: '+expression)};
 await S('Page.enable');await S('Runtime.enable');await S('Network.enable');await S('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 const navigate=async p=>{await S('Page.navigate',{url:base+p.replace('#','?record='+Date.now()+'#')});await wait("document.readyState==='complete' && !!document.querySelector('#screen')");await sleep(250)};
 const shot=async filename=>{const p=await S('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(filename,Buffer.from(p.data,'base64'))};
 const checks=[];
 const check=(name,pass)=>{checks.push({name,pass:!!pass});if(!pass)throw Error(name)};
 const set=async(selector,value)=>ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('missing '+${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
 const click=async selector=>{
  const r=await ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('missing '+${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  const point=await evTop(`(()=>{const f=document.querySelector('#mobile-preview');let r=f?.getBoundingClientRect()||{x:0,y:0};let x=r.x+${r.x},y=r.y+${r.y};window.scrollBy(x<0||x>innerWidth?x-innerWidth/2:0,y<0||y>innerHeight?y-innerHeight/2:0);r=f?.getBoundingClientRect()||{x:0,y:0};return {x:r.x+${r.x},y:r.y+${r.y}}})()`);
  await S('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});await S('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
 };
 const clickOuter=async selector=>{const r=await evTop(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);await S('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...r});await S('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...r});};

 const submit=async selector=>ev(`document.querySelector(${JSON.stringify(selector)}).requestSubmit()`);
 fs.mkdirSync('.taste-skill/shots',{recursive:true});
 const data=()=>ev("JSON.parse(localStorage.getItem(MobileModel.KEY))");
 try{
 await navigate('/mobile-demo/');await wait("document.querySelector('[data-act=login]')");
 check('size selection removed',await evTop('!document.querySelector("#device")'));
 check('outer controls ready',await evTop('Array.from(document.querySelectorAll("[data-command]")).every(b=>!b.disabled)'));
 await click('[data-act=login]');check('login requires explanation acknowledgement',!(await data())?.loggedIn);
 await click('#consent');await click('[data-act=login]');check('first login shows empty state',await ev("!!document.querySelector('[data-act=new-resume]')&&!document.querySelector('.mode-toggle')"));
 await shot('.taste-skill/shots/mobile-empty.png');
 await click('[data-act=import-resume]');await click('[data-act=resume-review]');await submit('#edit-form');
 check('resume import saves synthetic fields',(await data()).resumes.length===1);
 await click('[data-section=summary]');await set('[name=summary]','未保存的修改');await click('[data-act=sheet-close]');await wait("document.querySelector('#confirm').open");await click('#confirm-no');check('discard cancellation retains form',await ev("document.querySelector('[name=summary]').value==='未保存的修改'"));await click('[data-act=sheet-close]');await click('#confirm-yes');check('discard leaves persisted resume unchanged',!(await data()).resumes[0].summary.includes('未保存'));
 await click('[data-section=summary]');await set('[name=summary]','发现问题： 访谈归纳反馈。\n推动结果： 形成验收记录。');await submit('#edit-form');
 await click('[data-mode=preview]');check('preview and editor mutually exclusive',await ev("!!document.querySelector('.resume-paper')&&!document.querySelector('.editor-row')"));check('preview bold title separator',await ev("document.querySelector('.resume-paper b').textContent==='发现问题： '"));await shot('.taste-skill/shots/mobile-resume.png');
 await click('[data-act=export]');check('export clearly says no file',await ev("document.querySelector('#sheet-body').textContent.includes('不生成文件')"));await click('[data-act=sheet-close]');
 await click('[data-act=versions]');await click('[data-act=copy-resume]');check('copy creates another resume',(await data()).resumes.length===2);await click('[data-act=sheet-close]');
 await click('[data-tab=progress]');await click('[data-act=import-job]');await click('[data-act=import-text]');const raw='<img src=x onerror=alert(1)> 未核对原文';await set('[name=original]',raw);await submit('#edit-form');await set('[name=title]','合成AI产品经理');await submit('#edit-form');check('job import retains original source',(await data()).jobs[0].original===raw);check('user text is escaped',await ev("!document.querySelector('#sheet-body img')&&document.querySelector('#sheet-body').textContent.includes('<img src=x')"));
 await click('[data-act=prepare]');await submit('#edit-form');check('submission requires explicit confirmation',(await data()).jobs[0].submissions.length===0);await click('[name=submitted]');await submit('#edit-form');check('submission captures snapshot',(await data()).jobs[0].submissions.length===1);const snapshot=JSON.stringify((await data()).jobs[0].submissions[0]);await click('[data-act=sheet-close]');
 await click('[data-tab=resume]');await click('[data-mode=edit]');await click('[data-section=person]');await set('[name=person]','修改后的虚构姓名');await submit('#edit-form');check('editing resume preserves previous snapshot',JSON.stringify((await data()).jobs[0].submissions[0])===snapshot);
 await click('[data-tab=progress]');await click('[data-sub=assets]');await click('[data-act=asset]');await set('[name=title]','合成项目案例');await set('[name=summary]','发现问题、形成判断、整理验收');await set('[name=evidence]','虚构验收记录');await click('[name=ready]');await submit('#edit-form');check('material form persists',(await data()).assets[0].ready===true);
 await click('[data-sub=salary]');await set('#salary-form [name=bonus]','12000');check('salary changes marked pending calculation',await ev("!document.querySelector('#salary-dirty').hidden"));await submit('#salary-form');check('extra bonus is included in gross',await ev("document.querySelector('.salary-breakdown').textContent.includes('246,000.00')"));
 await click('#salary-form .ui-select-trigger');await S('Input.dispatchKeyEvent',{type:'keyDown',key:'End'});await S('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter'});check('custom dropdown keyboard switches city',await ev("document.querySelector('#salary-form [name=city]').value==='guangzhou'"));await submit('#salary-form');check('Guangzhou calculation persists',(await data()).salary.city==='guangzhou');await shot('.taste-skill/shots/mobile-salary.png');
 await click('[data-sub=jobs]');await click('[data-act=calendar]');await click('[data-act=event]');await set('[name=title]','合成面试A');await set('[name=date]','2026-12-10');await set('[name=start]','15:00');await set('[name=end]','16:00');await submit('#edit-form');check('calendar creates timed event',(await data()).events.length===1);
 await click('[data-act=event]');await set('[name=title]','合成面试B');await set('[name=date]','2026-12-10');await set('[name=start]','15:30');await set('[name=end]','16:30');await submit('#edit-form');await wait("document.querySelector('#confirm').open");await click('#confirm-no');check('conflict cancellation does not save',(await data()).events.length===1);await submit('#edit-form');await click('#confirm-yes');check('explicit override saves conflict',(await data()).events.length===2);check('calendar shows conflict',await ev("document.querySelectorAll('.conflict-warning').length===2"));await shot('.taste-skill/shots/mobile-calendar.png');await click('[data-act=sheet-close]');
 await click('[data-tab=my]');check('my page has no top-left brand',await ev("document.querySelector('#brand').hidden"));await click('[data-act=preferences]');await click('[name=cities][value=广州]');await click('[name=roles][value=AI产品]');await submit('#edit-form');check('preferences multi-select',(await data()).preferences.cities.includes('广州')&&(await data()).preferences.roles.includes('AI产品'));
 await click('#screen [data-act=exit]');await click('#confirm-yes');check('logout preserves content',!(await data()).loggedIn&&(await data()).jobs.length===1);await navigate('/mobile-demo/');await click('#consent');await click('[data-act=login]');check('relogin preserves resume edit',await ev("document.querySelector('#screen').textContent.includes('修改后的虚构姓名')"));
 await clickOuter('.review-panel [data-command=seed]');await wait("document.querySelector('#confirm').open");await click('#confirm-yes');await wait("!document.querySelector('#confirm').open");
 // Outer-window resize must not change the application viewport or layout.
 let fixedGeometry;
 for(const [w,h] of [[1440,1000],[1024,900],[768,1024],[430,932],[402,874],[390,844],[360,800],[320,740]]){
  await S('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});await click('[data-tab=resume]');await click('[data-mode=edit]');
  check(w+' fixed 402x874 viewport',await ev('innerWidth===402&&innerHeight===874&&document.querySelector("#phone").clientWidth===402&&document.querySelector("#phone").clientHeight===874'));
  check(w+' outer frame keeps dimensions',await evTop('document.querySelector("iframe").getBoundingClientRect().width===402&&document.querySelector("iframe").getBoundingClientRect().height===874&&document.querySelector(".device-frame").offsetWidth===422'));
  const geometry=await ev('JSON.stringify(["#app-header","#screen","#bottom-nav"].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x,r.y,r.width,r.height]}))');if(!fixedGeometry)fixedGeometry=geometry;check(w+' internal geometry unchanged',geometry===fixedGeometry);
  check(w+' editor fits horizontally',await ev('document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector("#screen").scrollWidth<=document.querySelector("#screen").clientWidth+1'));
  await shot(`.taste-skill/shots/mobile-editor-${w}.png`);
  for(const key of ['jobs','assets','salary']){await click('[data-tab=progress]');await click(`[data-sub=${key}]`);check(w+' '+key+' fits',await ev('document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector("#screen").scrollWidth<=document.querySelector("#screen").clientWidth+1'));}
  await click('[data-sub=jobs]');await click('[data-act=calendar]');check(w+' calendar dialog fits',await ev('document.querySelector("#sheet").scrollWidth<=document.querySelector("#sheet").clientWidth+1&&document.querySelector("#sheet").getBoundingClientRect().right<=innerWidth+1'));await click('[data-act=sheet-close]');
 }
 // Populate a realistic long opportunity list for the 1.5-content-screen threshold.
 await ev("(()=>{const s=MobileModel.full();s.jobs=Array.from({length:30},()=>MobileModel.sampleJob());MobileModel.save(localStorage,s)})()");await navigate('/mobile-demo/');await click('[data-tab=progress]');await click('[data-sub=jobs]');
 await ev('document.querySelector("#screen").scrollTop=document.querySelector("#screen").clientHeight*1.4');await sleep(100);check('backtop hidden below 1.5 screens',await ev('document.querySelector("#backtop").hidden'));
 await ev('document.querySelector("#screen").scrollTop=document.querySelector("#screen").clientHeight*1.6');await sleep(100);check('backtop after more than 1.5 screens',await ev('!document.querySelector("#backtop").hidden'));await click('[data-act=top]');await sleep(800);check('backtop hides at top',await ev('document.querySelector("#backtop").hidden'));
 // Horizontal swipe on neutral content, not form controls.
 await click('[data-sub=jobs]');await ev(`(()=>{const s=document.querySelector('#screen'),target=document.querySelector('.stat-line');const start=new Event('touchstart',{bubbles:true});start.touches=[{clientX:250,clientY:200}];target.dispatchEvent(start);const end=new Event('touchend',{bubbles:true});end.changedTouches=[{clientX:100,clientY:210}];target.dispatchEvent(end)})()`);check('horizontal gesture changes progress page',await ev("document.querySelector('[data-sub=assets]').classList.contains('active')"));
 await ev('MobileModel.save(localStorage,MobileModel.full())');await navigate('/mobile-demo/');check('reload retains complete demo',(await data()).jobs.length===3);
 await S('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await evTop('window.scrollTo(0,0)');await sleep(3400);await shot('.taste-skill/shots/fixed-device-overview.png');
 check('no external/model/platform requests',requests.every(u=>u.startsWith(base)||u.startsWith('data:')||u==='about:blank'));
 check('no browser exceptions',logs.length===0);
 }catch(e){checks.push({name:e.message,pass:false});await shot('.taste-skill/shots/mobile-error.png');console.log('FAILED',e.stack)}
 fs.writeFileSync('.taste-skill/qa/browser-results.json',JSON.stringify({checks,logs,requests:[...new Set(requests)]},null,2));console.log(JSON.stringify({checks,logs}));if(checks.some(c=>!c.pass)||logs.length)process.exitCode=1;await send('Browser.close');
}finally{clearTimeout(guard);try{ws?.close()}catch{}chrome.kill()}

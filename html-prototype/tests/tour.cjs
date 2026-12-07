// Onboarding tour checks. Run: node tour.cjs <path to index.html>
const pp=require('puppeteer-core');const URLX=require('url').pathToFileURL(process.argv[2]).href;const OUT=require('os').tmpdir();
let n=0,f=0;const ok=(c,m,x)=>{n++;if(!c){f++;console.log('FAIL',m,x??'')}};const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await pp.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.setViewport({width:1360,height:900});await p.goto(URLX);await p.evaluate(()=>localStorage.clear());
const title=()=>p.evaluate(()=>document.querySelector('dialog.tour')?document.querySelector('#tourTitle').textContent:null);
const click=t=>p.evaluate(t=>[...document.querySelectorAll('dialog.tour button')].find(x=>x.textContent===t).click(),t);
const spot=()=>p.evaluate(()=>{const s=document.querySelector('.tour-spot').getBoundingClientRect(),bx=document.querySelector('.tour-box').getBoundingClientRect();return{w:s.width,top:s.top,bottom:s.bottom,boxTop:bx.top,inView:s.top>=-1&&s.bottom<=innerHeight+1,none:document.querySelector('.tour-spot').classList.contains('none')}});
// First login opens the tour, once
await p.evaluate(()=>{logIn('new@example.com','New Person');data.lines.push({id:uid(),month:currentMonth(),type:'income',name:'Mine',categoryId:null,planned:5000,actual:null});save()});await wait(300);
ok(await title()==='Welcome to Home Budget Planner','opens at first login');ok(await p.evaluate(()=>demoOn),'uses demo');
ok(await p.evaluate(()=>document.activeElement.id==='tourTitle'),'focus on title');
const own=await p.evaluate(()=>localStorage.getItem(STORAGE_KEY));
for(const [vw,vh,name] of [[1360,900,'d'],[375,800,'m']]){
  await p.setViewport({width:vw,height:vh,isMobile:vw<700,hasTouch:vw<700});
  if(!await title())await p.evaluate(()=>{startTour()});await wait(250);
  for(let i=0;i<14;i++){const t=await title();const s=await spot();
    if(i===0||i===13)ok(s.none,'centered '+i);else{ok(s.w>0&&!s.none,'target found '+name+i,t);ok(s.inView,'target on screen '+name+i,t);if(vw<700)ok(s.bottom<=s.boxTop+2,'target above sheet '+name+i,[t,s])}
    await p.screenshot({path:OUT+'/tour-'+name+(i+1)+'.png'});if(i<13)await click(i===0?'Start tour':'Next');await wait(120)}
  ok(await title()==='You’re ready','last step');await click(name==='d'?'Explore demo data':'Start my budget');await wait(200);
  ok(await title()===null,'closed '+name);ok(await p.evaluate(()=>ui.view==='month'&&ui.month===currentMonth()),'back on this month '+name);
  ok(await p.evaluate(()=>demoOn)===(name==='d'),'ending choice '+name)}
ok(await p.evaluate(()=>localStorage.getItem(STORAGE_KEY))===own,'own budget untouched');
await p.reload();await wait(300);ok(await title()===null,'only once');
// Skip and Esc put back what was open
await p.evaluate(()=>{setDemo(false);ui.view='categories';render()});await p.evaluate(()=>{document.querySelector('#accountBtn').click();document.querySelector('#tourBtn').click()});await wait(200);
ok(await title(),'menu opens tour');await click('Start tour');await click('Next');await p.keyboard.press('Escape');await wait(200);
ok(await p.evaluate(()=>!demoOn&&ui.view==='categories'),'Esc restores');
await p.evaluate(()=>{startTour()});await wait(200);await click('Skip tour');await wait(200);ok(await p.evaluate(()=>!demoOn&&ui.view==='categories'),'Skip restores');
// Reload mid-tour does not leave demo on
await p.evaluate(()=>{startTour()});await wait(200);await p.reload();await wait(300);ok(await p.evaluate(()=>!demoOn),'reload mid-tour shows own data');
// Unsaved settings ask first
await p.evaluate(()=>{ui.view='settings';render();document.querySelector('#profileName').value='Changed';});await p.evaluate(()=>{startTour()});await wait(200);
ok(await p.evaluate(()=>!!document.querySelector('dialog:not(.tour)[open]')),'asks about unsaved settings');
// Existing account without the flag sees it
await p.evaluate(()=>document.querySelectorAll('dialog').forEach(d=>d.close()));await wait(200);await p.evaluate(()=>logOut());await wait(300);await p.evaluate(()=>logIn('old@example.com','Old'));await wait(300);ok(await title(),'existing account sees it');
// Dark theme look
await p.evaluate(()=>setTheme('dark'));await p.setViewport({width:1360,height:900});await wait(200);await p.screenshot({path:OUT+'/tour-dark.png'});
ok(!errs.length,'no page errors',errs);console.log(n-f+'/'+n+' tour checks passed. Screenshots in '+OUT);await b.close();process.exit(f?1:0)})();

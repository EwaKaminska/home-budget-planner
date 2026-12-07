const pp=require('puppeteer-core');const path=process.argv[2];
const OUT=require('os').tmpdir();const URLX=require('url').pathToFileURL(path).href;let n=0,f=0;const ok=(c,m,x)=>{n++;if(!c){f++;console.log('FAIL',m,x??'')}};
(async()=>{const b=await pp.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const p=await b.newPage();
// These checks predate the tour: close it whenever it opens. tour.cjs checks the tour itself.
await p.evaluateOnNewDocument(()=>{new MutationObserver(()=>{const d=document.querySelector('dialog.tour');if(d&&!window.__keepTour)d.close()}).observe(document,{childList:true,subtree:true})});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.emulateMediaFeatures([{name:'prefers-color-scheme',value:'light'}]);await p.setViewport({width:1360,height:900});await p.goto(URLX);
const h=()=>p.$eval('#auth h1',e=>e.textContent);const waitH=t=>p.waitForFunction(t=>document.querySelector('#auth h1')?.textContent===t,{timeout:5000},t);
const btn=async t=>{const ok=await p.evaluate(t=>{const x=[...document.querySelectorAll('button')].find(b=>b.textContent===t&&b.offsetParent);if(x)x.click();return !!x},t);if(!ok)throw Error('no button '+t)};
const set=(id,v)=>p.$eval('#'+id,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},v);
const txt=s=>p.$eval(s,e=>e.textContent);
ok(await h()==='Log in','starts at login');ok(await p.$eval('#app',e=>e.hidden),'app hidden');
await p.screenshot({path:OUT+'/login.png'});
await p.evaluate(()=>{location.hash='app'});await new Promise(r=>setTimeout(r,200));ok(await h()==='Log in','app needs login');
await p.click('#auth form button[type=submit]');ok((await txt('#emailError'))==='Enter your email address.','empty email');ok((await txt('#passwordError'))==='Enter your password.','empty pw');
for(const [e,t] of [['wrong@example.com','match'],['offline@example.com','server'],['unconfirmed@example.com','Confirm your email']]){await set('email',e);await set('password','x');await p.click('#auth form button[type=submit]');await p.waitForFunction(t=>document.querySelector('.auth-alert')?.textContent.includes(t),{},t);ok(true,e)}
await p.screenshot({path:OUT+'/error.png'});
await btn('Send the link again');await waitH('Check your email');await btn('Back to login');await waitH('Log in');
await btn('Create an account');await waitH('Create your account');
for(const [v,good] of [['abcdef1!',1],['abcde1!',0],['abcdefgh1',0],['12345678!',0],['abcdefg!',0],['zażółć1!',1],['abcdef1 ',0],['ABCDEF1_',1]]){await set('name','Jan Test');await set('email','jan@example.com');await set('password',v);const res=await p.evaluate(v=>newPasswordProblem(v),v);ok((res==='')===!!good,'pw '+v,res)}
await set('password','abc');await p.click('#auth form button[type=submit]');ok((await txt('#passwordError')).startsWith('Your password needs at least 8'),'pw err',await txt('#passwordError'));
await p.screenshot({path:OUT+'/register.png',fullPage:true});
await set('password','Secret9!x');await p.click('.show-btn');ok(await p.$eval('#password',e=>e.type)==='text','show');
await p.click('#auth form button[type=submit]');await waitH('Check your email');await p.screenshot({path:OUT+'/check.png'});
await btn('Send the email again');ok(await p.$$eval('.auth-stack button',x=>x[0].disabled),'resend wait');
await btn('Act as if you opened the link');await p.waitForFunction(()=>!document.querySelector('#app').hidden);
ok(await txt('#accountBtn')==='JT','initials');ok((await p.$$('.rows li')).length===0,'new user empty');await p.screenshot({path:OUT+'/empty.png'});await btn('See demo data');ok(!await p.$eval('#demoBar',e=>e.hidden),'demo bar');await p.click('.top [data-theme-toggle]');ok(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor)==='rgb(25, 21, 23)','app dark');await p.screenshot({path:OUT+'/appdark.png'});await p.click('.top [data-theme-toggle]');ok(await p.evaluate(()=>{const i=document.querySelector('.rows .f-name input');i.focus();i.value='Pay';i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));i.blur();return i.closest('li').querySelector('.del .sr-only').textContent})==='Delete Pay','relabel');ok(await p.evaluate(()=>[...document.querySelectorAll('.icon-btn')].every(b=>b.querySelector('.sr-only')?.textContent)),'all icon buttons labelled');await p.click('#accountBtn');await p.screenshot({path:OUT+'/menu.png'});
ok(!(await p.evaluate(()=>JSON.stringify(localStorage))).includes('Secret9'),'password never stored');
ok((await p.evaluate(()=>Object.keys(localStorage))).every(k=>k.includes('v2-prototype')),'keys');
await p.reload();ok(!await p.$eval('#app',e=>e.hidden),'reload stays in');ok((await p.$$('.rows li')).length>=15,'demo lines after reload');
await btn('Year');await p.waitForSelector('.chart svg');ok((await p.$$('.kpi')).length===4,'dashboard');
await p.click('#accountBtn');await p.click('#logoutBtn');await waitH('Log in');ok((await txt('.auth-ok')).includes('logged out'),'logout note');
await p.goBack();await new Promise(r=>setTimeout(r,300));ok(await p.$eval('#app',e=>e.hidden),'back stays out');
await p.evaluate(()=>{location.hash='login'});await waitH('Log in');
await btn('Forgot password?');await waitH('Reset your password');await set('email','a@b.pl');await p.click('#auth form button[type=submit]');await waitH('Check your email');await btn('Act as if you opened the link');await waitH('Set a new password');await set('password','Nowe1234!');await p.click('#auth form button[type=submit]');await waitH('Log in');ok((await txt('.auth-ok')).includes('changed'),'reset note');
await btn('Continue with Google');await p.waitForSelector('dialog[open]');await btn('Continue as Anna Example');await p.waitForFunction(()=>!document.querySelector('#app').hidden);ok(await txt('#accountBtn')==='AE','google');
for(const w of [375,320]){await p.setViewport({width:w,height:800,isMobile:true,hasTouch:true});ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'app overflow '+w);await p.click('#accountBtn');ok(await p.evaluate(()=>{const r=document.querySelector('#accountMenu').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}),'menu fits');await p.screenshot({path:OUT+'/app'+w+'.png'});await p.click('#accountBtn')}
await p.evaluate(()=>logOut());await waitH('Log in');
for(const v of ['login','register','forgot','reset']){await p.evaluate(v=>{location.hash=v},v);await new Promise(r=>setTimeout(r,200));ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+v)}
await p.evaluate(()=>{location.hash='register'});await p.setViewport({width:375,height:800,isMobile:true,hasTouch:true});await new Promise(r=>setTimeout(r,300));await p.screenshot({path:OUT+'/m-reg.png',fullPage:true});
await p.setViewport({width:1360,height:900});await p.click('.auth-theme');ok(await p.evaluate(()=>document.documentElement.dataset.theme)==='dark','toggle dark');ok((await p.$eval('.auth-theme',e=>e.textContent))==='Switch to light mode','sr label');await p.reload();ok(await p.evaluate(()=>document.documentElement.dataset.theme)==='dark','dark kept');await p.evaluate(()=>{location.hash='login'});await new Promise(r=>setTimeout(r,300));await p.screenshot({path:OUT+'/dark.png'});
// Step 3: settings, profile and demo data
await p.evaluate(()=>logOut());await waitH('Log in');
await p.evaluate(()=>logIn('eva@example.com','Eva Test'));
const own=()=>p.evaluate(()=>localStorage.getItem(STORAGE_KEY));const settings=async()=>{await p.click('#accountBtn');await p.click('#settingsBtn');await p.waitForSelector('.settings')};
const press=id=>p.$eval('#'+id,e=>e.click());
await p.evaluate(()=>{data.lines.push({id:uid(),month:currentMonth(),type:'income',name:'Mine',categoryId:null,planned:123456,actual:null});save();render()});
const before=await own();await settings();
await p.screenshot({path:OUT+'/settings.png',fullPage:true});
await press('demo-demo');ok(await p.evaluate(()=>!demoOn),'demo waits for save');await press('saveSettings');ok(await p.evaluate(()=>ui.view==='month'&&data.lines.length===216&&data.lines.every(l=>l.month.startsWith(String(new Date().getFullYear())))),'demo in this year');
ok(await p.evaluate(()=>{const m=currentMonth();return data.lines.every(l=>l.month>m?l.actual===null:l.month<m?l.actual!==null:true)&&data.lines.some(l=>l.month===m&&l.actual!==null)}),'demo past/now/future');
const demoFile=JSON.parse(require('fs').readFileSync(require('path').resolve(path,'../../demo-data/demo-budget.json'),'utf8'));
ok(await p.evaluate(f=>{const cn=Object.fromEntries(f.categories.map(c=>[c.id,c.name]));return f.lines.every(l=>{const r=DEMO_ROWS.find(r=>r[0]===l.type&&r[1]===l.name&&r[2]===cn[l.categoryId]);const i=+l.month.slice(5)-1;return r&&r[3][i]===l.planned&&r[4][i]===l.actual})&&DEMO_ROWS.length*12===f.lines.length},demoFile),'demo matches the file');
for(const [m,d] of [[0,15],[5,10],[10,4],[11,31]]){ok(await p.evaluate((m,d)=>{const R=Date;window.Date=class extends R{constructor(...a){a.length?super(...a):super(2028,m,d)}static now(){return R.now()}};try{const x=demoData(),c='2028-'+String(m+1).padStart(2,'0');return x.lines.length===216&&x.lines.every(l=>l.month.startsWith('2028')&&(l.month>c?l.actual===null:l.month<c?l.actual!==null:true))&&x.lines.some(l=>l.month===c&&l.actual!==null)}finally{window.Date=R}},m,d),'demo date '+m)}
await btn('Month');await p.evaluate(()=>{document.querySelector('.rows .del').click()});ok(await own()===before,'demo delete leaves own budget');
await p.evaluate(()=>{data.categories.push({id:'x',type:'income',name:'Demo only'});save()});ok(await own()===before,'demo save leaves own budget');
await p.reload();ok(await p.evaluate(()=>demoOn&&data.lines.length===216),'demo kept on reload, changes reset');
await p.evaluate(()=>{document.querySelector('.rows .del').click()});await btn('Switch to my data');ok(await p.evaluate(()=>data.lines.length===1&&data.lines[0].name==='Mine'),'own data back');ok(await own()===before,'own unchanged');
ok(await p.evaluate(()=>![...document.querySelectorAll('#toast button')].length),'old undo gone');
await p.evaluate(()=>{document.querySelector('.rows .f-name input').focus()});await p.keyboard.type(' 2');await p.evaluate(()=>setDemo(true));ok((await own()).includes('Mine 2'),'unfinished edit saved to own before switch',await own());await p.evaluate(()=>switchBudget(false));
// another tab
const q=await b.newPage();await q.goto(URLX);await p.evaluate(()=>switchBudget(true));await q.evaluate(()=>{data.lines[0].name='From tab 2';save()});await new Promise(r=>setTimeout(r,300));ok(await p.evaluate(()=>data.lines.length===216&&ownData.lines[0].name==='From tab 2'),'other tab updates own only');
await p.bringToFront();await p.evaluate(()=>switchBudget(false));ok(await p.evaluate(()=>data.lines[0].name)==='From tab 2','own from tab 2');
// backup while in demo: own data only, restore leaves demo
await settings();await press('demo-demo');await press('saveSettings');await settings();const exported=await p.evaluate(async()=>{let t;const o=URL.createObjectURL;URL.createObjectURL=x=>{t=x;return o.call(URL,x)};const c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){};document.querySelector('#exportBtn').click();HTMLAnchorElement.prototype.click=c;URL.createObjectURL=o;return t.text()});ok(exported.includes('From tab 2')&&JSON.parse(exported).lines.length===1,'backup is own data');
const bk=OUT+'/hbp-bk.json';require('fs').writeFileSync(bk,exported.replace('From tab 2','Restored'));await(await p.$('#importFile')).uploadFile(bk);await p.waitForSelector('dialog[open]');await btn('Replace budget');await p.waitForFunction(()=>!demoOn&&data.lines[0].name==='Restored');ok((await own()).includes('Restored'),'restore');
await btn('Undo');ok((await own()).includes('From tab 2'),'undo restore');
require('fs').writeFileSync(bk,'nope');await(await p.$('#importFile')).uploadFile(bk);await p.waitForFunction(()=>document.querySelector('#toast').textContent.includes('nothing changed'));ok(true,'bad backup');
// name
await settings();await set('profileName',' ');await press('saveSettings');ok((await txt('#profileNameError'))==='Enter your name.','empty name');await set('profileName','Ola Nowak');await press('saveSettings');ok(await txt('#accountBtn')==='ON'&&await txt('#monthTitle')!=='Settings','name saved, back home');
// photo
await settings();const png=OUT+'/hbp.png';require('fs').writeFileSync(png,await p.screenshot());await(await p.$('#photoFile')).uploadFile(png);await p.waitForSelector('.avatar-large img');ok(!await p.$('#accountBtn img'),'photo waits for save');await press('saveSettings');await p.waitForSelector('#accountBtn img');ok(await p.evaluate(()=>readProfile('EVA@example.com').photo.length<60000),'photo small');ok(await p.$eval('#accountBtn img',async i=>{await i.decode();return i.naturalWidth===192}),'photo shows');
await settings();const bad=OUT+'/hbp-bad.png';require('fs').writeFileSync(bad,'not a picture');await(await p.$('#photoFile')).uploadFile(bad);await p.waitForFunction(()=>document.querySelector('.settings').textContent.includes('couldn’t open'));ok(true,'bad photo');
await p.reload();ok(!!await p.$('#accountBtn img'),'photo kept');await settings();ok(await p.evaluate(()=>[...document.querySelectorAll('.settings .toggle, .settings .btn')].every(x=>x.offsetHeight<=48)),'settings buttons not stretched');ok(await p.evaluate(()=>new Set([...document.querySelectorAll('.settings .fld')].map(x=>x.offsetWidth)).size===1),'fields same width');ok(await p.evaluate(()=>{const t=document.querySelector('.top').offsetHeight,i=document.querySelector('#accountBtn'),s=i.offsetHeight===36&&i.querySelector('img').offsetHeight===36;return t<=58&&s}),'photo fits top bar');await p.screenshot({path:OUT+'/settings-photo.png',fullPage:true});await p.click('#removePhoto');await press('saveSettings');ok(!await p.$('#accountBtn img'),'photo removed');
// password
await settings();await set('currentPassword','Secret9!x');await press('saveSettings');ok((await txt('#newPasswordError'))==='Choose a password.','pw one field');
await set('currentPassword','wrong');await set('newPassword','Nowe1234!');await set('profileName','Not Saved');await press('saveSettings');ok((await txt('#currentPasswordError')).includes('isn’t')&&await p.evaluate(()=>session.name)==='Ola Nowak','pw wrong saves nothing');await set('profileName','Ola Nowak');
await set('currentPassword','Nowe1234!');await press('saveSettings');ok((await txt('#newPasswordError')).includes('different'),'pw same');
await set('currentPassword','Secret9!x');await press('saveSettings');ok(await txt('#toast')==='Changes saved.'&&await p.evaluate(()=>ui.view)==='month','pw saved');ok(!/Nowe1234|Secret9/.test(await p.evaluate(()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage))),'pw not stored');
// theme
const theme=()=>p.evaluate(()=>document.documentElement.dataset.theme);const pressed=id=>p.$eval('#'+id,e=>e.getAttribute('aria-pressed')==='true');
await settings();await press('theme-light');await press('saveSettings');await settings();await press('theme-dark');ok(await theme()==='light'&&await pressed('theme-dark'),'theme waits for save');await press('saveSettings');ok(await theme()==='dark','theme dark');await settings();await p.screenshot({path:OUT+'/settings-dark.png'});
await press('theme-system');await press('saveSettings');ok(await p.evaluate(()=>document.documentElement.dataset.theme==='light'&&localStorage.getItem(THEME_KEY)===null),'theme system');await p.emulateMediaFeatures([{name:'prefers-color-scheme',value:'dark'}]);await p.waitForFunction(()=>document.documentElement.dataset.theme==='dark');await p.emulateMediaFeatures([{name:'prefers-color-scheme',value:'light'}]);
await settings();await set('profileName','Typing');await p.click('.top [data-theme-toggle]');ok(await pressed('theme-dark')&&await p.$eval('#profileName',e=>e.value)==='Typing','toggle updates setting, keeps typing');await p.click('.top [data-theme-toggle]');
// cancel and leaving
await p.evaluate(()=>render());ok(await p.$eval('#profileName',e=>e.value)==='Typing','redraw keeps typing');
await press('currency-USD');await press('demo-demo');await press('theme-dark');await press('cancelSettings');ok(await p.evaluate(()=>ui.view==='month'&&currency==='PLN'&&!demoOn&&session.name==='Ola Nowak'&&document.documentElement.dataset.theme==='light'),'cancel changes nothing');
await settings();ok(await p.$eval('#profileName',e=>e.value)==='Ola Nowak'&&await pressed('currency-PLN'),'cancel forgets draft');await btn('Year');ok(!await p.$('dialog'),'no question without changes');
await settings();await press('currency-USD');await btn('Year');await p.waitForSelector('dialog[open]');await p.click('dialog .btn');await p.waitForFunction(()=>!document.querySelector('dialog'));ok(await p.evaluate(()=>ui.view)==='settings'&&await pressed('currency-USD'),'stay keeps draft');await p.click('#homeBtn');await p.waitForSelector('dialog[open]');await p.screenshot({path:OUT+'/discard.png'});await btn('Discard changes');await p.waitForFunction(()=>ui.view==='month');ok(await p.evaluate(()=>currency)==='PLN','discard');
await btn('Year');await p.click('#homeBtn');await p.waitForFunction(()=>ui.view==='month'&&ui.month===currentMonth());ok(await p.evaluate(()=>!!document.querySelector('#homeBtn svg')&&document.querySelector('#homeBtn').textContent==='Home Budget Planner'),'home icon');
// switching off demo from the bar while Settings is open
await settings();await press('demo-demo');await press('saveSettings');await settings();await btn('Switch to my data');ok(await pressed('demo-own'),'bar updates setting');await press('saveSettings');ok(await p.evaluate(()=>!demoOn),'save keeps own data');
// currency
const amounts=await own();for(const [c,sym] of [['EUR','€'],['USD','$'],['PLN','zł']]){await settings();await press('currency-'+c);await press('saveSettings');ok(await p.evaluate(()=>money(123456)+heroMoney(100000)).then(t=>t.split(sym).length===3),'currency '+c)}
ok(await own()===amounts,'amounts same');ok(await p.evaluate(()=>[['12,50 €',1250],['$12.50',1250],['5 zł',500],['7 USD',700]].every(([t,v])=>parseMoney(t)===v)),'parse symbols');
await settings();await press('currency-EUR');await press('saveSettings');ok((await txt('#hero')).includes('€'),'hero euro');await btn('Year');ok(!(await txt('#view')).includes('zł'),'no zł on year');
await p.evaluate(()=>logIn('other@example.com','Other Person'));ok(await p.evaluate(()=>currency)==='PLN','currency per user');ok(await txt('#accountBtn')==='OP','name per user');
await p.evaluate(()=>logIn('eva@example.com',''));ok(await p.evaluate(()=>currency+session.name)==='EUROla Nowak','profile comes back');
// mobile and delete
await p.evaluate(()=>switchBudget(true));await settings();for(const w of [375,320]){await p.setViewport({width:w,height:800,isMobile:true,hasTouch:true});await settings();ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'settings overflow '+w);await p.screenshot({path:OUT+'/settings'+w+'.png',fullPage:true})}
await p.setViewport({width:1360,height:900});await settings();
await p.click('#deleteAccountBtn');await p.waitForSelector('dialog[open]');await p.screenshot({path:OUT+'/delete.png'});await set('deleteWord','delete');await p.click('dialog .btn-danger');ok((await txt('#deleteError')).includes('capital'),'delete needs word');await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('dialog'));ok((await own())===amounts,'cancel keeps budget');
await p.click('#deleteAccountBtn');await set('deleteWord','DELETE');await p.click('dialog .btn-danger');await waitH('Log in');ok((await txt('.auth-ok')).includes('deleted'),'delete note');
ok(await p.evaluate(()=>localStorage.getItem(STORAGE_KEY)===null&&!localStorage.getItem(PROFILES_KEY).includes('eva@')&&localStorage.getItem(SESSION_KEY)===null),'all erased');
await new Promise(r=>setTimeout(r,300));ok(await q.evaluate(()=>data.lines.length===0&&document.querySelector('#app').hidden),'other tab logged out and empty');await q.close();
await p.evaluate(()=>logIn('eva@example.com',''));ok(await p.evaluate(()=>!data.lines.length&&!demoOn&&currency==='PLN'&&session.name==='eva'),'fresh after delete');
await p.evaluate(()=>logOut());await btn('Continue with Google');await p.waitForSelector('dialog[open]');await btn('Continue as Anna Example');await p.waitForFunction(()=>!document.querySelector('#app').hidden);await settings();ok(!await p.$('#currentPassword'),'google has no password');await p.reload();await settings();ok(!await p.$('#currentPassword'),'google kept on reload');
// an older budget with example lines is never deleted by itself
await p.evaluate(()=>{const d=demoData();d.lines.forEach(l=>{l.example=true});localStorage.setItem(STORAGE_KEY,JSON.stringify(d))});await p.reload();ok(await p.evaluate(()=>data.lines.length===216&&!document.querySelector('#exampleBar').hidden),'old example kept, can be removed');await p.click('#removeExampleBtn');ok(await p.evaluate(()=>data.lines.length===0),'old example removed on request');
ok(!errs.length,'console errors',errs);console.log(n-f+'/'+n);await b.close()})().catch(e=>{console.log('CRASH',e);process.exit(1)});

// APP_URL: the address to check (default the dev server), e.g. APP_URL=https://home-budget-planner-clarity.vercel.app
const APP = (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
// Color-blindness check of the group colors (Machado 2009 simulation, full severity; CIEDE2000 distance).
const puppeteer = require('puppeteer-core');
const OV = JSON.parse(process.env.OV || '{}');
const roles = ['income', 'expenses', 'bills', 'debt', 'savings', 'destructive', 'primary', 'card', 'muted'];
(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage();
  await p.goto(APP + '/design-system');
  const out = {};
  for (const theme of ['light', 'dark']) {
    out[theme] = await p.evaluate((roles, theme, OV) => {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { colorSpace: 'srgb' });
      const res = {};
      for (const r of roles) {
        const d = document.createElement('div'); d.style.background = (OV[theme] && OV[theme][r]) ? `var(--${OV[theme][r]})` : `var(--${r})`; document.body.appendChild(d);
        const col = getComputedStyle(d).backgroundColor; d.remove();
        x.clearRect(0, 0, 1, 1); x.fillStyle = col; x.fillRect(0, 0, 1, 1);
        res[r] = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3);
      }
      return res;
    }, roles, theme, OV);
  }
  await b.close();
  const M = {
    normal: [[1,0,0],[0,1,0],[0,0,1]],
    protanopia: [[0.152286,1.052583,-0.204868],[0.114503,0.786281,0.099216],[-0.003882,-0.048116,1.051998]],
    deuteranopia: [[0.367322,0.860646,-0.227968],[0.280085,0.672501,0.047413],[-0.011820,0.042940,0.968881]],
    tritanopia: [[1.255528,-0.076749,-0.178779],[-0.078411,0.930809,0.147602],[0.004733,0.691367,0.303900]],
  };
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const sim = (rgb, m) => { const l = rgb.map(lin); return m.map(row => Math.min(1, Math.max(0, row[0]*l[0]+row[1]*l[1]+row[2]*l[2]))); };
  const lab = (l) => { const X = (0.4124*l[0]+0.3576*l[1]+0.1805*l[2])/0.95047, Y = 0.2126*l[0]+0.7152*l[1]+0.0722*l[2], Z = (0.0193*l[0]+0.1192*l[1]+0.9505*l[2])/1.08883;
    const f = t => t > 216/24389 ? Math.cbrt(t) : (24389/27*t+16)/116; return [116*f(Y)-16, 500*(f(X)-f(Y)), 200*(f(Y)-f(Z))]; };
  function de2000([L1,a1,b1],[L2,a2,b2]) { const rad=Math.PI/180; const C1=Math.hypot(a1,b1),C2=Math.hypot(a2,b2),Cb=(C1+C2)/2; const G=0.5*(1-Math.sqrt(Cb**7/(Cb**7+25**7)));
    const a1p=a1*(1+G),a2p=a2*(1+G),C1p=Math.hypot(a1p,b1),C2p=Math.hypot(a2p,b2); const h=(a,b)=>{const v=Math.atan2(b,a)/rad;return v<0?v+360:v}; const h1=h(a1p,b1),h2=h(a2p,b2);
    const dL=L2-L1,dC=C2p-C1p; let dh=h2-h1; if(C1p*C2p===0)dh=0; else if(dh>180)dh-=360; else if(dh<-180)dh+=360; const dH=2*Math.sqrt(C1p*C2p)*Math.sin(dh*rad/2);
    const Lb=(L1+L2)/2,Cbp=(C1p+C2p)/2; let hb=h1+h2; if(C1p*C2p!==0){ if(Math.abs(h1-h2)>180) hb = (h1+h2<360)? (h1+h2+360)/2 : (h1+h2-360)/2; else hb/=2; }
    const T=1-0.17*Math.cos((hb-30)*rad)+0.24*Math.cos(2*hb*rad)+0.32*Math.cos((3*hb+6)*rad)-0.20*Math.cos((4*hb-63)*rad);
    const dT=30*Math.exp(-(((hb-275)/25)**2)); const RC=2*Math.sqrt(Cbp**7/(Cbp**7+25**7)); const SL=1+0.015*(Lb-50)**2/Math.sqrt(20+(Lb-50)**2), SC=1+0.045*Cbp, SH=1+0.015*Cbp*T; const RT=-Math.sin(2*dT*rad)*RC;
    return Math.sqrt((dL/SL)**2+(dC/SC)**2+(dH/SH)**2+RT*(dC/SC)*(dH/SH)); }
  const pairs = [['income','expenses'],['income','bills'],['income','debt'],['income','savings'],['expenses','bills'],['expenses','debt'],['expenses','savings'],['bills','debt'],['bills','savings'],['debt','savings'],['destructive','expenses'],['destructive','primary'],['expenses','primary'],['debt','primary']];
  for (const theme of ['light','dark']) {
    const C = out[theme];
    console.log(`\n== ${theme} ==  ` + roles.slice(0,7).map(r=>r+' #'+C[r].map(v=>v.toString(16).padStart(2,'0')).join('')).join('  '));
    const Lr = c => { const l = c.map(lin); return 0.2126*l[0]+0.7152*l[1]+0.0722*l[2]; }; const cr = (a,b) => { const x=Lr(a), y=Lr(b); return ((Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)).toFixed(2); };
    console.log('contrast vs card: ' + ['income','expenses','bills','debt','savings'].map(r => r + ' ' + cr(C[r], C.card)).join('  '));
    console.log('pair'.padEnd(24) + Object.keys(M).map(k=>k.padStart(13)).join(''));
    for (const [a,bb] of pairs) {
      const row = Object.values(M).map(m => de2000(lab(sim(C[a],m)), lab(sim(C[bb],m))).toFixed(1).padStart(13)).join('');
      console.log(`${a}/${bb}`.padEnd(24) + row);
    }
  }
})();

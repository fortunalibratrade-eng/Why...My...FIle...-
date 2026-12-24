// Uji responsif: tidak ada halaman meluber ke samping, elemen terpotong di luar layar, atau menu keluar layar di berbagai ukuran perangkat.
const {chromium}=require('/opt/npm-tools/node_modules/playwright');const fs=require('fs');
const V=[[320,568],[390,844],[768,1024],[1366,768],[2560,1440],[844,390]]; // uji cepat; audit penuh 16 ukuran: ubah daftar ini
const tools=['to-pdf','img2pdf','to-word','to-excel','to-ppt','pdf2img','pdf2text','merge','split','remove','organize','compress','repair','rotate','pagenum','watermark','crop','sign','meta','imgtools','pipeline','rename'];
const routes=['/','/files','/import','/tools','/history','/settings','/help','/about',...tools.map(t=>'/tools/'+t)];
const only=process.argv[2]?process.argv[2].split(',').map(Number):null;
(async()=>{const b=await chromium.launch();const rep=[];
for(const [w,h] of V){ if(only&&!only.includes(w))continue;
 const ctx=await b.newContext({viewport:{width:w,height:h},hasTouch:w<900,isMobile:w<900,deviceScaleFactor:w<900?2:1});
 await ctx.addInitScript((st)=>{localStorage.setItem('myfile.settings',JSON.stringify({style:st,theme:Math.random()<.5?'dark':'light'}))},process.env.CLASSIC?'classic':'glass'); // CLASSIC=1 untuk gaya Klasik
 await ctx.route('**/assets/video/**',r=>r.fulfill({status:404,body:''}));
 const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('http://localhost:8765/#/import');await p.waitForSelector('#boot',{state:'detached',timeout:30000});
 const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('.dropzone')]);await fc.setFiles([__dirname+'/samples/rich.pdf',__dirname+'/samples/slides.pptx']);await p.waitForTimeout(700);
 for(const r of routes){
  await p.evaluate(x=>{location.hash='#'+x},r);await p.waitForTimeout(r.startsWith('/tools/')?650:350);
  const res=await p.evaluate(()=>{
   const vw=innerWidth,out={ovf:document.documentElement.scrollWidth-vw,bodyOvf:document.body.scrollWidth-vw,bad:[],small:[],tiny:[]};
   const clipAnc=(el)=>{for(let a=el.parentElement;a&&a!==document.body&&a!==document.documentElement;a=a.parentElement){const s=getComputedStyle(a);if(/(auto|scroll|hidden|clip)/.test(s.overflowX))return true;if(s.position==='fixed'&&0)return true}return false};
   const vis=(el)=>{const s=getComputedStyle(el);if(s.visibility==='hidden'||s.display==='none'||+s.opacity===0)return false;for(let a=el;a;a=a.parentElement){const t=getComputedStyle(a);if(t.display==='none'||t.visibility==='hidden'||a.hasAttribute('hidden')||+t.opacity===0)return false}return true};
   const desc=(el)=>el.tagName.toLowerCase()+(el.id?'#'+el.id:'')+(el.className&&typeof el.className==='string'?'.'+el.className.trim().split(/\s+/).slice(0,2).join('.'):'')+' "'+(el.textContent||'').trim().slice(0,22)+'"';
   document.querySelectorAll('body *').forEach(el=>{
    if(el.closest('#boot,#vid,.toast-region,svg *')||!vis(el))return;const r=el.getBoundingClientRect();if(r.width<2||r.height<2)return;
    if((r.right>vw+1||r.left<-1)&&!clipAnc(el)){const pos=getComputedStyle(el).position;if(pos!=='fixed')out.bad.push(desc(el)+' L'+Math.round(r.left)+' R'+Math.round(r.right))}
    if(vw<=900&&el.matches('button,a[href],select,input:not([type=hidden]),[role=button],[role=tab],summary,label.btn')&&Math.min(r.width,r.height)<(el.matches("input[type=checkbox],input[type=radio]")?22:30)&&!el.closest('.pv-nav .dot'))out.small.push(desc(el)+' '+Math.round(r.width)+'x'+Math.round(r.height));
    if(el.childNodes.length&&[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())){const fs=parseFloat(getComputedStyle(el).fontSize);if(fs<10.5)out.tiny.push(desc(el)+' '+fs)}
   });
   out.bad=[...new Set(out.bad)].slice(0,6);out.small=[...new Set(out.small)].slice(0,6);out.tiny=[...new Set(out.tiny)].slice(0,4);return out});
  if(res.ovf>0||res.bodyOvf>0||res.bad.length||res.small.length||res.tiny.length)rep.push({vp:w+'x'+h,route:r,...res});
 }
 // menu terbuka
 await p.evaluate(()=>{location.hash='#/'});await p.waitForTimeout(300);await p.click('#brandBtn');await p.waitForTimeout(700);
 const m=await p.evaluate(()=>{const e=document.querySelector('.menu-panel,.menu,[data-menu]');if(!e)return null;const r=e.getBoundingClientRect();return {l:Math.round(r.left),r:Math.round(r.right),b:Math.round(r.bottom),vh:innerHeight,vw:innerWidth,sh:e.scrollHeight>e.clientHeight}});
 rep.push({vp:w+'x'+h,route:'MENU',m,errs});
 await p.screenshot({path:`/tmp/r_menu_${w}.png`});await ctx.close();console.error('done',w)}
const badAll=rep.filter(r=>(r.ovf>0)||(r.bodyOvf>0)||(r.bad&&r.bad.length)||(r.route==='MENU'&&r.m&&(r.m.r>r.m.vw||r.m.b>r.m.vh+1)));
badAll.forEach(r=>console.log('FAIL',r.vp,r.route,JSON.stringify([r.ovf,r.bodyOvf,r.bad,r.m])));
console.log((badAll.length?'GAGAL ':'OK ')+'responsif: '+V.length+' ukuran × '+routes.length+' halaman, tanpa meluber / terpotong / menu keluar layar');
await b.close();process.exit(badAll.length?1:0)})();

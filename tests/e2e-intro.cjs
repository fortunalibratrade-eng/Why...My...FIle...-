// Uji loading → video pembuka (assets/video/16:9_al-haza.mp4). Butuh Playwright, server statis :8765, dan berkas video (uji ini boleh memakai video apa saja).
const {chromium}=require('/opt/npm-tools/node_modules/playwright');const U='http://localhost:8765/';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'ok  ':'FAIL',m)};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const errs=[];
const ctx=await b.newContext({viewport:{width:1280,height:720}});const p=await ctx.newPage();p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.on('pageerror',e=>errs.push(e.message));
await p.goto(U);await p.waitForTimeout(500);
ok(await p.evaluate(()=>getComputedStyle(document.querySelector('#boot .boot-in')).visibility==='visible'&&!document.documentElement.classList.contains('vid-on')),'loading tampil lebih dulu');
ok(await p.evaluate(()=>!!document.querySelector('.boot-aurora')&&!!document.getElementById('bootSnd')),'loading beranimasi + tombol suara ada');
const seen=new Set();let start=null;const t=Date.now();
while(Date.now()-t<14000){const v=await p.evaluate(()=>[document.getElementById('bootPct')?.textContent,document.documentElement.classList.contains('vid-on')]).catch(()=>[null,false]);if(v[0])seen.add(v[0]);if(v[1]){start=v[0];break}await p.waitForTimeout(50)}
ok(seen.size>=12,'loading menaik halus ('+seen.size+' nilai)');
ok(start==='100%','video baru mulai setelah loading 100% ('+start+')');
await p.waitForTimeout(1200);
ok(await p.evaluate(()=>{const v=document.getElementById('vidEl');return !v.paused&&v.currentTime>0&&v.videoWidth>0}),'video benar-benar berputar');
ok(await p.evaluate(()=>document.querySelector('#vid').getBoundingClientRect().width===innerWidth),'video memenuhi layar');
await p.waitForFunction(()=>document.documentElement.classList.contains('vid-out'),null,{timeout:12000});ok(true,'animasi penutup berjalan saat video selesai');
await p.waitForSelector('#boot',{state:'detached',timeout:9000});ok(await p.evaluate(()=>window.__myfileReady===true),'aplikasi siap setelah video');
// lewati
const p2=await ctx.newPage();await p2.goto(U);await p2.waitForFunction(()=>document.documentElement.classList.contains('vid-on'),null,{timeout:14000});await p2.waitForTimeout(2200);await p2.click('#vdSkip');
await p2.waitForFunction(()=>document.documentElement.classList.contains('intro-done'),null,{timeout:3000});ok(true,'tombol Lewati menutup video');await p2.waitForSelector('#boot',{state:'detached',timeout:9000});
// berkas video tidak ada → lewati diam-diam
const p3=await ctx.newPage();await p3.route('**/assets/video/**',r=>r.fulfill({status:404,body:''}));const t3=Date.now();await p3.goto(U);await p3.waitForSelector('#boot',{state:'detached',timeout:20000});
ok(!await p3.evaluate(()=>document.documentElement.classList.contains('vid-on')),'tanpa berkas video: intro dilewati, aplikasi tetap terbuka');
// mode sekali per sesi
const p4=await ctx.newPage();await p4.goto(U+'#/settings');await p4.waitForFunction(()=>document.documentElement.classList.contains('vid-on'),null,{timeout:14000});await p4.keyboard.press('Escape');await p4.waitForSelector('#boot',{state:'detached',timeout:9000});
await p4.click('[data-look=intro][value=session]',{force:true});await p4.reload();await p4.waitForSelector('#boot',{state:'detached',timeout:12000});
ok(!await p4.evaluate(()=>document.documentElement.classList.contains('vid-on')),'mode "sekali per sesi": tidak diulang');
ok(await p4.evaluate(()=>!!document.querySelector('[data-look=sound]')),'pengaturan Suara tersedia');
const mc=await b.newContext({viewport:{width:390,height:800},reducedMotion:'reduce'});const p5=await mc.newPage();await p5.goto(U);
ok(!await p5.evaluate(()=>document.documentElement.classList.contains('intro-on')),'gerak dikurangi: video dilewati');await p5.waitForSelector('#boot',{state:'detached',timeout:9000});
const mc2=await b.newContext({viewport:{width:390,height:800}});const p6=await mc2.newPage();await p6.goto(U);await p6.waitForFunction(()=>document.documentElement.classList.contains('vid-on'),null,{timeout:14000});await p6.waitForTimeout(1500);
ok(await p6.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'video mobile tanpa overflow');
ok(errs.length===0,'tanpa error konsol '+errs.join('|'));
console.log(pass+' lulus, '+fail+' gagal');await b.close();process.exit(fail?1:0)})()

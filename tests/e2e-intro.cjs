// Uji loading → tombol Masuk → video layar penuh bersuara, tanpa lewati. Butuh Playwright, server statis :8765, dan berkas assets/video/16:9_al-haza.mp4 (video apa saja).
const {chromium}=require('/opt/npm-tools/node_modules/playwright');const U='http://localhost:8765/';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'ok  ':'FAIL',m)};
(async()=>{const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:1280,height:720}});const p=await ctx.newPage();p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.on('pageerror',e=>errs.push(e.message));
await p.goto(U);await p.waitForTimeout(500);
ok(await p.evaluate(()=>getComputedStyle(document.querySelector('#boot .boot-in')).visibility==='visible'&&!document.documentElement.classList.contains('vid-on')),'loading tampil lebih dulu');
ok(await p.evaluate(()=>!!document.querySelector('.boot-aurora')),'loading beranimasi');
ok(await p.evaluate(()=>!document.getElementById('vdSkip')&&!document.getElementById('vdSnd')&&!document.getElementById('bootSnd')),'tidak ada tombol lewati / suara');
const seen=new Set();const t=Date.now();let gate=false;
while(Date.now()-t<16000){const v=await p.evaluate(()=>[document.getElementById('bootPct')?.textContent,!document.getElementById('bootGo').hidden]).catch(()=>[null,false]);if(v[0])seen.add(v[0]);if(v[1]){gate=true;break}await p.waitForTimeout(50)}
ok(seen.size>=12,'loading menaik halus ('+seen.size+' nilai)');
ok(gate&&await p.evaluate(()=>document.getElementById('bootPct').textContent==='100%'),'tombol Masuk muncul setelah 100%');
ok(await p.evaluate(()=>!document.documentElement.classList.contains('vid-on')),'video belum jalan sebelum diketuk');
ok(await p.evaluate(()=>document.getElementById('vidEl').src.startsWith('blob:')&&document.getElementById('vidEl').readyState>=3&&window.__vidState==='ready'),'video sudah diunduh penuh ke memori & siap (tanpa buffering) sebelum Masuk');
await p.click('#bootGo');await p.waitForTimeout(1500);
const st=await p.evaluate(()=>{const v=document.getElementById('vidEl');return {playing:!v.paused&&v.currentTime>0&&v.videoWidth>0,muted:v.muted,vol:v.volume,fs:!!(document.fullscreenElement&&document.fullscreenElement.id==='vid'),w:document.querySelector('#vid').getBoundingClientRect().width===innerWidth,h:document.querySelector('#vid').getBoundingClientRect().height===innerHeight}});
ok(st.playing,'video benar-benar berputar');ok(!st.muted&&st.vol===1,'video bersuara (tidak muted)');ok(st.fs,'mode layar penuh (Fullscreen API) aktif');ok(st.w&&st.h,'video memenuhi seluruh layar');
await p.keyboard.press('Escape');await p.keyboard.press('Enter');await p.keyboard.press('Space');await p.mouse.click(640,360);await p.waitForTimeout(500);
ok(await p.evaluate(()=>!document.documentElement.classList.contains('intro-done')),'tidak bisa dilewati (Esc/Enter/Spasi/klik)');
await p.evaluate(()=>{document.getElementById('vidEl').pause()});await p.waitForTimeout(900);
ok(await p.evaluate(()=>!document.getElementById('vidEl').paused),'tidak bisa dijeda');
await p.waitForFunction(()=>document.documentElement.classList.contains('vid-out'),null,{timeout:12000});ok(true,'animasi penutup berjalan saat video selesai');
await p.waitForSelector('#boot',{state:'detached',timeout:9000});ok(await p.evaluate(()=>window.__myfileReady===true&&!document.fullscreenElement),'aplikasi siap & keluar dari layar penuh');
// tanpa berkas video → langsung ke aplikasi, tanpa tombol Masuk
const p3=await ctx.newPage();await p3.route('**/assets/video/**',r=>r.fulfill({status:404,body:''}));await p3.goto(U);await p3.waitForSelector('#boot',{state:'detached',timeout:20000});
ok(!await p3.evaluate(()=>document.documentElement.classList.contains('vid-on')),'tanpa berkas video: dilewati, aplikasi tetap terbuka');
// mobile
const mc2=await b.newContext({viewport:{width:390,height:800}});const p6=await mc2.newPage();await p6.goto(U);await p6.waitForFunction(()=>!document.getElementById('bootGo').hidden,null,{timeout:16000});
ok(await p6.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'gerbang Masuk mobile tanpa overflow');await p6.screenshot({path:'/tmp/go_m.png'});
await p6.click('#bootGo');await p6.waitForTimeout(1500);ok(await p6.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'video mobile tanpa overflow');
ok(errs.length===0,'tanpa error konsol '+errs.join('|'));
console.log(pass+' lulus, '+fail+' gagal');await b.close();process.exit(fail?1:0)})()

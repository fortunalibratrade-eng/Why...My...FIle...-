// Uji loading → animasi AL-HAZA (setelah loading selesai). Butuh Playwright & server statis di port 8765.
const {chromium}=require('/opt/npm-tools/node_modules/playwright');const U='http://localhost:8765/';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'ok  ':'FAIL',m)};
(async()=>{const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:1280,height:760}});const p=await ctx.newPage();p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.on('pageerror',e=>errs.push(e.message));
await p.goto(U);await p.waitForTimeout(500);
ok(await p.evaluate(()=>getComputedStyle(document.querySelector('#boot .boot-in')).visibility==='visible'&&!document.documentElement.classList.contains('reveal-on')),'loading tampil lebih dulu (animasi belum mulai)');
const seen=new Set();let start=null;const t=Date.now();
while(Date.now()-t<9000){const v=await p.evaluate(()=>[document.getElementById('bootPct')?.textContent,document.documentElement.classList.contains('reveal-on')]).catch(()=>[null,false]);if(v[0])seen.add(v[0]);if(v[1]){start=v[0];break}await p.waitForTimeout(50)}
ok(seen.size>=6,'loading menaik halus ('+seen.size+' nilai)');
ok(start==='100%','animasi AL-HAZA baru mulai setelah loading 100% ('+start+')');
await p.waitForTimeout(1500);await p.screenshot({path:'/tmp/rv_1.png'});
await p.waitForTimeout(1300);await p.screenshot({path:'/tmp/rv_2.png'});
await p.waitForTimeout(1500);await p.screenshot({path:'/tmp/rv_3.png'});
await p.waitForTimeout(1200);await p.screenshot({path:'/tmp/rv_4.png'});
ok(await p.evaluate(()=>[...document.querySelectorAll('#reveal img')].every(i=>i.complete&&i.naturalWidth>0)),'semua gambar huruf termuat');
await p.waitForSelector('#boot',{state:'detached',timeout:12000});ok(await p.evaluate(()=>window.__myfileReady===true),'aplikasi siap setelah animasi');
const p2=await ctx.newPage();await p2.goto(U);await p2.waitForFunction(()=>document.documentElement.classList.contains('reveal-on'),null,{timeout:12000});await p2.waitForTimeout(600);await p2.mouse.click(300,300);
await p2.waitForFunction(()=>document.documentElement.classList.contains('intro-done'),null,{timeout:2000});ok(true,'ketukan melewati animasi');
await p2.waitForSelector('#boot',{state:'detached',timeout:9000});
const p3=await ctx.newPage();await p3.goto(U+'#/settings');await p3.keyboard.press('Space');await p3.waitForSelector('#boot',{state:'detached',timeout:15000});
await p3.click('[data-look=intro][value=session]',{force:true});await p3.reload();await p3.waitForSelector('#boot',{state:'detached',timeout:12000});
ok(!await p3.evaluate(()=>document.documentElement.classList.contains('reveal-on')),'mode "sekali per sesi": tidak diulang saat reload');
const mc=await b.newContext({viewport:{width:390,height:800},reducedMotion:'reduce'});const p4=await mc.newPage();await p4.goto(U);
ok(!await p4.evaluate(()=>document.documentElement.classList.contains('intro-on')),'gerak dikurangi: animasi dilewati');
await p4.waitForSelector('#boot',{state:'detached',timeout:9000});
const mc2=await b.newContext({viewport:{width:390,height:800}});const p5=await mc2.newPage();await p5.goto(U);await p5.waitForFunction(()=>document.documentElement.classList.contains('reveal-on'),null,{timeout:12000});await p5.waitForTimeout(4600);
ok(await p5.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'animasi mobile tanpa overflow');await p5.screenshot({path:'/tmp/rv_m.png'});
ok(errs.length===0,'tanpa error konsol '+errs.join('|'));
console.log(pass+' lulus, '+fail+' gagal');await b.close();process.exit(fail?1:0)})()

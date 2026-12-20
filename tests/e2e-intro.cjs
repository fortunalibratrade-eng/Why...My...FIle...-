// Uji animasi pembuka AL-HAZA + loading. Butuh Playwright & server statis di port 8765.
const {chromium}=require('/opt/npm-tools/node_modules/playwright');const U='http://localhost:8765/';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'ok  ':'FAIL',m)};
(async()=>{const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:1280,height:760}});const p=await ctx.newPage();p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.on('pageerror',e=>errs.push(e.message));
await p.goto(U);await p.waitForTimeout(600);
ok(await p.evaluate(()=>document.documentElement.classList.contains('intro-on')&&!document.documentElement.classList.contains('intro-done')),'intro tampil saat pertama dibuka');
ok(await p.evaluate(()=>getComputedStyle(document.querySelector('#boot .boot-in')).visibility==='hidden'),'loading menunggu intro selesai');
await p.waitForFunction(()=>document.documentElement.classList.contains('intro-done'),null,{timeout:8000});
ok(true,'intro selesai otomatis');
const seen=new Set();const t=Date.now();while(Date.now()-t<5000){const v=await p.evaluate(()=>document.getElementById('bootPct')?.textContent).catch(()=>null);if(v)seen.add(v);if(!await p.$('#boot'))break;await p.waitForTimeout(60)}
ok(seen.size>=6,'loading menaik halus setelah intro ('+seen.size+' nilai berbeda)');
await p.waitForSelector('#boot',{state:'detached',timeout:9000});ok(await p.evaluate(()=>window.__myfileReady===true),'aplikasi siap');
const p2=await ctx.newPage();await p2.goto(U);await p2.waitForTimeout(700);await p2.mouse.click(300,300);
await p2.waitForFunction(()=>document.documentElement.classList.contains('intro-done'),null,{timeout:2000});ok(true,'ketukan melewati intro');
await p2.waitForSelector('#boot',{state:'detached',timeout:9000});
const p3=await ctx.newPage();await p3.goto(U+'#/settings');await p3.keyboard.press('Space');await p3.waitForSelector('#boot',{state:'detached',timeout:9000});
await p3.click('[data-look=intro][value=session]',{force:true});await p3.reload();
ok(!await p3.evaluate(()=>document.documentElement.classList.contains('intro-on')),'mode "sekali per sesi": tidak diulang saat reload');
await p3.click('[data-look=intro][value=off]',{force:true}).catch(()=>{});
const mc=await b.newContext({viewport:{width:390,height:800},reducedMotion:'reduce'});const p4=await mc.newPage();await p4.goto(U);
ok(!await p4.evaluate(()=>document.documentElement.classList.contains('intro-on')),'gerak dikurangi: intro dilewati');
await p4.waitForSelector('#boot',{state:'detached',timeout:9000});
const mc2=await b.newContext({viewport:{width:390,height:800}});const p5=await mc2.newPage();await p5.goto(U);await p5.waitForTimeout(2400);
ok(await p5.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'intro mobile tanpa overflow');await p5.screenshot({path:'/tmp/intro_m.png'});
ok(errs.length===0,'tanpa error konsol '+errs.join('|'));
console.log(pass+' lulus, '+fail+' gagal');await b.close();process.exit(fail?1:0)})()

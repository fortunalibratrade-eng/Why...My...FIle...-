// Uji suara: tanpa dengung saat loading/di dalam aplikasi; "tik" hanya saat klik.
const {chromium}=require('/opt/npm-tools/node_modules/playwright');const U='http://localhost:8765/';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'ok  ':'FAIL',m)};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const ctx=await b.newContext({viewport:{width:1280,height:720}});
await ctx.addInitScript(()=>{window.__osc=0;const A=window.AudioContext;window.AudioContext=class extends A{createOscillator(){window.__osc++;return super.createOscillator()}}});
const p=await ctx.newPage();await p.goto(U);await p.waitForSelector('#boot',{state:'detached',timeout:20000});
await p.waitForTimeout(1500);
ok(await p.evaluate(()=>window.__osc===0),'tidak ada suara/dengung tanpa klik (loading & di dalam aplikasi)');
await p.click('#brandBtn').catch(()=>{});await p.waitForTimeout(400);
const n1=await p.evaluate(()=>window.__osc);ok(n1>=2,'klik menghasilkan suara tik ('+n1+' nada)');
await p.mouse.click(5,5);await p.waitForTimeout(200);ok(await p.evaluate(()=>window.__osc)===n1,'klik di area kosong tidak berbunyi');
await p.waitForTimeout(2500);ok(await p.evaluate(()=>window.__osc)===n1,'tidak ada suara latar sesudahnya');
console.log(pass+' lulus, '+fail+' gagal');await b.close();process.exit(fail?1:0)})()

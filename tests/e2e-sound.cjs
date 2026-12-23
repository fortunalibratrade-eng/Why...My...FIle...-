// Uji suara: tanpa dengung; klik berbunyi hanya pada kontrol (bukan saat menggulir); suara khusus; pilihan di Pengaturan.
const {chromium}=require('/opt/npm-tools/node_modules/playwright');
const _l=chromium.launch.bind(chromium);chromium.launch=async(o)=>{const b=await _l(o);const nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.route('**/assets/video/**',r=>r.fulfill({status:404,body:''}));return c};return b}; // tanpa video: uji ini bukan tentang intro
const U='http://localhost:8765/';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'ok  ':'FAIL',m)};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const ctx=await b.newContext({viewport:{width:1280,height:720}});
await ctx.addInitScript(()=>{window.__osc=0;window.__src=0;const A=window.AudioContext;window.AudioContext=class extends A{createOscillator(){window.__osc++;return super.createOscillator()}createBufferSource(){window.__src++;return super.createBufferSource()}}});
const p=await ctx.newPage();await p.goto(U);await p.waitForSelector('#boot',{state:'detached',timeout:20000});await p.waitForTimeout(1200);
const cnt=()=>p.evaluate(()=>window.__osc+window.__src);
ok(await cnt()===0,'tanpa suara/dengung sebelum klik');
await p.mouse.move(640,500);await p.mouse.wheel(0,600);await p.waitForTimeout(500);ok(await cnt()===0,'menggulir tidak berbunyi');
await p.mouse.click(5,5);await p.waitForTimeout(300);ok(await cnt()===0,'klik area kosong tidak berbunyi');
await p.click('#brandBtn');await p.waitForTimeout(500);const n1=await cnt();ok(n1>=2,'klik tombol berbunyi ('+n1+')');
await p.keyboard.press('Escape');await p.waitForTimeout(300);await p.evaluate(()=>{location.hash='#/settings'});await p.waitForTimeout(600);await p.waitForSelector('[data-look=sfxClick]',{state:'attached'});
ok(await p.evaluate(()=>['lembut','kaca','kayu','mekanik','off'].every(v=>!!document.querySelector('[data-look=sfxClick][value='+v+']'))),'5 pilihan suara klik tersedia');
const before=await cnt();await p.click('[data-look=sfxClick][value=kayu]',{force:true});await p.waitForTimeout(500);ok(await cnt()>before,'memilih jenis suara memutar contohnya');
ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('myfile.settings')).sfxClick==='kayu'),'pilihan tersimpan');
await p.click('[data-look=sfxClick][value=off]',{force:true});await p.waitForTimeout(300);const n2=await cnt();await p.click('#brandBtn');await p.waitForTimeout(400);ok(await cnt()===n2,'mode Senyap: klik tidak berbunyi');
await p.click('[data-look=sfxClick][value=lembut]',{force:true});
// suara khusus: pratinjau mulai/siap + hasil selesai (Word → PDF)
await p.goto(U+'#/import');const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('.dropzone')]);await fc.setFiles(__dirname+'/samples/proposal.docx');await p.waitForTimeout(800);
await p.goto(U+'#/tools/to-pdf');await p.waitForSelector('#kPv');await p.waitForTimeout(400);
await p.locator('input[name=kpick]').first().check().catch(async()=>{await p.click('text=Pilih manual');await p.click('[data-all="1"]')});
const c0=await cnt();await p.waitForSelector('.pv-after img',{timeout:40000});await p.waitForTimeout(1200);const c1=await cnt();
ok(c1-c0>=6,'suara khusus pratinjau (mulai + siap): +'+(c1-c0)+' elemen suara');
await p.click('#kRun');await p.click('[data-r="1"]');await p.waitForSelector('[data-dl="0"]',{timeout:60000});await p.waitForTimeout(600);const c2=await cnt();
ok(c2-c1>=8,'suara khusus hasil selesai (arpeggio): +'+(c2-c1));
// Senyap: konteks baru dengan sfxCue=off
const ctx2=await b.newContext({viewport:{width:1280,height:720}});await ctx2.addInitScript(()=>{localStorage.setItem('myfile.settings',JSON.stringify({sfxCue:'off',sfxClick:'off'}));window.__osc=0;window.__src=0;const A=window.AudioContext;window.AudioContext=class extends A{createOscillator(){window.__osc++;return super.createOscillator()}createBufferSource(){window.__src++;return super.createBufferSource()}}});
const q=await ctx2.newPage();await q.goto(U+'#/import');await q.waitForSelector('#boot',{state:'detached',timeout:20000});const [f2]=await Promise.all([q.waitForEvent('filechooser'),q.click('.dropzone')]);await f2.setFiles(__dirname+'/samples/proposal.docx');await q.waitForTimeout(800);
await q.goto(U+'#/tools/to-pdf');await q.waitForSelector('#kPv');await q.waitForTimeout(400);await q.locator('input[name=kpick]').first().check().catch(async()=>{await q.click('text=Pilih manual');await q.click('[data-all="1"]')});
await q.waitForSelector('.pv-after img',{timeout:40000});await q.waitForTimeout(1200);ok(await q.evaluate(()=>window.__osc+window.__src)===0,'suara khusus Senyap: tidak berbunyi');
console.log(pass+' lulus, '+fail+' gagal');await b.close();process.exit(fail?1:0)})()

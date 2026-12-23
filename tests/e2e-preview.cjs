const {chromium}=require('/opt/npm-tools/node_modules/playwright');
const _l=chromium.launch.bind(chromium);chromium.launch=async(o)=>{const b=await _l(o);const nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.route('**/assets/video/**',r=>r.fulfill({status:404,body:''}));return c};return b}; // tanpa video: uji ini bukan tentang intro
const U='http://localhost:8765/';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:(fail++,console.log('FAIL',m));console.log(c?'ok  ':'FAIL',m)};
(async()=>{const b=await chromium.launch();const errs=[];const ctx0=await b.newContext({viewport:{width:1360,height:900}});await ctx0.addInitScript(()=>{try{localStorage.setItem('myfile.settings',JSON.stringify({intro:'off'}))}catch(e){}});const p=await ctx0.newPage();
p.on('console',m=>m.type()==='error'&&!/status of 404/.test(m.text())&&errs.push(m.text()));p.on('pageerror',e=>errs.push('PE '+e.message));
await p.goto(U+'#/import');await p.waitForSelector('#boot',{state:'detached'});
const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('.dropzone')]);await fc.setFiles([''+__dirname+'/samples/a.pdf',''+__dirname+'/samples/b.pdf']);await p.waitForTimeout(700);
// rotate (kit)
await p.goto(U+'#/tools/rotate');await p.waitForSelector('#kPv');await p.waitForTimeout(500);
await p.locator('input[name=kpick]').first().check();await p.waitForTimeout(1800);
ok(await p.locator('.pv-after img').count()===1,'rotate: pratinjau Sesudah tampil');
ok(await p.locator('.pv-side img').count()===2,'rotate: Sebelum & Sesudah tampil');
const dim=()=>p.evaluate(()=>[...document.querySelectorAll('.pv-side img')].map(i=>[i.naturalWidth,i.naturalHeight]));
const d1=await dim();
await p.selectOption('#oDeg','180');await p.waitForTimeout(1800);const d2=await dim();ok(d2[1][0]!==d1[1][0]||d2[1][1]!==d1[1][1]||false,'rotate: pratinjau berubah mengikuti opsi '+JSON.stringify(d1)+' -> '+JSON.stringify(d2));console.log('opts',await p.locator('#kOpts').innerText().then(t=>t.slice(0,120).replace(/\n/g,'|')));
await p.screenshot({path:'pv_rotate.png'});
// merge
await p.goto(U+'#/tools/merge');await p.waitForSelector('#pv');await p.click('text=Pilih manual');await p.click('[data-all="1"]');await p.waitForTimeout(2200);
ok(await p.locator('.pv-after img').count()===1,'merge: pratinjau tampil');
ok((await p.locator('.pv-after .pv-nav').innerText()).includes('/ 5'),'merge: hasil 5 halaman (2+3)');
await p.click('.pv-after [data-pg="1"]');await p.waitForTimeout(600);ok((await p.locator('.pv-after .pv-nav').innerText()).includes('2 / 5'),'merge: navigasi halaman');
await p.screenshot({path:'pv_merge.png'});
// split
await p.goto(U+'#/tools/split');await p.waitForTimeout(1500);
await p.locator('input[name=pdf]').first().check();await p.waitForTimeout(2000);
ok(await p.locator('.pv-after img').count()===1,'split: pratinjau tampil');
// compress manual
await p.goto(U+'#/tools/compress');await p.waitForSelector('#pv');await p.click('text=Pilih manual').catch(()=>{});await p.click('[data-all="1"]').catch(()=>{});await p.waitForTimeout(500);
await p.click('[data-pv-run]');await p.waitForTimeout(3000);
ok(await p.locator('.pv-after img').count()===1,'compress: pratinjau manual tampil');
// regresi: menu saat halaman sudah di-scroll
await p.goto(U+'#/tools');await p.waitForTimeout(600);await p.evaluate(()=>scrollTo(0,1400));await p.waitForTimeout(300);await p.mouse.click(60,34);await p.waitForTimeout(900);
ok(await p.evaluate(()=>scrollY)===1400,'menu dibuka saat scroll: posisi tidak melompat');
ok(await p.evaluate(()=>{const r=document.getElementById('menuPanel').getBoundingClientRect();return r.top>=60&&r.top<=100}),'menu muncul tepat di bawah header saat di-scroll');
await p.keyboard.press('Escape');await p.waitForTimeout(500);
// menu author
await p.goto(U+'#/');await p.waitForTimeout(500);await p.click('#brandBtn');await p.waitForTimeout(1000);
ok(await p.locator('.m-wa').getAttribute('href').then(h=>h.startsWith('https://wa.me/6287755046663')),'link WhatsApp benar');
ok((await p.locator('.m-author').innerText()).includes('Zainal Parhan'),'kartu pembuat ada');
await p.screenshot({path:'menu_author.png'});
console.log(pass,'lulus',fail,'gagal','errors:',errs);await b.close()})()

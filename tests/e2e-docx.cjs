const {chromium}=require('/opt/npm-tools/node_modules/playwright');
const _l=chromium.launch.bind(chromium);chromium.launch=async(o)=>{const b=await _l(o);const nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.route('**/assets/video/**',r=>r.fulfill({status:404,body:''}));return c};return b}; // tanpa video: uji ini bukan tentang intro
const U='http://localhost:8765/';
const fs=require('fs');let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'ok  ':'FAIL',m)};
(async()=>{const b=await chromium.launch();const errs=[];const ctx=await b.newContext({viewport:{width:1360,height:900},acceptDownloads:true});await ctx.addInitScript(()=>{try{localStorage.setItem('myfile.settings',JSON.stringify({intro:'off'}))}catch(e){}});const p=await ctx.newPage();
p.on('console',m=>m.type()==='error'&&!/status of 404/.test(m.text())&&errs.push(m.text()));p.on('pageerror',e=>errs.push('PE '+e.message));
await p.goto(U+'#/import');await p.waitForSelector('#boot',{state:'detached'});
const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('.dropzone')]);await fc.setFiles(__dirname+'/samples/proposal.docx');await p.waitForTimeout(800);
await p.goto(U+'#/tools/to-pdf');await p.waitForSelector('#kPv');await p.waitForTimeout(500);
await p.locator('input[name=kpick]').first().check().catch(async()=>{await p.click('text=Pilih manual');await p.click('[data-all="1"]')});
await p.waitForSelector('.pv-after img',{timeout:30000});await p.waitForTimeout(800);
ok(await p.locator('.pv-side img').count()===2,'Word: Sebelum & Sesudah sama-sama tampil sebagai gambar halaman');
const nav=await p.locator('.pv-after .pv-nav').innerText();ok(nav.includes('/ 19'),'hasil 19 halaman: '+nav.replace(/\n/g,' '));
ok((await p.locator('.pv-side').first().innerText()).includes('tampilan setia'),'Sebelum berlabel tampilan setia');
await p.locator('.pv').scrollIntoViewIfNeeded();await p.locator('.pv').screenshot({path:'docx_pv.png'});
await p.click('#kRun');await p.click('[data-r="1"]');await p.waitForSelector('[data-dl="0"]',{timeout:60000});const [dl]=await Promise.all([p.waitForEvent('download',{timeout:30000}),p.click('[data-dl="0"]')]);
const path=await dl.path();const buf=fs.readFileSync(path);ok(buf.slice(0,4).toString()==='%PDF'&&dl.suggestedFilename().endsWith('.pdf'),'unduh PDF: '+dl.suggestedFilename());

// PDF → Word (tata letak persis) lewat UI: pratinjau Sebelum/Sesudah + unduh .docx
await p.goto(U+'#/import');const [fc2]=await Promise.all([p.waitForEvent('filechooser'),p.click('.dropzone')]);await fc2.setFiles(__dirname+'/samples/rich.pdf');await p.waitForTimeout(800);
await p.goto(U+'#/tools/to-word');await p.waitForSelector('#kPv');await p.waitForTimeout(400);
await p.locator('input[name=kpick]').first().check().catch(async()=>{await p.click('text=Pilih manual');await p.click('[data-all="1"]')});
await p.waitForSelector('.pv-after img',{timeout:30000});await p.waitForTimeout(600);
ok(await p.locator('.pv-side img').count()===2,'PDF→Word: pratinjau Sebelum (PDF) & Sesudah (Word) tampil');
await p.click('#kRun');await p.click('[data-r="1"]');await p.waitForSelector('[data-dl="0"]',{timeout:60000});
const [dl2]=await Promise.all([p.waitForEvent('download',{timeout:30000}),p.click('[data-dl="0"]')]);
ok(dl2.suggestedFilename().endsWith('.docx')&&fs.readFileSync(await dl2.path()).slice(0,2).toString()==='PK','PDF→Word: unduh .docx ('+dl2.suggestedFilename()+')');
console.log(pass,'lulus',fail,'gagal','errors:',errs);await b.close();process.exit(fail?1:0)})()

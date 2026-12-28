// Uji: Rapikan nama menghentikan alur bila nomor hilang/ganda, memaparkan rincian, dan menunggu keputusan.
const {chromium}=require('/opt/npm-tools/node_modules/playwright');const fs=require('fs');const U='http://localhost:8765/';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:(fail++,console.log('FAIL '+m))};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});
await ctx.route('**/assets/intro/**',r=>r.fulfill({status:404,body:''}));
await ctx.addInitScript(()=>{try{localStorage.setItem('myfile.settings',JSON.stringify({intro:'off'}));sessionStorage.setItem('myfile.unlock','ca0d17e169d8065950db7e9b106f60ae53ef5844450e2f35d6f2b333568edda5')}catch{}});
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(U+'#/import');await p.waitForSelector('#boot',{state:'detached'});
const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('.dropzone')]);await fc.setFiles(fs.readdirSync(__dirname+'/numfiles').map(f=>__dirname+'/numfiles/'+f));await p.waitForTimeout(1200);
await p.goto(U+'#/tools/pipeline');await p.waitForSelector('#pipe');
{const cb=p.locator('.pick-list input[type=checkbox]');for(let i=0;i<await cb.count();i++)await cb.nth(i).check();}
await p.click('#flAdd');await p.click('[data-add="rapikan"]');await p.click('#flAdd');await p.click('[data-add="merge"]');
await p.click('#kRun');await p.waitForTimeout(300);
const okb=p.locator('dialog.modal button.btn-primary');if(await okb.count())await okb.click();
await p.waitForSelector('[data-dec="go"]',{timeout:30000});
const t=await p.locator('#flPvBody').innerText();
ok(/Alur dihentikan/i.test(t),'alur berhenti & menampilkan panel keputusan');
ok(/Nomor hilang \(2\)/.test(t)&&/003/.test(t)&&/005/.test(t),'rincian nomor hilang 003 & 005');
ok(/Nomor ganda \(1\)/.test(t)&&/004_c\.pdf/.test(t)&&/004_d\.pdf/.test(t),'rincian nomor ganda 004 + nama file');
ok(/1 tanpa nomor|Tanpa nomor.*\(1\)/.test(t)&&/lain\.pdf/.test(t),'file tanpa nomor disebut');
ok((await p.locator('.fl-node[data-s="warn"]').count())>=1,'kotak langkah kuning saat menunggu');
await p.waitForTimeout(1500);ok(await p.locator('[data-dec="go"]').isVisible(),'tetap menunggu (tidak jalan sendiri)');
await p.screenshot({path:'/tmp/numstop.png'});
await p.click('[data-dec="stop"]');await p.waitForTimeout(800);
ok(/Dihentikan di langkah Rapikan/.test(await p.locator('#kErr').innerText()),'Hentikan: pesan jelas, tidak ada hasil');
ok(await p.locator('#kOut > *').count()===0,'tidak ada file hasil setelah dihentikan');
// jalankan lagi lalu lanjutkan tetap
await p.click('#kRun');await p.waitForTimeout(300);if(await okb.count())await okb.click();
await p.waitForSelector('[data-dec="go"]',{timeout:30000});await p.click('[data-dec="go"]');
await p.waitForSelector('#kOut > *',{timeout:60000});ok(true,'Lanjutkan tetap: proses selesai & hasil muncul');
await p.click('.fl-node[data-n="0"]');await p.waitForTimeout(400);
ok(/Nomor hilang/.test(await p.locator('#flPvBody').innerText()),'klik kotak Rapikan setelah selesai: rincian tetap tampil');
ok(!errs.length,'tanpa error konsol '+errs.join('|'));
console.log(pass+' lulus, '+fail+' gagal');await b.close();process.exit(fail?1:0)})();

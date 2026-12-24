const {chromium}=require('/opt/npm-tools/node_modules/playwright');
const _l=chromium.launch.bind(chromium);chromium.launch=async(o)=>{const b=await _l(o);const nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.route('**/assets/video/**',r=>r.fulfill({status:404,body:''}));return c};return b}; // tanpa video: uji ini bukan tentang intro

let pass=0,fail=0;const ok=(c,m)=>{c?pass++:(fail++,console.log('FAIL',m));if(c)console.log('ok  ',m)};
const U='http://localhost:8765/';
(async()=>{const b=await chromium.launch();const errs=[],ext=[];
const ctx=await b.newContext({viewport:{width:1360,height:860},acceptDownloads:true});await ctx.addInitScript(()=>{try{localStorage.getItem('myfile.settings')||localStorage.setItem('myfile.settings',JSON.stringify({intro:'off'}))}catch(e){}});const p=await ctx.newPage();
p.on('console',m=>{if(m.type()==='error'&&!/status of 404/.test(m.text()))errs.push(m.text())});p.on('pageerror',e=>errs.push('PE '+e.message));
p.on('request',r=>{if(!r.url().startsWith(U)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))ext.push(r.url())});
// --- boot: progres nyata
let DLY=45;await p.route('**/js/**',async r=>{await new Promise(x=>setTimeout(x,DLY));try{await r.continue()}catch(e){}});
await p.goto(U,{waitUntil:'commit'});
await p.waitForSelector('#boot',{state:'attached'});const seen=new Set();const t=Date.now();
while(Date.now()-t<20000){const v=await p.evaluate(()=>document.getElementById('bootPct')?.textContent).catch(()=>null);if(v)seen.add(v);if(!await p.$('#boot'))break;await p.waitForTimeout(40)}
DLY=0;
ok(seen.size>=3,'progres boot naik bertahap: '+[...seen].join(','));
await p.waitForSelector('#boot',{state:'detached',timeout:8000});
ok(await p.evaluate(()=>window.__myfileReady===true),'boot selesai & ditandai siap');
ok(await p.locator('#sidebar').count()===0,'sidebar permanen tidak ada');
// --- menu dari logo
const panelHidden=await p.evaluate(()=>document.getElementById('menuPanel').hidden);ok(panelHidden,'menu tersembunyi awalnya');
await p.click('#brandBtn');await p.waitForTimeout(900);
ok(await p.getAttribute('#brandBtn','aria-expanded')==='true','aria-expanded true saat dibuka');
ok(await p.locator('#menuPanel .m-tool').count()===22,'22 fitur di menu');
ok(await p.locator('#menuPanel .m-item').count()===8,'8 navigasi di menu');
ok(await p.evaluate(()=>document.getElementById('menuPanel').contains(document.activeElement)),'fokus masuk ke menu');
await p.keyboard.press('Escape');await p.waitForTimeout(600);
ok(await p.evaluate(()=>document.getElementById('menuPanel').hidden),'Esc menutup menu');
ok(await p.evaluate(()=>document.activeElement.id==='brandBtn'),'fokus kembali ke logo');
await p.click('#brandBtn');await p.waitForTimeout(700);await p.mouse.click(1300,700);await p.waitForTimeout(600);
ok(await p.evaluate(()=>document.getElementById('menuPanel').hidden),'klik di luar menutup menu');
await p.click('#brandBtn');await p.waitForTimeout(700);await p.click('#menuPanel a[href="#/settings"]');await p.waitForTimeout(700);
ok(p.url().endsWith('#/settings'),'klik item menu pindah halaman');
ok(await p.evaluate(()=>document.getElementById('menuPanel').hidden),'menu menutup setelah pindah halaman');
// --- penampilan
await p.click('[data-look=accent][value=rose]',{force:true});await p.click('[data-look=density][value=compact]',{force:true});await p.click('[data-look=radius][value=round]',{force:true});await p.click('[data-look=fs][value=lg]',{force:true});await p.click('[data-look=theme][value=light]',{force:true});
await p.waitForTimeout(1000);let a=await p.evaluate(()=>{const d=document.documentElement.dataset;return [d.accent,d.density,d.radius,d.fs,d.theme].join()});ok(a==='rose,compact,round,lg,light','atribut penampilan langsung terpasang: '+a);
await p.reload();
a=await p.evaluate(()=>{const d=document.documentElement.dataset;return [d.accent,d.density,d.radius,d.fs,d.theme].join()});ok(a==='rose,compact,round,lg,light','penampilan tersimpan setelah reload');
await p.waitForSelector('#boot',{state:'detached',timeout:8000});
await p.click('#lookReset');await p.waitForTimeout(1000);
a=await p.evaluate(()=>{const d=document.documentElement.dataset;return [d.accent,d.density,d.radius,d.fs,d.theme].join()});ok(a==='gold,comfy,soft,md,dark','reset penampilan');
await p.click('[data-look=motion][value=off]',{force:true});
await p.click('#brandBtn');await p.waitForTimeout(150);ok(await p.getAttribute('#brandBtn','aria-expanded')==='true' && await p.evaluate(()=>!document.getElementById('menuPanel').hidden),'menu tanpa animasi tetap berfungsi');await p.keyboard.press('Escape');
await p.click('[data-look=motion][value=full]',{force:true});
// --- impor + gabung
await p.goto(U+'#/import');await p.waitForSelector('.dropzone');
const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('.dropzone')]);await fc.setFiles([__dirname+'/samples/a.pdf',__dirname+'/samples/b.pdf']);await p.waitForTimeout(800);
ok((await p.locator('#wsChip b').innerText())==='2','chip workspace = 2 file');
await p.goto(U+'#/tools/merge');await p.waitForSelector('#run');await p.click('text=Pilih manual');await p.click('[data-all="1"]');
const dl=p.waitForEvent('download',{timeout:15000}).catch(()=>null);
await p.click('#run');await p.waitForTimeout(500);
const dlg=p.locator('dialog.modal[open] button').last();if(await dlg.count())await dlg.click();
await p.waitForSelector('.result-item',{timeout:15000});
ok(await p.locator('.result-item').count()>=1,'hasil gabung muncul');
// --- tema toggle header
await p.click('#themeToggle');await p.waitForTimeout(1000);ok(await p.evaluate(()=>document.documentElement.dataset.theme)==='light','tombol tema header bekerja');
// --- mobile
const m=await b.newContext({viewport:{width:390,height:800}});await m.addInitScript(()=>{try{localStorage.setItem('myfile.settings',JSON.stringify({intro:'off'}))}catch(e){}});const mp=await m.newPage();
await mp.goto(U);await mp.waitForSelector('#boot',{state:'detached',timeout:8000});
for(const h of ['#/','#/files','#/import','#/tools','#/settings','#/help','#/tools/merge','#/tools/pipeline']){await mp.goto(U+h);await mp.waitForTimeout(700);const o=await mp.evaluate(()=>document.documentElement.scrollWidth-innerWidth);ok(o<=0,'mobile tanpa overflow '+h+' ('+o+')');}
await mp.click('#brandBtn');await mp.waitForTimeout(800);
ok(await mp.evaluate(()=>{const r=document.getElementById('menuPanel').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1}),'menu mobile pas lebar layar');
ok(await mp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'menu mobile tanpa overflow');
ok(ext.length===0,'tidak ada request eksternal '+ext.join());
ok(errs.length===0,'tanpa error konsol '+errs.join(' | '));
console.log(`\n${pass} lulus, ${fail} gagal`);await b.close();process.exit(fail?1:0)})()

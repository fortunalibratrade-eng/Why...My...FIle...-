const {chromium}=require('/opt/npm-tools/node_modules/playwright');
const U='http://localhost:8765/';const fs=require('fs');let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'ok  ':'FAIL',m)};
(async()=>{const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:1280,height:900},acceptDownloads:true});await ctx.route('**/assets/intro/**',r=>r.fulfill({status:404,body:''}));
await ctx.addInitScript(()=>{try{localStorage.setItem('myfile.settings',JSON.stringify({intro:'off'}));sessionStorage.setItem('myfile.unlock','ca0d17e169d8065950db7e9b106f60ae53ef5844450e2f35d6f2b333568edda5')}catch{}});
const p=await ctx.newPage();p.on('console',m=>m.type()==='error'&&!/status of 404/.test(m.text())&&errs.push(m.text()));p.on('pageerror',e=>errs.push('PE '+e.message));
if(process.env.THROTTLE){const c=await ctx.newCDPSession(p);await c.send('Emulation.setCPUThrottlingRate',{rate:+process.env.THROTTLE})}
await p.goto(U+'#/import');await p.waitForSelector('#boot',{state:'detached'});
const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('.dropzone')]);await fc.setFiles([__dirname+'/samples/a.pdf',__dirname+'/samples/b.pdf',__dirname+'/samples/proposal.docx','/tmp/rusak.pdf']);await p.waitForTimeout(1000);
await p.goto(U+'#/tools/pipeline');await p.waitForSelector('#pipe');await p.waitForTimeout(500);
ok(await p.locator('.fl-node').count()===0,'alur awal kosong (tanpa langkah)');
ok(await p.locator('#flAdd').count()===1,'tombol ＋ ada');
await p.click('#flAdd');ok(await p.locator('#flMenu').isVisible(),'menu langkah terbuka');
ok(await p.locator('#flMenu [data-add]').count()>=8,'menu memuat semua langkah');
await p.click('[data-add="cek"]');await p.click('#flAdd');await p.click('[data-add="topdf"]');await p.click('#flAdd');await p.click('[data-add="merge"]');await p.click('#flAdd');await p.click('[data-add="compress"]');
ok(await p.locator('.fl-node:not(.fl-end)').count()===4,'4 langkah ditambah bebas satu per satu');
ok(await p.locator('.fl-end').count()===1,'kotak SELESAI otomatis di ujung');
// geser: pindahkan "Kompres" ke kiri lalu kembalikan
ok(await p.locator('#flDetail').isVisible(),'langkah yang baru ditambah langsung terbuka pengaturannya');await p.click('.fl-node[data-n="3"]');ok(!(await p.locator('#flDetail').count()),'klik kotak lagi menutupnya');await p.click('.fl-node[data-n="3"]');
await p.click('[data-mv="3"][data-d="-1"]');let labs=await p.locator('.fl-node:not(.fl-end) .fl-lab').allInnerTexts();ok(labs[2]==='KOMPRES','geser kiri bekerja: '+labs.join(','));
await p.click('[data-mv="2"][data-d="1"]');labs=await p.locator('.fl-node:not(.fl-end) .fl-lab').allInnerTexts();ok(labs.join()==='CEK FILE,CONVERT ALL TO PDF,GABUNG PDF,KOMPRES','urutan kembali: '+labs.join(','));
await p.screenshot({path:'/tmp/flow_idle.png'});
// rekam perubahan status
await p.evaluate(()=>{window.__log=[];const mo=new MutationObserver(ms=>{for(const m of ms){const t=m.target;if(m.attributeName==='data-s')window.__log.push(`${t.dataset.n}:${t.dataset.s}`);if(m.attributeName==='class'&&t.classList.contains('fl-arrow')&&t.classList.contains('on'))window.__log.push(`arrow${t.dataset.a}`)}});mo.observe(document.querySelector('#pipe'),{attributes:true,subtree:true,attributeFilter:['data-s','class'],childList:false})});
await p.locator('input[type=checkbox][data-pick], .kfile input[type=checkbox]').first().waitFor({timeout:3000}).catch(()=>{});
const sel=p.locator('[data-all="1"]');if(await sel.count())await sel.first().click().catch(()=>{});
// atur nama hasil lewat kotak SELESAI
await p.click('.fl-node[data-n="fin"]');ok(await p.locator('#flOpt').isVisible(),'klik SELESAI membuka pengaturan nama file hasil');
await p.click('[data-om="custom"]');await p.fill('[data-o="nama"]','Laporan');await p.fill('[data-o="akhiran"]','_final');await p.check('[data-o="tanggal"]');
ok(/^Laporan_final_\d{4}-\d{2}-\d{2}\.pdf$/.test(await p.locator('#flEx').innerText()),'contoh nama langsung diperbarui');
await p.click('.fl-node[data-n="fin"]');
const T0=Date.now();await p.click('#kRun');await p.click('[data-r="1"]');
await p.waitForSelector('#flPvBody .fl-row',{timeout:8000});ok(true,'laporan Cek file muncul saat berjalan');
const lv=[];for(let k=0;k<8;k++){lv.push(await p.evaluate(()=>[...document.querySelectorAll('.fl-node:is([data-s="run"],[data-s="warn"])')].map(n=>+(n.dataset.lv||0))));await p.waitForTimeout(350)}console.log('level air',JSON.stringify(lv));
await p.screenshot({path:'/tmp/flow_mid.png'});ok(await p.locator('#kPv').count()===0,'kotak pratinjau bawaan dimatikan (hanya satu pratinjau, sinkron)');ok(await p.locator('.fl-node canvas.fl-cv').count()>=3,'air: kanvas liquid per kotak');ok(await p.locator('#flow svg.fl-pipes .pp').count()>=3,'pipa SVG antar kotak');
await p.waitForSelector('[data-dl="0"]',{timeout:60000}).catch(async()=>{await p.screenshot({path:'/tmp/flow_fail.png'});console.log('ERR:',await p.locator('#kErr').innerText(),'|',await p.locator('#flStatus').innerText(),'|',await p.locator('#kSum').innerText())});
const log=await p.evaluate(()=>window.__log);console.log('total ms',Date.now()-T0);console.log(log.join(' '));
ok(log.includes('0:run')&&log.includes('0:warn')&&log.indexOf('0:warn')<log.indexOf('0:done'),'Cek file: berjalan → kuning (file rusak) → hijau');
ok(log.indexOf('0:done')<log.indexOf('arrow0')&&log.indexOf('arrow0')<log.indexOf('1:run'),'panah muncul setelah langkah 1 selesai, sebelum langkah 2');
ok(['0','1','2','3','fin'].every(k=>log.includes(k+':done')),'semua kotak + SELESAI berakhir hijau');
ok((await p.locator('.fl-node[data-s="done"]').count())===5,'5 kotak berstatus selesai');
const hasil=await p.locator('[data-dl="0"]').first().evaluate(e=>e.closest('li,tr,div')?.innerText||'');ok(/Laporan_final_\d{4}-\d{2}-\d{2}\.pdf/.test(await p.locator('body').innerText()),'nama file hasil memakai pengaturan: Laporan_final_<tanggal>.pdf');
const st=await p.locator('#flStatus').innerText();ok(/selesai/i.test(st),'status akhir: '+st);
const caps=await p.locator('.fl-cap').allInnerTexts();ok(caps[0].includes('dilewati'),'info proses di bawah kotak: '+caps.join(' | '));
await p.screenshot({path:'/tmp/flow_done.png'});
await p.click('.fl-node[data-n="0"]');await p.waitForTimeout(300);ok(await p.locator('#flPvBody .fl-row.bad').count()===1&&(await p.locator('#flPvBody').innerText()).includes('rusak.pdf'),'klik kotak 1: laporan Cek file menandai rusak.pdf');
await p.click('.fl-node[data-n="1"]');await p.waitForFunction(()=>document.querySelectorAll('#flPvBody .pv-side img').length>=2,null,{timeout:60000});ok(await p.locator('#flPvBody .pv-side img').count()===2,'klik kotak 2: pratinjau Sebelum/Sesudah hasil convert PDF');
await p.click('.fl-node[data-n="2"]');await p.waitForTimeout(2500);ok((await p.locator('#flPvBody').innerText()).includes('digabung'),'klik kotak 3: pratinjau hasil gabungan');
await p.screenshot({path:'/tmp/flow_pv.png'});
// klik SELESAI setelah selesai: kotak tetap hijau & ringkasan hasil akhir tampil; lalu klik langkah lain tetap menampilkan pratinjaunya
await p.click('.fl-node[data-n="fin"]');await p.waitForTimeout(600);
ok(await p.locator('.fl-node[data-s="done"]').count()===await p.locator('.fl-node[data-n]').count(),'klik SELESAI: semua kotak tetap hijau (tidak reset)');
ok(/hasil akhir/.test(await p.locator('#flPvSub').innerText()),'klik SELESAI: ringkasan hasil akhir muncul di Hasil / Pratinjau');
await p.click('.fl-node[data-n="2"]');await p.waitForTimeout(1200);
ok((await p.locator('#flPvSub').innerText()).includes('Langkah 3')&&await p.locator('.fl-node.pin[data-n="2"]').count()===1,'klik langkah lagi setelah SELESAI: pratinjaunya muncul & kotak ditandai');
await p.click('.fl-node[data-n="2"]');await p.waitForTimeout(500);
ok((await p.locator('#flPvSub').innerText()).includes('Langkah 3'),'klik ulang kotak yang sama setelah selesai tidak menghilangkan pratinjau');
// Buat baru: pilih ulang FILE saja, langkah tetap
ok(await p.locator('#kNew').isVisible(),'tombol Buat baru muncul setelah selesai');
const nStep=await p.locator('.fl-node[data-n]').count();
await p.click('#kNew');await p.waitForTimeout(500);
ok(await p.locator('.pick-row input:checked, .pick-list input:checked').count()===0,'Buat baru: tidak ada file terpilih (pilih ulang file)');
ok(await p.locator('.fl-node[data-n]').count()===nStep,'Buat baru: susunan langkah tetap');
ok(await p.locator('.fl-node.done, .fl-node.is-done').count()===0,'Buat baru: kotak kembali kosong/idle');
ok(await p.locator('#kOut > *').count()===0,'Buat baru: hasil lama dibersihkan');
ok(await p.locator('#kNew').isHidden(),'tombol Buat baru tersembunyi lagi');
{const cb=p.locator('.pick-list input[type=checkbox]');for(let i=0;i<await cb.count();i++)await cb.nth(i).check();}await p.waitForTimeout(300);
// gagal: langkah butuh PDF tanpa topdf
if(await p.locator('[data-edit]').count())await p.click('[data-edit]');await p.click('.fl-node[data-n="1"]');await p.click('[data-rm="1"]');await p.click('#kRun');await p.waitForTimeout(300);
ok(/butuh PDF/.test(await p.locator('#kErr').innerText()),'validasi: langkah butuh PDF memberi pesan jelas');
ok(!errs.length,'tanpa error konsol '+errs.join('|').slice(0,200));
console.log(pass+' lulus, '+fail+' gagal');await b.close();process.exit(fail?1:0)})();

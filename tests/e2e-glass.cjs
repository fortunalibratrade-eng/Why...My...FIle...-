// Uji: gaya Glassmorphism 2.0 — foto latar per tema, acak, unggah foto sendiri, hemat daya, persist.
const {chromium}=require('/opt/npm-tools/node_modules/playwright');const U='http://localhost:8765/';
const _l=chromium.launch.bind(chromium);chromium.launch=async(o)=>{const b=await _l(o);const nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.route('**/assets/video/**',r=>r.fulfill({status:404}));return c};return b};
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'ok  ':'FAIL',m)};
const fs=require('fs'),zlib=require('zlib');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1280,height:800}});const errs=[];
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/status of 404/.test(m.text()))errs.push(m.text())});
await p.goto(U);await p.waitForSelector('#boot',{state:'detached',timeout:30000});await p.waitForTimeout(500);
const A=(k)=>p.evaluate((k)=>document.documentElement.getAttribute(k),k);
ok(await A('data-style')==='classic','bawaan: gaya Klasik');
ok(await p.evaluate(()=>{const e=document.querySelector('.bg-photo');return !e||getComputedStyle(e).display==='none'}),'Klasik: tanpa lapisan foto');
await p.evaluate(()=>{location.hash='#/settings'});await p.waitForSelector('[data-look=style][value=glass]',{state:'attached'});
await p.evaluate(()=>{sessionStorage.setItem('myfile.rnd.dark','d3');sessionStorage.setItem('myfile.rnd.light','l2')});
await p.click('[data-look=style][value=glass]',{force:true});await p.waitForTimeout(900);
ok(await A('data-style')==='glass','pilih Glass 2.0 → data-style=glass');
ok(await A('data-photo')==='on','foto latar aktif');
const bg=()=>p.evaluate(()=>[...document.querySelectorAll('.bg-photo i')].map(i=>i.classList.contains('on')?i.style.backgroundImage:'').join(''));
ok(/assets\/bg\/d3(-[smx])?\.jpg/.test(await bg()),'tema gelap memakai foto gelap (d3)');
const cb=await p.evaluate(()=>getComputedStyle(document.querySelector('.card')).backdropFilter);ok(/blur/.test(cb),'kartu memakai backdrop-filter blur');
const rad=await p.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('.btn')).borderTopLeftRadius));ok(rad>=18,'tombol berbentuk pil kaca');
// ganti ke terang → foto berbeda
await p.click('#themeToggle');await p.waitForTimeout(3200);
ok(await A('data-theme')==='light'&&/assets\/bg\/l2(-[smx])?\.jpg/.test(await bg()),'tema terang memakai foto terang berbeda (l2)');
// pilih foto spesifik
await p.evaluate(()=>{location.hash='#/settings'});await p.waitForSelector('[data-photo=light][value=l5]',{state:'attached'});
await p.click('[data-photo=light][value=l5]',{force:true});await p.waitForTimeout(1500);
ok(/assets\/bg\/l5(-[smx])?\.jpg/.test(await bg()),'memilih foto terang tertentu (l5) langsung dipakai');
// acak ulang menghasilkan foto lain
await p.click('[data-reroll=light]');await p.waitForTimeout(1500);
const r1=await bg();ok(/assets\/bg\/l\d(-[smx])?\.jpg/.test(r1)&&!/l5(-[smx])?\.jpg/.test(r1),'"Acak ulang" memilih foto lain');
// unggah foto sendiri
const png=(()=>{const W=64,H=40,raw=Buffer.alloc((W*3+1)*H);for(let y=0;y<H;y++){raw[y*(W*3+1)]=0;for(let x=0;x<W;x++){const o=y*(W*3+1)+1+x*3;raw[o]=200;raw[o+1]=60+x;raw[o+2]=120}}
 const crc=(buf)=>{let c,t=[];for(let n=0;n<256;n++){c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}let r=0xFFFFFFFF;for(const x of buf)r=t[(r^x)&255]^(r>>>8);return(r^0xFFFFFFFF)>>>0};
 const ch=(ty,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(ty),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c])};
 const ih=Buffer.alloc(13);ih.writeUInt32BE(W,0);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch('IHDR',ih),ch('IDAT',zlib.deflateSync(raw)),ch('IEND',Buffer.alloc(0))])})();
fs.writeFileSync('/tmp/foto.png',png);
await p.setInputFiles('[data-up=light]','/tmp/foto.png');await p.waitForTimeout(1800);
ok(/blob:/.test(await bg()),'foto sendiri diunggah & dipakai (blob)');
ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('myfile.settings')).photoLight)==='custom','pilihan "Foto saya" tersimpan');
await p.reload();await p.waitForSelector('#boot',{state:'detached',timeout:30000});await p.waitForTimeout(1500);
ok(await A('data-style')==='glass'&&/blob:/.test(await bg()),'setelah muat ulang: gaya & foto sendiri tetap');
await p.evaluate(()=>{location.hash='#/settings'});await p.waitForSelector('[data-delcustom=light]',{state:'attached'});
await p.click('[data-delcustom=light]');await p.waitForTimeout(1500);
ok(!/blob:/.test(await bg()),'hapus foto saya → kembali ke foto bawaan');
// tanpa foto
await p.click('[data-photo=light][value=none]',{force:true});await p.waitForTimeout(900);
ok(await A('data-photo')===null,'"Tanpa foto" → memakai mesh gradien kaca');
// hemat daya mematikan blur
await p.click('[data-sw=lite]');await p.waitForTimeout(500);
ok(await p.evaluate(()=>getComputedStyle(document.querySelector('.card')).backdropFilter)==='none','mode hemat: blur dimatikan');
await p.click('[data-sw=lite]');await p.waitForTimeout(300);
// slider blur
await p.evaluate(()=>{const r=document.querySelector('#glBlur');r.value=40;r.dispatchEvent(new Event('input',{bubbles:true}))});await p.waitForTimeout(300);
ok(await p.evaluate(()=>parseInt(document.documentElement.style.getPropertyValue('--gl-blur')))>=20,'slider kekuatan blur bekerja');
// kualitas: Otomatis (bawaan) / Rendah / Sedang / Tinggi / Ultra
await p.click('[data-look=style][value=glass]',{force:true});await p.waitForTimeout(600);
await p.click('[data-look=quality][value=auto]',{force:true});await p.waitForTimeout(400);
ok(await A('data-qmode')==='auto'&&['low','mid','high','ultra'].includes(await A('data-q')),'Otomatis: tingkat dipilih sesuai perangkat ('+await A('data-q')+')');
ok(/Sekarang dipakai/.test(await p.textContent('#qLive')),'keterangan "sedang dipakai" tampil');
await p.click('[data-photo=light][value=random]',{force:true});await p.waitForTimeout(500);
const lvl=async(v)=>{await p.click(`[data-look=quality][value=${v}]`,{force:true});await p.waitForTimeout(1300)};
await lvl('low');ok(await A('data-q')==='low'&&await p.evaluate(()=>document.documentElement.classList.contains('lite')),'Rendah: mode ringan aktif');
ok(/-s\.jpg/.test(await bg())||await A('data-photo')===null,'Rendah: foto resolusi kecil');
await lvl('mid');ok(await A('data-q')==='mid'&&/-m\.jpg/.test(await bg()),'Sedang: foto 1440');
await lvl('high');ok(await A('data-q')==='high'&&/assets\/bg\/[dl]\d\.jpg/.test(await bg()),'Tinggi: foto 1920');
await lvl('ultra');ok(await A('data-q')==='ultra'&&/-x\.jpg/.test(await bg()),'Ultra: foto 2560');
const bl=await p.evaluate(()=>document.documentElement.style.getPropertyValue('--gl-blur'));ok(parseInt(bl)>24,'Ultra: blur lebih kuat ('+bl+')');
ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('myfile.settings')).quality)==='ultra','pilihan kualitas tersimpan');
await p.reload();await p.waitForSelector('#boot',{state:'detached',timeout:30000});await p.waitForTimeout(800);ok(await A('data-q')==='ultra'&&await A('data-qmode')==='manual','setelah muat ulang: kualitas manual bertahan');
await p.evaluate(()=>{location.hash='#/settings'});await p.waitForSelector('[data-goto=sec-perf]');
await p.click('[data-goto=sec-sound]');await p.waitForTimeout(1500);ok(await p.evaluate(()=>document.querySelector('#sec-sound').getBoundingClientRect().top<400),'navigasi cepat menggulir ke bagian');
await p.click('[data-look=quality][value=auto]',{force:true});await p.waitForTimeout(500);
// kembali klasik
await p.click('[data-look=style][value=classic]',{force:true});await p.waitForTimeout(600);
ok(await A('data-style')==='classic'&&await A('data-photo')===null,'kembali ke Klasik: foto hilang');
ok(errs.length===0,'tanpa error konsol '+errs.join('|'));
console.log(`${pass} lulus, ${fail} gagal`);await b.close();process.exit(fail?1:0)})();

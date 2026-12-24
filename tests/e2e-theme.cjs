// Uji: animasi ganti tema (gelembung), warna aksen kustom, nuansa latar, volume suara klik.
const {chromium}=require('/opt/npm-tools/node_modules/playwright');const U='http://localhost:8765/';
const _l=chromium.launch.bind(chromium);chromium.launch=async(o)=>{const b=await _l(o);const nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.route('**/assets/video/**',r=>r.fulfill({status:404,body:''}));return c};return b};
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'ok  ':'FAIL',m)};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const ctx=await b.newContext({viewport:{width:1280,height:720}});const errs=[];
await ctx.addInitScript(()=>{window.__osc=0;const A=window.AudioContext;window.AudioContext=class extends A{createOscillator(){window.__osc++;return super.createOscillator()}}});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(U);await p.waitForSelector('#boot',{state:'detached',timeout:30000});await p.waitForTimeout(600);
const th=()=>p.evaluate(()=>document.documentElement.dataset.theme);
ok(await th()==='dark','mulai dari tema gelap');
await p.click('#themeToggle');await p.waitForTimeout(250);
ok(await p.evaluate(()=>!!document.querySelector('canvas[aria-hidden="true"]')),'gelembung muncul saat tombol tema diklik');
ok(await th()==='dark','tema belum berganti saat gelembung baru keluar (berganti di tengah efek)');
await p.waitForTimeout(900);ok(await th()==='light','tema terang terpasang di tengah efek');
ok(await p.evaluate(()=>document.documentElement.classList.contains('theme-fx')),'transisi warna perlahan aktif');
await p.waitForTimeout(3200);ok(await p.evaluate(()=>!document.querySelector('canvas[aria-hidden="true"]')&&!document.documentElement.classList.contains('theme-fx')),'efek bersih setelah selesai');
await p.click('#themeToggle');await p.waitForTimeout(1500);ok(await th()==='dark','kembali ke gelap (arah sebaliknya)');await p.waitForTimeout(2800);
// klik ganda cepat tidak merusak
await p.click('#themeToggle');await p.click('#themeToggle',{force:true}).catch(()=>{});await p.waitForTimeout(3500);ok(['dark','light'].includes(await th())&&await p.evaluate(()=>!document.querySelector('canvas[aria-hidden="true"]')),'klik beruntun aman');
// gerak dimatikan → langsung
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('myfile.settings')||'{}');s.motion='off';localStorage.setItem('myfile.settings',JSON.stringify(s))});await p.reload();await p.waitForSelector('#boot',{state:'detached',timeout:30000});
const before=await th();await p.click('#themeToggle');await p.waitForTimeout(150);ok(await th()!==before&&await p.evaluate(()=>!document.querySelector('canvas[aria-hidden="true"]')),'animasi "Mati": tema langsung berganti tanpa efek');
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('myfile.settings'));s.motion='full';s.theme='dark';localStorage.setItem('myfile.settings',JSON.stringify(s))});await p.reload();await p.waitForSelector('#boot',{state:'detached',timeout:30000});
// warna kustom
await p.evaluate(()=>{location.hash='#/settings'});await p.waitForSelector('#ccAcc',{state:'attached'});
ok(await p.evaluate(()=>!!document.querySelector('[data-look=accent][value=custom]')),'opsi aksen "Kustom" ada');
await p.fill('#ccAccHex','#ff2d95');await p.waitForTimeout(200);
const acc=await p.evaluate(()=>({a:document.documentElement.dataset.accent,v:getComputedStyle(document.documentElement).getPropertyValue('--ac-d').trim(),s:JSON.parse(localStorage.getItem('myfile.settings')).accentHex}));
ok(acc.a==='custom'&&/^#[0-9a-f]{6}$/i.test(acc.v)&&acc.s==='#ff2d95','aksen kustom diterapkan ('+acc.v+')');
const lum=(h)=>{const n=parseInt(h.slice(1),16);return ((n>>16&255)*.3+(n>>8&255)*.59+(n&255)*.11)/255};ok(lum(acc.v)>0.35,'di tema gelap aksen otomatis cukup terang agar terbaca');
await p.fill('#ccAccHex','#00ffcc');await p.waitForTimeout(150);ok(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--ac-d').trim())!==acc.v,'mengganti warna memperbarui aksen');
await p.evaluate(()=>{const e=document.querySelector('#ccBg');e.value='#2244aa';e.dispatchEvent(new Event('input',{bubbles:true}))});await p.waitForTimeout(200);
const bg=await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--bg-base').trim());ok(bg&&bg.toLowerCase()!=='#0d0c0a','nuansa latar mengubah warna latar ('+bg+')');
await p.reload();await p.waitForSelector('#boot',{state:'detached',timeout:30000});ok(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--ac-d').trim().length>0&&document.documentElement.dataset.accent==='custom'),'warna kustom bertahan setelah reload (tanpa kilatan)');
await p.evaluate(()=>{location.hash='#/settings'});await p.waitForSelector('#ccBgReset',{state:'attached'});await p.click('#ccBgReset');await p.waitForTimeout(200);ok(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--bg-base').trim().toLowerCase()==='#0d0c0a'),'tombol Bawaan mengembalikan latar');
await p.evaluate(()=>document.querySelector('[data-look=accent][value=gold]').click());await p.waitForTimeout(600);ok(await p.evaluate(()=>!document.documentElement.style.getPropertyValue('--ac-d')),'memilih aksen preset menghapus warna kustom');
// volume klik
await p.waitForSelector('#sfxVol',{state:'attached'});
await p.evaluate(()=>{window.__osc=0;const e=document.querySelector('#sfxVol');e.value=100;e.dispatchEvent(new Event('change',{bubbles:true}))});await p.waitForTimeout(500);
ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('myfile.settings')).sfxVol===100&&window.__osc>=2),'slider volume tersimpan & memutar contoh');
console.log(pass+' lulus, '+fail+' gagal',errs.length?errs:'');await b.close();process.exit(fail?1:0)})()

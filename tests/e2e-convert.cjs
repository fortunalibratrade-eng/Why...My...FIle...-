// Uji kesetiaan konversi: bandingkan TEKS (urutan kata) dan JUMLAH HALAMAN sebelum vs sesudah. Butuh server statis :8765.
const {chromium}=require('/opt/npm-tools/node_modules/playwright');
const _l=chromium.launch.bind(chromium);chromium.launch=async(o)=>{const b=await _l(o);const nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.route('**/assets/video/**',r=>r.fulfill({status:404,body:''}));return c};return b}; // tanpa video: uji ini bukan tentang intro
const fs=require('fs');const S=__dirname+'/samples/';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'ok  ':'FAIL',m)};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext();await ctx.addInitScript(()=>localStorage.setItem('myfile.settings',JSON.stringify({intro:'off'})));const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/status of 404/.test(m.text())&&errs.push(m.text()));
await p.goto('http://localhost:8765/');await p.waitForSelector('#boot',{state:'detached'});
const run=(name,mode)=>p.evaluate(async([name,b64,mode])=>{
 const C=await import('/js/core/convert.js');const R=await import('/js/core/pdf-render.js');const D=await import('/js/core/docx-pdf.js');
 const norm=s=>s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu,' ').split(/\s+/).filter(Boolean);
 const pdfText=async(bytes)=>{const s=await R.bukaPdf(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'x');let t='';for(let i=1;i<=s.numPages;i++)t+=' '+await s.teks(i);const n=s.numPages;await s.destroy();return {t,n}};
 const lcs=(a,b)=>{const m=a.length,n=b.length;let prev=new Uint16Array(n+1);for(let i=1;i<=m;i++){const cur=new Uint16Array(n+1);for(let j=1;j<=n;j++)cur[j]=a[i-1]===b[j-1]?prev[j-1]+1:Math.max(prev[j],cur[j-1]);prev=cur}return prev[n]};
 const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const file=new File([bytes],name);
 try{
  if(mode==='docx->pdf'){const r=await C.keBerkasPdf(file);const o=await pdfText(r.bytes);const {blok}=await C.keBlok(file);const src=norm(blok.map(x=>x.text||(x.rows||[]).flat().join(' ')).join(' '));const dst=norm(o.t);return {pages:o.n,sim:lcs(src,dst)/Math.max(1,src.length),words:src.length}}
  if(mode==='pdf->docx'){const orig=await pdfText(bytes);const r=await C.pdfKeDocxPersis(file);const back=await D.docxKePdf(r.bytes);const o=await pdfText(back.bytes);const a=norm(orig.t),c=norm(o.t);return {pages:o.n,origPages:orig.n,sim:lcs(a,c)/Math.max(1,a.length),words:a.length}}
  if(mode==='xlsx->pdf'){const r=await C.keBerkasPdf(file);const o=await pdfText(r.bytes);const {sheets}=await C.keTabel(file);const cells=sheets.flatMap(s=>s.rows.flat()).map(String).filter(Boolean);const txt=o.t.replace(/\s+/g,' ');return {pages:o.n,sim:cells.filter(c=>txt.includes(c)).length/cells.length,words:cells.length}}
  if(mode==='pptx->pdf'){const r=await C.keBerkasPdf(file);const o=await pdfText(r.bytes);const O=await import('/js/core/office.js');const sl=await O.bacaPptx(bytes,name);const src=norm(sl.flat().join(' '));return {pages:o.n,sim:lcs(src,norm(o.t))/Math.max(1,src.length),words:src.length,setia:r.setia}}
 }catch(e){return {err:String(e.stack||e)}}},[name,fs.readFileSync(S+name).toString('base64'),mode]);
let r=await run('proposal.docx','docx->pdf');ok(!r.err&&r.pages===19&&r.sim>0.97,`Word→PDF proposal: ${r.pages} hal, kemiripan teks ${(r.sim*100).toFixed(1)}% (${r.words} kata) ${r.err||''}`);
r=await run('rich.docx','docx->pdf');ok(!r.err&&r.pages===1&&r.sim>0.97,`Word→PDF rich (tabel, daftar, gambar): ${r.pages} hal, ${(r.sim*100).toFixed(1)}%`);
r=await run('proposal.pdf','pdf->docx');ok(!r.err&&r.pages===r.origPages&&r.sim>0.97,`PDF→Word persis proposal: ${r.pages}/${r.origPages} hal, kemiripan teks ${(r.sim*100).toFixed(1)}% ${r.err||''}`);
r=await run('rich.pdf','pdf->docx');ok(!r.err&&r.pages===r.origPages&&r.sim>0.97,`PDF→Word persis rich: ${r.pages}/${r.origPages} hal, ${(r.sim*100).toFixed(1)}% ${r.err||''}`);
r=await run('data.xlsx','xlsx->pdf');ok(!r.err&&r.sim>=0.99,`Excel→PDF: semua sel tampil (${(r.sim*100).toFixed(0)}% dari ${r.words} sel) ${r.err||''}`);
r=await run('slides.pptx','pptx->pdf');ok(!r.err&&r.pages===2&&r.sim>0.97&&r.setia,`PowerPoint→PDF: ${r.pages} slide, teks ${(r.sim*100).toFixed(0)}% ${r.err||''}`);
ok(errs.length===0,'tanpa error konsol '+errs.slice(0,2).join('|'));
console.log(pass+' lulus, '+fail+' gagal');await b.close();process.exit(fail?1:0)})()

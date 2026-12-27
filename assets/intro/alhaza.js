(function(){'use strict';
// AL-HAZA sonic identity: sintesis hibrida (modal metal + udara + sub), nada dasar D.
// Gerak suara dihitung langsung dari state() animasi, sehingga selalu sinkron.
async function renderScore(){
  const R=44100,LEN=16,c=new OfflineAudioContext(2,R*LEN,R);
  const gain=(v,to)=>{const g=c.createGain();g.gain.value=v;to&&g.connect(to);return g};
  const filt=(type,f,q,to)=>{const b=c.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;to&&b.connect(to);return b};
  // master: buang infrasonik, kompresi ringan
  const comp=c.createDynamicsCompressor();comp.threshold.value=-16;comp.ratio.value=2.5;comp.attack.value=.012;comp.release.value=.3;comp.connect(c.destination);
  const mix=filt('highpass',28,.7,comp),dry=gain(1,mix);
  // ruang besar gelap (IR buatan sendiri)
  const ir=c.createBuffer(2,R*3.2,R);
  for(let k=0;k<2;k++){const d=ir.getChannelData(k);let lp=0;for(let i=R*.024|0;i<d.length;i++){const x=i/d.length;lp+=(Math.random()*2-1-lp)*(.5-.42*x);d[i]=lp*Math.pow(1-x,3.2)}}
  const hall=c.createConvolver();hall.buffer=ir;hall.connect(gain(.55,mix));
  const out=(node,pan=0,send=.25)=>{const p=c.createStereoPanner();p.pan.value=pan;node.connect(p);p.connect(dry);p.connect(gain(send,hall));return p};
  const env=(pts,pan,send)=>{const g=gain(0);g.gain.setValueAtTime(0,pts[0][0]);pts.forEach(([t,v])=>g.gain.linearRampToValueAtTime(v,t));out(g,pan,send);return g};
  const noise=c.createBuffer(2,R*4,R);
  for(let k=0;k<2;k++){const d=noise.getChannelData(k);let b0=0,b1=0;for(let i=0;i<d.length;i++){const w=Math.random()*2-1;b0=.99*b0+w*.099;b1=.96*b1+w*.296;d[i]=(b0+b1+w*.18)*.35}}
  const air=(type,f,q,to,a,b)=>{const s=c.createBufferSource(),fl=filt(type,f,q,to);s.buffer=noise;s.loop=true;s.connect(fl);s.start(a);s.stop(Math.min(b,LEN));return fl};
  const osc=(f,a,b,to,type='sine',det=0)=>{const o=c.createOscillator();o.type=type;o.frequency.value=f;o.detune.value=det;o.connect(to);o.start(a);o.stop(Math.min(b,LEN));return o};
  // hantaman logam: partial batang tak-harmonik berpasangan (berdenyut alami) + ketukan
  const metal=(t,f0,amp,dec,pan=0,bright=.55,send=.35)=>{
    const buf=c.createBuffer(1,R*dec,R),d=buf.getChannelData(0);
    [1,2.756,5.404,8.933,13.34].forEach((r,k)=>[1,1.0031].forEach(m=>{const f=f0*r*m;if(f>12000)return;const a=Math.pow(bright,k)*.5,tau=dec/(4+k*3),w=2*Math.PI*f/R,ph=Math.random()*6;
      for(let i=0;i<d.length;i++)d[i]+=a*Math.sin(w*i+ph)*Math.exp(-i/R/tau)}));
    for(let i=0;i<d.length;i++){d[i]*=Math.min(1,i/(R*.0015))*(1-i/d.length);if(i<R*.012)d[i]+=(Math.random()*2-1)*bright*Math.exp(-i/R/.002)}
    const s=c.createBufferSource(),g=gain(amp);s.buffer=buf;s.connect(g);out(g,pan,send);s.start(t)};
  // sub dengan saturasi halus agar tetap terasa di speaker kecil
  const sat=c.createWaveShaper(),cur=new Float32Array(1024);for(let i=0;i<1024;i++){const x=i/511.5-1;cur[i]=Math.tanh(2.2*x)/Math.tanh(2.2)}sat.curve=cur;
  const thump=(t,f1,f2,amp,dec)=>{const g=gain(0),s=c.createWaveShaper();s.curve=cur;const o=c.createOscillator();o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+.16);
    o.connect(s);s.connect(g);out(g,0,.08);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+.006);g.gain.setTargetAtTime(0,t+.05,dec/4);o.start(t);o.stop(t+dec)};

  const P=toP,hit=P(7.72),txt=P(8.15),D=36.71;
  // 1. atmosfer: drone D, gemuruh, udara; ditahan hening sesaat sebelum klimaks
  const bed=env([[0,0],[1.2,.13],[P(2),.09],[P(5.4),.1],[P(6.5),.15],[hit-.3,.22],[hit-.12,.01],[hit,.01],[hit+.5,.14],[txt+1,.08],[LEN-1.5,0]],0,.15);
  [[D,0],[D*2,-6],[D*2,7],[D*3,0]].forEach(([f,x],i)=>{const g=gain([.55,.3,.3,.14][i],bed);osc(f,0,LEN,g,i?'triangle':'sine',x)});
  air('lowpass',110,.7,gain(.4,bed),0,LEN);
  air('bandpass',520,.6,env([[0,0],[1.5,.025],[P(6),.04],[hit-.15,.07],[hit,.005],[txt,.02],[LEN-2,0]],0,.8),0,LEN);
  // 2. gerak: volume, warna, dan posisi stereo mengikuti kecepatan batang di layar
  const move=(t0,t1,ids,amp,f0,f1,q,body)=>{
    const a=P(t0),b=P(t1),N=160,v=new Float32Array(N),f=new Float32Array(N),pn=new Float32Array(N),lo=new Float32Array(N);
    const pts=p=>{const s=state(warp(p));return ids.map(i=>{const k=i*4;return[s.A[k]*s.S,s.A[k+1]*s.S,s.B[k]*s.S,s.A[k+2]]})};
    let max=1e-6;
    for(let n=0;n<N;n++){const p=a+(b-a)*n/(N-1),x=pts(p),y=pts(p+.02);let sp=0;
      x.forEach((e,i)=>sp+=Math.hypot(y[i][0]-e[0],y[i][1]-e[1])+Math.abs(y[i][2]-e[2])+Math.abs(y[i][3]-e[3])*e[2]);
      v[n]=sp;max=Math.max(max,sp);pn[n]=Math.max(-.8,Math.min(.8,ids.length>1?x[0][0]/2:(n/N)*1.2-.6))}
    for(let n=0;n<N;n++){const u=v[n]/max,edge=Math.min(1,n/8,(N-1-n)/8);v[n]=u*u*amp*edge;f[n]=f0+(f1-f0)*u;lo[n]=u*body*edge}
    const g=gain(0),p=out(g,0,.3);g.gain.setValueCurveAtTime(v,a,b-a);p.pan.setValueCurveAtTime(pn,a,b-a);
    air('bandpass',f0,q,g,a,b).frequency.setValueCurveAtTime(f,a,b-a);
    const l=gain(0);out(l,0,.1);l.gain.setValueCurveAtTime(lo,a,b-a);osc(D*2,a,b,l);osc(D*3,a,b,gain(.3,l),'triangle')};
  move(.2,1.74,[0,1,2,3],.5,260,1500,1.6,.07);     // orbit
  move(2,3.28,[0,1,2,3],.42,160,900,1.1,.2);       // ekspansi berat
  move(4.05,5.42,[4],.3,700,2100,3,.05);           // lengan H
  move(6.05,7.7,[6],.75,380,5200,2.2,.14);         // bilah diagonal
  // gesekan logam halus pada lengan dan diagonal
  [[4.05,5.42,587,.012],[6.05,7.7,880,.018]].forEach(([x,y,f,a])=>{const g=env([[P(x),0],[(P(x)+P(y))/2,a],[P(y),0]],0,.5);[1,1.007,2.76].forEach(r=>osc(f*r,P(x),P(y),g))});
  // 3. kuncian presisi
  [-.5,.5].forEach((p,i)=>metal(P(1.74)+i*.018,587,.13,1.1,p,.6));metal(P(1.74),146.8,.22,1.6);thump(P(1.74),90,D*1.5,.22,.5);
  [-.6,.6].forEach(p=>metal(P(3.27),220,.15,1.3,p,.5));thump(P(3.27),100,D*1.5,.34,.7);
  // 4. fusi H: dua sisi bertemu di tengah, lalu nada A
  [-.35,.35].forEach(p=>metal(P(5.43),440,.14,1.8,p,.45,.6));thump(P(5.43),80,D*2,.2,.6);
  // 5. ancang-ancang: tarikan udara terbalik menuju klimaks
  const sw=env([[hit-1,0],[hit-.5,.05],[hit-.14,.3],[hit-.1,0]],0,.2);
  air('highpass',900,.7,sw,hit-1,hit).frequency.exponentialRampToValueAtTime(5000,hit-.1);
  // 6. klimaks enam lapis: transien, sub, badan logam, debu udara, aksen nada, ekor ruang
  metal(hit,1800,.16,.35,0,.8,.2);
  thump(hit,150,D,.85,2.2);thump(hit,220,D*2,.3,.6);
  metal(hit,73.42,.5,3.4,0,.6,.45);[-.55,.55].forEach(p=>metal(hit+.012,p<0?146.8:220,.2,2.8,p,.5,.6));
  air('lowpass',1400,.5,env([[hit,0],[hit+.008,.9],[hit+.09,.18],[hit+.9,0]],0,.5),hit,hit+1);
  // 7. tanda suara AL-HAZA: D - A - E, lalu akor hangat
  [[293.66,0,-.3],[440,.24,.3],[659.25,.52,0]].forEach(([f,d,p],i)=>{const t=txt+d,g=env([[t,0],[t+.012,.1],[t+.35,.045],[t+(i<2?1.8:3.4),0]],p,.75);
    osc(f,t,t+3.5,g);osc(f*2.001,t,t+3.5,gain(.22,g));osc(f*2.76,t,t+1,gain(.07,g));osc(f,t,t+3.5,gain(.5,g),'sine',7)});
  [[146.83,-.4],[220,.4],[329.63,-.2],[440,.2]].forEach(([f,p])=>{const g=env([[txt+.3,0],[txt+1.4,.028],[txt+2.6,.022],[LEN-.8,0]],p,.6);osc(f,txt,LEN,g,'triangle',-5);osc(f,txt,LEN,g,'sine',6)});
  air('bandpass',7200,4,env([[txt+.5,0],[txt+1.3,.012],[txt+3,0]],0,.9),txt,txt+3.2);

  const buf=await c.startRendering();
  // limiter lembut, puncak di bawah -1 dBFS dan ekor benar-benar hening
  let m=0;for(let k=0;k<2;k++)for(const x of buf.getChannelData(k))m=Math.max(m,Math.abs(x));
  for(let k=0;k<2;k++){const d=buf.getChannelData(k);for(let i=0;i<d.length;i++){const x=d[i]*2.15/m,v=Math.abs(x);d[i]=(v>.6?Math.sign(x)*(.6+.29*Math.tanh((v-.6)/.29)):x)*Math.min(1,(d.length-i)/(R*.8))}}
  return buf;
}

const $=s=>document.querySelector(s),cv=$('#azgl'),word=$('#azword'),gl=cv.getContext('webgl',{antialias:false,alpha:false,powerPreference:'high-performance'});
const VS='attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}';
const FS=`precision highp float;
uniform vec2 R;uniform float U,T,S,CY;uniform vec4 A[11],B[11],C[11];uniform int M;uniform sampler2D G0,G1,TX;uniform float WO,OY;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
vec3 loc(vec3 p,vec4 a,vec4 c){vec3 q=p-vec3(a.xy,a.w);q.xy=mat2(c.x,-c.y,c.y,c.x)*q.xy;q.yz=mat2(c.z,-c.w,c.w,c.z)*q.yz;return q;}
float bar(vec3 q,vec2 b){float r=min(.07,min(b.x,b.y));vec2 d=abs(q.xy)-b+r;
 vec2 w=vec2(length(max(d,0.))+min(max(d.x,d.y),0.)-r,abs(q.z)-.17);
 return max(max(w.x,w.y),(w.x+w.y+.055)*.7071);}
float on[11];
float map(vec3 p,out int id){float m=9.;id=0;for(int i=0;i<11;i++){if(B[i].x<.01)continue;if(on[i]<.5)continue;float d=bar(loc(p,A[i],C[i]),B[i].xy);if(d<m){m=d;id=i;}}return m;}
vec2 f0(vec2 p,float cy){return (p-vec2(0,cy))*vec2(.8,1.1);}
vec4 mirror(vec2 s){
 vec2 q=(s-vec2(0,CY))/S;vec3 col=vec3(0);float al=0.;
 for(int i=0;i<11;i++){if(B[i].x<.01)continue;vec2 d=q-A[i].xy;d=mat2(C[i].x,-C[i].y,C[i].y,C[i].x)*d;vec2 e=abs(d)-B[i].xy;float m=max(e.x,e.y);
  if(m<.04){float a=1.-smoothstep(-.02,.04,m);vec3 k=m>-.08?vec3(1.,.7,.3):vec3(.25,.24,.22)*(.7+.6*nz(vec2(d.x*2.,d.y*30.)));col=mix(col,k,a);al=max(al,a);}}
 vec2 uv=vec2((s.x+2.79)*100.+20.,(-1.8-s.y)*100.+10.)/vec2(580.,110.);
 if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){float a=texture2D(TX,uv).a*WO;col=mix(col,vec3(.95,.75,.43),a);al=max(al,a);}
 float I=max(T-10.,0.),x=q.x+q.y*.6-(mod(I+4.5,7.)*4.-9.),sw=exp(-x*x*3.)*smoothstep(9.6,11.4,T)+exp(-pow((q.x+q.y*.6-(T-8.6)*5.)*2.2,2.))*step(8.,T);
 col+=vec3(1.,.82,.5)*sw*al*.8;
 return vec4(col,al);}
vec3 comet(out vec2 dir){float ct=(T+2.8)/4.3,n=floor(ct),f=fract(ct)*4.3/1.15,sd=h(vec2(n,3.))<.5?-1.:1.;dir=normalize(vec2(-sd,-.42));
 return vec3(vec2(sd*mix(2.6,6.,h(vec2(n,1.))),mix(1.6,3.3,h(vec2(n,2.))))+dir*f*3.6,f<1.?sin(3.14159*f):0.);}
vec3 sky(vec2 p,float k){
 vec3 c=vec3(0);vec2 sc=vec2(U,U*k),g=p*2.3,id=floor(g);float s=h(id+41.);
 if(s>.8){vec2 d=(fract(g)-.2-.6*vec2(h(id+5.),h(id+9.)))/2.3*sc;
  float tw=.12+.88*pow(.5+.5*sin(T*(.9+2.2*h(id+2.))+s*90.),4.),big=step(.965,s);
  float v=exp(-dot(d,d)/(1.3+1.8*big))+big*.45*(exp(-abs(d.y)*1.4-abs(d.x)*.22)+exp(-abs(d.x)*1.4-abs(d.y)*.22));
  c+=mix(vec3(1.,.82,.55),vec3(.85,.9,1.),h(id+13.))*v*tw*1.15*smoothstep(0.,1.2,T);}
 vec2 dir;vec3 m=comet(dir);
 if(m.z>0.){vec2 d=(p-m.xy)*sc,u=normalize(dir*sc);float a=dot(d,-u)/U,b=dot(d,vec2(-u.y,u.x));
  c+=vec3(1.,.9,.7)*1.6*m.z*(step(0.,a)*exp(-a*1.5)*exp(-b*b*.3)+exp(-dot(d,d)*.12)+.25*exp(-length(d)*16./U));}
 return c;}
vec3 back(vec2 p){
 float sm=nz(p*.55+vec2(T*.04,0))*.5+nz(p*1.3-vec2(T*.02,T*.03))*.32+nz(p*3.7)*.18;
 vec3 c=vec3(.006,.007,.008)+vec3(.026,.03,.033)*sm*sm*sm*2.;
 float fl=smoothstep(4.6,7.8,T),y=p.y+3.06;
 c+=vec3(.05,.037,.022)*smoothstep(7.72,9.,T)*exp(-dot(p*vec2(.34,.5),p*vec2(.34,.5)))*(.75+.5*sm);
 vec3 gold=vec3(1.,.67,.32);
 c+=gold*fl*exp(-abs(y)*38.)*exp(-p.x*p.x*.03)*1.3;
 c+=gold*fl*exp(-abs(y)*7.)*.07;
  if(y<0.){
  float dd=-y,far=1./(dd+.22),in_=smoothstep(.3,2.2,T);
  float n1=nz(vec2(p.x*1.7+T*.22,far*6.-T*.8)),n2=nz(vec2(p.x*4.3-T*.35,far*13.-T*1.25));
  float wave=(n1-.5)+.5*(n2-.5)+.22*sin(far*11.+p.x*1.4+T*1.9);
  float rr=length(vec2(p.x,dd*5.)),ring=0.;
  for(int k=0;k<2;k++){float age=T-(k==0?5.45:7.72);if(age>0.&&age<3.)ring+=sin((rr-age*3.2)*7.)*exp(-pow((rr-age*3.2)*1.6,2.))*exp(-age*1.1)*(k==0?.5:1.);}
  wave+=ring*.9;
  float kr=clamp((R.y/(2.*U)-3.06+OY)/5.2,.1,.46);
  vec2 src=vec2(p.x+wave*(.025+.2*dd),-3.06+dd/kr+wave*(.025+.3*dd));
  c=mix(c,vec3(.006,.009,.012),smoothstep(0.,.25,dd));
  vec4 rf=mirror(src);c=mix(c,rf.rgb,rf.a*in_*.62*exp(-dd*.75));
  float s=0.;for(int k=0;k<5;k++){float dx=p.x-(float(k)-2.)*1.25+wave*(.12+.25*dd);s+=.6*exp(-dx*dx*40.)+.3*exp(-dx*dx*6.);}
  float crest=pow(clamp(.5+wave*.9,0.,1.),4.);
  c+=gold*fl*s*exp(-dd*1.5)*(.05+.95*crest)*(.55+.45*smoothstep(7.7,8.8,T));
  c+=vec3(.55,.5,.4)*in_*pow(clamp(.45+wave,0.,1.),7.)*exp(-p.x*p.x*.06)*exp(-dd*.6)*.5;
  c+=gold*fl*crest*exp(-p.x*p.x*.12)*exp(-dd*1.1)*.22;
  c*=1.-.3*smoothstep(.1,.0,wave+.45)*in_;
  c+=vec3(1.,.74,.38)*max(ring,0.)*.16*exp(-dd*.8);
  if(src.y>.1)c+=sky(src,kr)*.75*exp(-dd*.35);
  float gl1=.15+.85*crest;
  vec2 dir;vec3 m=comet(dir);float dx=p.x-m.x+wave*.3;
  c+=vec3(1.,.88,.65)*m.z*exp(-dx*dx*9.)*gl1*1.3*exp(-dd*.3);
  float I=max(T-10.,0.),W=smoothstep(9.6,11.4,T),tw=pow(sin(3.14159*fract(I/5.)),2.)*W;
  float gx=(.05+.757*(fract(I/5.)*5.9-2.95)-.163)*S+wave*.25-p.x;
  c+=vec3(1.,.83,.55)*tw*exp(-gx*gx*25.)*gl1*.7*exp(-dd*.8);
  float fx=p.x+wave*.3,fu=exp(-pow((T-5.45)*4.,2.))*exp(-fx*fx*3.),hit=(exp(-pow((T-1.78)*7.,2.))+exp(-pow((T-7.72)*5.,2.)))*exp(-fx*fx*.25);
  c+=vec3(1.,.8,.48)*(fu+.45*hit)*gl1*exp(-dd*.7);}
 if(y>.1)c+=sky(p,1.);
 return c;}
void main(){
 vec2 p=(gl_FragCoord.xy-.5*R)/U-vec2(0,OY);vec3 col=back(p);
 vec3 ro=vec3(0,0,16),rd=normalize(vec3(p,0)-ro);
 vec3 o=vec3(0,CY,0),lo=(ro-o)/S,q=vec3(0),n=vec3(0,0,1);float cov=0.,halo=0.,tn=0.;int id=0;
 float any=0.;if(M!=3){vec2 s0=(p-vec2(0,CY))/S;for(int i=0;i<11;i++){vec2 d=s0-A[i].xy;d=abs(mat2(C[i].x,-C[i].y,C[i].y,C[i].x)*d)-B[i].xy;
   on[i]=B[i].x>.01&&max(d.x,d.y)<.45?1.:0.;any+=on[i];}}
 if(M==3){vec2 uv=gl_FragCoord.xy/R;vec4 g=texture2D(G0,uv),k=texture2D(G1,uv);
  n=normalize(g.xyz*2.-1.);cov=g.w;tn=(k.x*255.*256.+k.y*255.)/65535.*32./S;halo=k.w;id=int(floor(k.z*16.+.5));q=lo+rd*tn;}
 else{float t=(16.-2.2)/-rd.z/S,d=1.,near=9.;int hit=0;
  if(any>0.)for(int i=0;i<60;i++){d=map(lo+rd*t,hit);if(d<near){near=d;tn=t;id=hit;}if(d<.0006||t*S>20.)break;t+=d*.92;}
  cov=1.-smoothstep(0.,1.6/(U*S),near);halo=exp(-max(near,0.)*S*17.)*step(.001,near);q=lo+rd*tn;
  if(cov>0.){int w;vec2 e=vec2(.0025,-.0025);n=normalize(e.xyy*map(q+e.xyy,w)+e.yyx*map(q+e.yyx,w)+e.yxy*map(q+e.yxy,w)+e.xxx*map(q+e.xxx,w));}
  if(M==1){gl_FragColor=vec4(n*.5+.5,cov);return;}
  if(M==2){float v=floor(clamp(tn*S/32.,0.,1.)*65535.);gl_FragColor=vec4(floor(v/256.)/255.,mod(v,256.)/255.,float(id)/16.,halo);return;}
 }
 float fade=smoothstep(0.,.6,T);
 if(cov>0.){
  vec3 l=vec3(0);vec2 b=vec2(1);for(int i=0;i<11;i++)if(i==id){l=loc(q,A[i],C[i]);b=B[i].xy;}
  float f=min(150.,U*S*.55),grain=nz(vec2(l.x*1.1,l.y*f))*.45+nz(vec2(l.x*4.,l.y*f*.45))*.3+nz(vec2(l.x*.5,l.y*17.))*.15+nz(l.xy*min(60.,U*S*.4))*.1;
  vec2 cr=vec2(l.x/b.x*.05,l.y/b.y*.16)*step(.8,n.z);
  vec4 ci=vec4(1,0,1,0);for(int i=0;i<11;i++)if(i==id)ci=C[i];
  vec3 r=reflect(rd,normalize(n+vec3(mat2(ci.x,ci.y,-ci.y,ci.x)*cr,0)+vec3(0,(grain-.5)*.035,0)));
  vec4 cf=vec4(1,0,1,0);for(int i=0;i<11;i++)if(i==id)cf=C[i];
  float face=smoothstep(.8,.98,loc(n,vec4(0),cf).z),hz=step(abs(sin(A[6].z)),2.)*(id==2||id==3?.4:1.);
  float u=l.x/b.x,spot=exp(-pow((u+.08-.22*sin(T*.45))*1.9,2.)),v=l.y/b.y;
  vec3 steel=vec3(.14,.14,.138)*(.86+grain*.28)*(.82+.3*smoothstep(-1.,1.,v));
  steel+=vec3(.6,.58,.54)*spot*hz*(.75+.5*grain*grain)*(.75+.25*v)*smoothstep(.3,3.2,T);
  steel+=vec3(.13,.13,.125)*pow(max(1.-abs(q.x*.3+q.y*.5-.45),0.),3.);
  float top=smoothstep(.25,.95,dot(r,normalize(vec3(0,.8,.6)))),lf=pow(max(dot(r,normalize(vec3(-.8,.1,.6))),0.),14.),
   rt=pow(max(dot(r,normalize(vec3(.8,-.05,.6))),0.),14.),low=smoothstep(.3,.9,-r.y);
  float a=T*.55,orb=smoothstep(9.6,11.4,T)*pow(max(dot(r,normalize(vec3(cos(a),sin(a),.55))),0.),9.);
  vec3 edge=vec3(1.,.74,.37)*(.09+.92*top*top+.75*lf+.65*rt+.22*low+.45*orb)*(.86+.22*spot+.1*grain)+vec3(.3,.27,.2)*pow(top,7.);
  steel+=vec3(.2,.21,.22)*smoothstep(.55,1.,r.y*3.+.55)*(.7+.6*grain)*.45;
  steel*=1.-.22*exp(-max(min(b.x-abs(l.x),b.y-abs(l.y))-.05,0.)*14.);
  vec2 k=b-abs(l.xy);float ed=min(k.x,k.y),aa=1.2/(U*S);
  vec2 sd=k.x<k.y?vec2(sign(l.x),0):vec2(0,sign(l.y));vec2 wd=mat2(ci.x,ci.y,-ci.y,ci.x)*sd;
  vec3 gold=vec3(1.,.76,.43)*(.42+.34*wd.y+.12*abs(wd.x)+.42*spot+.08*grain)*(.8+.45*smoothstep(.01,.06,ed));
  gold+=vec3(.55,.48,.3)*exp(-pow((ed-.066)*75.,2.))*(.35+.65*spot);
  steel*=smoothstep(.078,.115,ed)*.45+.55;
  steel=mix(gold,steel,smoothstep(.078-aa,.078+aa,ed));
  float key=mix(.55,1.,smoothstep(1.55,2.1,T))*(1.-.3*smoothstep(6.,7.6,T)*step(T,7.72))*(1.+.22*step(7.72,T)*exp(-(T-7.72)*2.2));
  float b1=exp(-pow((q.x*.55+q.y*.83-.9-.12*sin(T*.23))*1.5,2.)),b2=exp(-pow((q.x*.55+q.y*.83+1.3)*2.4,2.));
  steel+=vec3(.14,.145,.155)*b1*(.8+.4*grain)+vec3(.09,.065,.035)*b2;
  gold*=.72+.4*smoothstep(-1.,1.,sin(q.x*1.7+q.y*2.6+T*.3));
  float side=(1.-face)*(1.-smoothstep(.09,.118,abs(l.z)));
  edge=mix(edge,vec3(.05,.047,.042)*(.8+.4*grain)+vec3(.42,.33,.2)*pow(max(dot(r,normalize(vec3(-.4,.5,.75))),0.),10.),side);
  vec3 m=mix(edge,steel,face)*key;
  float sw=exp(-pow((q.x+q.y*.6-(T-8.6)*5.)*2.2,2.))*step(8.,T);
  float lock=exp(-pow((T-1.78)*7.,2.))+exp(-pow((T-5.45)*5.,2.))*exp(-q.x*q.x)+exp(-pow((T-7.72)*5.,2.));
  m+=vec3(1.,.82,.52)*(sw*.35+lock*.3)*(1.+(1.-face));
  if(id!=6&&B[6].x>.01)m*=1.-.55*exp(-max(bar(loc(q-vec3(-.09,.12,0),A[6],C[6]),B[6].xy),0.)*11.)*face;
  if(id!=6&&B[6].x>.01)m*=1.-.28*exp(-max(bar(loc(q-vec3(-.17,.22,0),A[6],C[6]),B[6].xy),0.)*4.)*face;
  col=mix(col,m,cov*fade);
 }
 col+=vec3(1.,.7,.36)*halo*.028*fade;
 float I=max(T-10.,0.),W=smoothstep(9.6,11.4,T);
 if(cov>0.){
  float x=q.x+q.y*.6-(mod(I+4.5,7.)*4.-9.),sweep=exp(-x*x*3.)+.35*exp(-pow((x+.9)*7.,2.));
  col+=vec3(1.,.83,.55)*W*sweep*(.05+col*1.1)*cov;}
 vec2 dv=vec2(.757,.653),gp=vec2(.05,0)+dv*(fract(I/5.)*5.9-2.95)+vec2(-dv.y,dv.x)*.25;
 vec2 g2=p-(gp*S+vec2(0,CY));float tw=pow(sin(3.14159*fract(I/5.)),2.)*W;
 col+=vec3(1.,.86,.6)*tw*(exp(-length(g2)*22.)+.6*exp(-abs(g2.y)*90.-abs(g2.x)*5.)+.4*exp(-abs(g2.x)*90.-abs(g2.y)*8.));
 col+=vec3(.55,.36,.16)*W*exp(-dot(f0(p,CY),f0(p,CY))*.22)*(.035+.018*sin(I*.8))*(1.-cov);
 float hero=smoothstep(8.6,9.8,T)*(.9+.1*sin(T*1.1));vec2 t1=p-vec2(0,CY+1.63*S),t2=p-vec2(0,-3.06);
 col+=vec3(1.,.84,.55)*hero*(.9*exp(-length(t2*vec2(1.3,18.))));
 vec2 f=p-vec2(0,CY);float g=exp(-pow((T-5.45)*4.,2.));
 col+=vec3(1.,.8,.48)*g*(exp(-length(f*vec2(1.4,14.))*2.)+exp(-length(f)*7.));
 col*=1.-.22*smoothstep(3.,9.,length(p));
 col=mix(col,1.-.2*exp(-(col-.8)*5.),step(.8,col));
 gl_FragColor=vec4(col+(h(gl_FragCoord.xy)-.5)/255.,1);}`;

const cl=x=>Math.min(1,Math.max(0,x)),seg=(t,a,b)=>cl((t-a)/(b-a)),io=x=>x*x*x*(x*(x*6-15)+10),mix=(a,b,u)=>a+(b-a)*u,PI=Math.PI;
const track=(t,k)=>{let i=1;while(i<k.length-1&&t>k[i][0])i++;const[a,x]=k[i-1],[b,y]=k[i];return mix(x,y,io(seg(t,a,b)))};
// [x, y, sudut, setengah-panjang, setengah-tebal] diukur dari video referensi
const CROSS=[[0,1.47,PI/2,.76,.23],[0,-1.47,PI/2,.76,.23],[-1.47,0,0,.76,.23],[1.47,0,0,.76,.23]];
const FINAL=[[0,1.32,0,2.065,.31],[0,-1.34,0,2.065,.31],[-1.8,0,PI/2,.85,.25],[1.8,0,PI/2,.85,.25]];
const DIAG=40.8*PI/180;
// [detik tayang, detik animasi]: jeda setelah lock & fusi, ancang-ancang diagonal, hero diperpanjang
const K=[[0,0],[.8,.2],[2.8,1.72],[3.5,2],[5.1,3.3],[5.8,4.05],[7.2,5.45],[7.9,6.05],[8.8,6.5],[9.6,7.72],[10.3,8.1],[11.3,8.95],[12.6,10]],P10=12.6;
const d=i=>(K[i+1][1]-K[i][1])/(K[i+1][0]-K[i][0]),slope=i=>i==0?.3:i==K.length-1?1:2*d(i-1)*d(i)/(d(i-1)+d(i));
function warp(p){if(p>=P10)return 10+p-P10;let i=0;while(p>K[i+1][0])i++;const[a,x]=K[i],[b,y]=K[i+1],h=b-a,u=(p-a)/h,v=u*u,w=v*u;
  return(2*w-3*v+1)*x+(w-2*v+u)*h*slope(i)+(3*v-2*w)*y+(w-v)*h*slope(i+1)}
function toP(t){if(t>=10)return P10+t-10;let a=0,b=P10;for(let i=0;i<30;i++){const m=(a+b)/2;warp(m)<t?a=m:b=m}return a}
function state(t){
  const A=[],B=[],u=io(seg(t,2,3.3));
  const spin=t<2?-PI/2*io(seg(t,.2,1.72))-.025*Math.sin(seg(t,1.72,1.95)*PI*2):0;
  const roll=spin+.14*Math.sin(PI*seg(t,.2,.55))-Math.sin(PI*u)*.55,c=Math.cos(roll),s=Math.sin(roll);
  CROSS.forEach((a,i)=>{const v=a.map((x,k)=>mix(x,FINAL[i][k],u));
    A.push(c*v[0]-s*v[1],s*v[0]+c*v[1],mix(a[2],FINAL[i][2],io(seg(t,2,2.75)))+roll,Math.sin(PI*u)*(i%2?.55:-.55));
    B.push(v[3],v[4],Math.sin(PI*u)*(i<2?1.1:-.9),0)});
  const arm=1.55*io(seg(t,4.05,5.42));
  for(const d of[-1,1]){A.push(d*(1.57-arm/2),.035,0,0);B.push(arm>.02?arm/2+.02:0,.30,0,0)}
  const g=io(seg(t,6.05,7.72));
  A.push(.05*g,0,DIAG,.33*seg(t,6,6.3));B.push(t>6?mix(.25,2.965,g):0,.25,(1-g)*.6,0);
  const gh=seg(t,.15,.5)*(1-io(seg(t,1.45,1.85)));
  [[0,1.92,PI/2],[0,-1.92,PI/2],[-1.85,0,0],[1.85,0,0]].forEach(a=>{A.push(a[0],a[1],a[2],-.3-(1-gh)*3);B.push(gh>.01?.46*Math.min(1,gh*2):0,.11,0,0)});
  const soft=(x,k)=>[-2,-1,0,1,2].reduce((v,i)=>v+track(x+i*.18,k)/5,0);
  const kick=(at,a)=>t>at&&t<at+.6?a*Math.exp(-(t-at)*9)*Math.sin((t-at)*26):0;
  return{A,B,S:(1+kick(3.25,.012)+kick(5.42,.016)+kick(7.72,.028))*soft(t,[[0,1.48],[3.5,1.48],[5,1.33],[7,1.17],[8.6,1]]),CY:soft(t,[[0,0],[3.5,.06],[5,.06],[7,.18],[8.6,.44]])};
}
const OY=.45;
let ended=false,onEnd=null,onFail=null,P=0,U=100,prog,loc={},score,buffer,ac,src,sound=false,running=false,t=0,last=null,done=false;
function textTexture(){
  const c=document.createElement('canvas');c.width=1160;c.height=220;const x=c.getContext('2d');x.scale(2,2);x.translate(20,10);x.fillStyle='#fff';
  const line=(s,px,y,w,size)=>{x.font=`600 ${size}px AZ, Montserrat, sans-serif`;const n=[...s].map(ch=>x.measureText(ch).width),gap=(w-n.reduce((a,b)=>a+b,0))/(s.length-1);[...s].forEach((ch,i)=>{x.fillText(ch,px,y);px+=n[i]+gap})};
  line('AL-HAZA',-8,52,556,70);line('PRODUCTION',107,89,332,23);x.fillRect(6,80,82,2);x.fillRect(452,80,82,2);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);
  for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
}
function init(){
  prog=gl.createProgram();
  for(const[k,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){const o=gl.createShader(k);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));gl.attachShader(prog,o)}
  gl.linkProgram(prog);gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  for(const n of['R','U','T','S','CY','A','B','C','M','G0','G1','TX','WO','OY'])loc[n]=gl.getUniformLocation(prog,n);
  gl.uniform1i(loc.G0,0);gl.uniform1i(loc.G1,1);gl.uniform1i(loc.TX,2);
  textTexture();return (document.fonts?document.fonts.load('600 70px AZ'):Promise.resolve()).catch(()=>{}).then(()=>{textTexture();full()});
}
const UA=new Float32Array(44),UB=new Float32Array(44),UC=new Float32Array(44),sh=$('#azsh');
let sizeKey='',boost=false,noBoost=false,lastSh=-1,cache=0,fbo=[],tex=[],dpr=1,quality=1,slow=0;
function resize(){
  const w=cv.clientWidth||innerWidth,h=cv.clientHeight||innerHeight,phone=matchMedia('(pointer:coarse)').matches;
  // HP/tablet: resolusi asli (maks 2x, 1,6 MP). Desktop: minimal setara 1080p, 1440p saat logo diam
  const dev=devicePixelRatio||1,area=w*h;
  dpr=phone?Math.min(dev,2,Math.sqrt(1.6e6/area))*quality
    :Math.min(Math.max(dev,Math.sqrt(2073600/area)),Math.sqrt((boost?3686400:2305000)/area))*quality;
  cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);cache=0;U=Math.min(h/7.6,w/7);
  const key=[w,h,dpr.toFixed(3)].join();if(key===sizeKey)return;sizeKey=key;
  Object.assign(word.style,{width:5.4*U+'px',left:w/2-2.79*U+'px',top:h/2+(1.8-OY)*U+'px'});
  full();
}
function draw(){
  const op=io(seg(t,8.15,8.8)).toFixed(3);if(word.style.opacity!==op)word.style.opacity=op;
  if(!gl)return;
  gl.viewport(0,0,cv.width,cv.height);gl.uniform2f(loc.R,cv.width,cv.height);gl.uniform1f(loc.WO,+op);gl.uniform1f(loc.OY,OY*io(seg(t,1.85,3.3)));gl.uniform1f(loc.U,U*dpr);
  const pass=(tt,M)=>{const s=state(Math.min(tt,10));gl.uniform1i(loc.M,M);gl.uniform1f(loc.T,tt);gl.uniform1f(loc.S,s.S);gl.uniform1f(loc.CY,s.CY);
    UA.set(s.A);UB.set(s.B);for(let i=0;i<44;i+=4){UC[i]=Math.cos(UA[i+2]);UC[i+1]=Math.sin(UA[i+2]);UC[i+2]=Math.cos(UB[i+2]);UC[i+3]=Math.sin(UB[i+2])}
    gl.uniform4fv(loc.A,UA);gl.uniform4fv(loc.B,UB);gl.uniform4fv(loc.C,UC);gl.drawArrays(gl.TRIANGLES,0,3)};
  const bind=on=>[0,1].forEach(i=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,on?tex[i]:null)});
  if(t>=9.05){
    if(cache<2){gl.disable(gl.BLEND);bind(false);
      [cache].forEach(i=>{
        tex[i]=tex[i]||gl.createTexture();fbo[i]=fbo[i]||gl.createFramebuffer();
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex[i]);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,cv.width,cv.height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
        gl.bindFramebuffer(gl.FRAMEBUFFER,fbo[i]);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex[i],0);
        gl.bindTexture(gl.TEXTURE_2D,null);pass(10,i+1)});
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);cache++;return}
    bind(true);pass(t,3);
  }else{
    bind(false);const n=quality===1&&((t>.3&&t<1.7)||(t>2.05&&t<3.15))?2:1;
    gl.enable(gl.BLEND);gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA);
    for(let k=0;k<n;k++){gl.blendColor(0,0,0,1/(k+1));pass(t-(n-1-k)*.012,0)}
    gl.disable(gl.BLEND);
  }
  const x=Math.round((t<10?seg(t,8.6,9.7):seg((t-10)%7,2.2,3.6))*760);if(x!==lastSh)sh.setAttribute('gradientTransform',`translate(${lastSh=x} 0)`);
}
function full(){draw();if(gl&&t>=9.05){while(cache<2)draw();draw()}}
function frame(now){
  if(!running)return;
  if(sound&&src)P=Math.max(0,ac.currentTime-src.t0-(ac.outputLatency||0));else if(last!==null)P+=Math.min((now-last)/1000,.05);
  t=warp(P);
  if(last!==null&&t<9){slow=now-last>24?slow+1:Math.max(0,slow-1);if(slow>8&&quality>.65){quality*=.82;slow=0;resize()}}
  last=now;
  const want=t>=9.05&&!noBoost&&innerWidth>=900&&!matchMedia('(pointer:coarse)').matches;
  if(want!==boost){boost=want;quality=1;slow=0;resize()}
  if(boost&&last!==null){slow=now-last>24?slow+1:Math.max(0,slow-1);if(slow>30){noBoost=true;slow=0}}
  else if(t>=10&&last!==null){slow=now-last>26?slow+1:Math.max(0,slow-1);if(slow>30&&quality>.6){quality*=.85;slow=0;resize()}}
  if(t>=10&&!done)done=true;
  if(P>=P10+1.7&&!ended){ended=true;onEnd&&onEnd()}
  draw();requestAnimationFrame(frame);
}
const stop=()=>{if(src){const g=src.out.gain;g.setTargetAtTime(0,ac.currentTime,.015);src.stop(ac.currentTime+.08);src=null}};
function play(){P=0;t=0;last=null;done=false;ended=false;if(sound)startAudio();if(!running){running=true;requestAnimationFrame(frame)}}
function startAudio(){stop();src=ac.createBufferSource();src.buffer=buffer;src.out=ac.createGain();src.connect(src.out);src.out.connect(ac.destination);src.t0=ac.currentTime;src.start()}
document.addEventListener('visibilitychange',()=>{last=null;if(ac)document.hidden?ac.suspend():ac.resume()});

let prepared=null;
const API={
  // dipanggil saat loading: kompilasi shader, muat font, render skor suara (semua tanpa gestur)
  prepare(cb){
    if(prepared)return prepared;
    const rep=f=>{try{cb&&cb(f)}catch(e){}};
    prepared=(async()=>{
      if(!gl)return false;
      rep(.05);const ip=init();rep(.3);await ip;resize();rep(.45);
      try{buffer=await renderScore()}catch(e){buffer=null}
      rep(1);return true;
    })().catch(e=>{console.warn('[MyFile] intro tidak dapat disiapkan',e);return false});
    return prepared;
  },
  // WAJIB dipanggil langsung dari gestur ketukan (aturan browser untuk suara)
  prime(){try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume&&ac.resume()}catch(e){ac=null}},
  start(end,fail){
    onEnd=end;onFail=fail;sizeKey='';resize();
    sound=!!(ac&&buffer);
    running=false;play();
    if(sound&&ac.state!=='running')ac.resume().catch(()=>{});
  },
  destroy(){
    running=false;stop();
    try{ac&&ac.close()}catch(e){}ac=null;
    try{const x=gl&&gl.getExtension('WEBGL_lose_context');x&&x.loseContext()}catch(e){}
  },
  get t(){return t},get sound(){return sound}
};
window.AlhazaIntro=API;
})();

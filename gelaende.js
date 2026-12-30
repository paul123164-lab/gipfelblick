'use strict';
// Feines Gelände rund um den Standort: Höhenkacheln von mapterhorn.com laden, selbst dekodieren und daraus
// Kammlinie, Grate im Vordergrund und Gipfelsicht rechnen. Läuft als Worker, zum Testen in Node.
(root=>{
const D=Math.PI/180,TAU=2*Math.PI,RE=6371000,S=512;

// ---------- 1. WebP verlustfrei (VP8L) ----------
// Eigener Dekoder: Über ein Canvas gelesene Pixel verrauschen manche Browser zum Schutz vor Tracking. Ein Zähler
// daneben im Rotkanal wären 256 Höhenmeter.
const ORDER=[17,18,0,1,2,3,4,5,16,6,7,8,9,10,11,12,13,14,15];
const PLANE=Uint8Array.from('1807171928062729161a262a38053739151b363a252b48044749141c353b464a242c58454b343c035759131d565a232d444c555b333d68026769121e666a222e545c434d656b323e78017779535d111f646c424e767a212f757b313f636d525e00747c414f1020626e30737d515f40727e616f50717f6070'.match(/../g),v=>parseInt(v,16)); // nahe Rückgriffe: Zeile<<4 | 8-Spalte
function table(len,n){ // Huffman-Tabelle: 8 Bit direkt, Rest in Untertabellen; Eintrag = Symbol<<4 | Länge
  const cnt=new Uint16Array(16),code=new Uint16Array(16);let used=0,last=0,mx=0;
  for(let i=0;i<n;i++){const l=len[i];if(l){cnt[l]++;used++;last=i;if(l>mx)mx=l}}
  if(used<2)return{t:new Int32Array(256).fill(used?last<<4:0),one:true};
  const rev=new Uint16Array(n),sub=mx>8?new Uint8Array(256):null;
  for(let l=1,c=0;l<16;l++){code[l]=c;c=(c+cnt[l])<<1}
  for(let i=0;i<n;i++){const l=len[i];if(!l)continue;let c=code[l]++,r=0;for(let k=0;k<l;k++){r=r<<1|c&1;c>>=1}rev[i]=r;if(l>8&&sub[r&255]<l-8)sub[r&255]=l-8}
  let size=256;const at=sub&&new Int32Array(256);if(sub)for(let i=0;i<256;i++)if(sub[i]){at[i]=size;size+=1<<sub[i]}
  const t=new Int32Array(size);
  if(sub)for(let i=0;i<256;i++)if(sub[i])t[i]=-(at[i]*16+sub[i]);                       // negativ: Verweis
  for(let i=0;i<n;i++){const l=len[i];if(!l)continue;const r=rev[i],v=i<<4|l;
    if(l<=8)for(let k=r;k<256;k+=1<<l)t[k]=v;
    else{const b=r&255,o=at[b],m=1<<sub[b];for(let k=r>>8;k<m;k+=1<<(l-8))t[o+k]=v}}
  return{t,one:false}}
const av=(a,b)=>((a^b)&0xfefefefe)>>>1,avg=(a,b)=>av(a,b)+(a&b)|0;
const add=(a,b)=>((a&0xff00ff00)+(b&0xff00ff00)&0xff00ff00|(a&0xff00ff)+(b&0xff00ff)&0xff00ff);
const clip=v=>v<0?0:v>255?255:v,ab=v=>v<0?-v:v;
const sel=(L,T,Q)=>{let p=0,q=0;for(let s=0;s<32;s+=8){const l=L>>>s&255,t=T>>>s&255,c=Q>>>s&255;p+=ab(t-c);q+=ab(l-c)}return p<q?L:T};
const full=(L,T,Q)=>{let r=0;for(let s=0;s<32;s+=8)r|=clip((L>>>s&255)+(T>>>s&255)-(Q>>>s&255))<<s;return r};
const half=(a,Q)=>{let r=0;for(let s=0;s<32;s+=8){const v=a>>>s&255;r|=clip(v+((v-(Q>>>s&255))/2|0))<<s}return r};
function vp8l(u){ // u: Datenblock ab Signatur 0x2f. Ergebnis: ARGB je Pixel
  let pos=0,buf=0,n=0;                                        // Bitleser, niedrigstes Bit zuerst
  const need=k=>{while(n<k){buf|=(u[pos++]||0)<<n;n+=8}},rd=k=>{if(k>16){const a=rd(16);return a|rd(k-16)<<16}need(k);const v=buf&(1<<k)-1;buf>>>=k;n-=k;return v};
  const sym=h=>{const t=h.t;if(h.one)return t[0]>>4;need(15);let e=t[buf&255];if(e<0){e=-e;e=t[(e>>4)+((buf>>>8)&(1<<(e&15))-1)]}const l=e&15;buf>>>=l;n-=l;return e>>4};
  const lens=new Uint8Array(2400);
  function huff(size){lens.fill(0,0,size);
    if(rd(1)){const two=rd(1),w=rd(1);lens[rd(w?8:1)]=1;if(two)lens[rd(8)]=1;return table(lens,size)}
    const c=new Uint8Array(19),m=rd(4)+4;for(let i=0;i<m;i++)c[ORDER[i]]=rd(3);const h=table(c,19);
    let max=size,prev=8,i=0;if(rd(1)){const b=2+2*rd(3);max=2+rd(b)}
    while(i<size&&max-->0){const s=sym(h);if(s<16){lens[i++]=s;if(s)prev=s}
      else{const v=s===16?prev:0;let r=s===16?rd(2)+3:s===17?rd(3)+3:rd(7)+11;while(r--&&i<size)lens[i++]=v}}
    return table(lens,size)}
  const pre=s=>{if(s<4)return s+1;const e=s-2>>1;return(2+(s&1)<<e)+rd(e)+1},down=(v,b)=>v+(1<<b)-1>>b;
  function image(w,h,top){
    const tr=[];let W=w;
    if(top)while(rd(1)){const type=rd(2),t={type,w:W};
      if(type<2){t.b=rd(3)+2;t.d=image(down(W,t.b),down(h,t.b))}
      else if(type===3){const k=rd(8)+1;t.d=image(k,1);for(let i=1;i<k;i++)t.d[i]=add(t.d[i],t.d[i-1]);t.b=k>16?0:k>4?1:k>2?2:3;W=down(W,t.b)}
      tr.push(t)}
    const cb=rd(1)?rd(4):0,cache=cb?new Int32Array(1<<cb):null,sh=32-cb;
    let mb=0,meta=null,groups=1;if(top&&rd(1)){mb=rd(3)+2;meta=image(down(W,mb),down(h,mb));for(let i=0;i<meta.length;i++){meta[i]=meta[i]>>>8&65535;if(meta[i]>=groups)groups=meta[i]+1}}
    const H=[];for(let i=0;i<groups;i++)H.push([huff(280+(cb?1<<cb:0)),huff(256),huff(256),huff(256),huff(40)]);
    const N=W*h,out=new Int32Array(N),mw=meta?down(W,mb):0;let p=0,x=0,y=0,g=H[0],hit=0;
    while(p<N){
      if(meta&&!(x&(1<<mb)-1))g=H[meta[(y>>mb)*mw+(x>>mb)]];
      const s=sym(g[0]);
      if(s<256){const r=sym(g[1]),b=sym(g[2]),a=sym(g[3]);out[p++]=a<<24|r<<16|s<<8|b;if(++x===W){x=0;y++}}
      else if(s<280){const l=pre(s-256),d=pre(sym(g[4]));let q;if(d>120)q=d-120;else{const c=PLANE[d-1];q=(c>>4)*W+8-(c&15);if(q<1)q=1}
        for(let i=0;i<l&&p<N;i++,p++)out[p]=out[p-q];
        x+=l;while(x>=W){x-=W;y++}if(meta&&p<N)g=H[meta[(y>>mb)*mw+(x>>mb)]]}
      else{while(hit<p){const v=out[hit++];cache[Math.imul(0x1e35a7bd,v)>>>sh]=v}out[p++]=cache[s-280];if(++x===W){x=0;y++}}
      if(cache)while(hit<p){const v=out[hit++];cache[Math.imul(0x1e35a7bd,v)>>>sh]=v}}
    let o=out,cw=W;
    for(const t of tr.reverse()){const w=t.w;
      if(t.type===2)for(let i=0;i<o.length;i++){const v=o[i],g=v>>>8&255;o[i]=v&0xff00ff00|(v&0xff00ff)+(g<<16|g)&0xff00ff}
      else if(t.type===1){const bw=down(w,t.b);for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){const m=t.d[(y>>t.b)*bw+(x>>t.b)],v=o[i],g=v<<16>>24;
          let r=(v>>>16&255)+(((m<<24>>24)*g)>>5)&255,b=(v&255)+(((m<<16>>24)*g)>>5);b=b+(((m<<8>>24)*(r<<24>>24))>>5)&255;o[i]=v&0xff00ff00|r<<16|b}}
      else if(t.type===0){const bw=down(w,t.b);o[0]=add(o[0],-16777216);for(let x=1;x<w;x++)o[x]=add(o[x],o[x-1]);
        for(let y=1,i=w;y<h;y++){o[i]=add(o[i],o[i-w]);i++;
          for(let x=1;x<w;x++,i++){const L=o[i-1],T=o[i-w],Q=o[i-w-1],R=o[i-w+1];let P;
            switch(t.d[(y>>t.b)*bw+(x>>t.b)]>>>8&15){case 0:P=-16777216;break;case 1:P=L;break;case 2:P=T;break;case 3:P=R;break;case 4:P=Q;break;
              case 5:P=avg(avg(L,R),T);break;case 6:P=avg(L,Q);break;case 7:P=avg(L,T);break;case 8:P=avg(Q,T);break;case 9:P=avg(T,R);break;
              case 10:P=avg(avg(L,Q),avg(T,R));break;case 11:P=sel(L,T,Q);break;case 12:P=full(L,T,Q);break;case 13:P=half(avg(L,T),Q);break;default:P=-16777216}
            o[i]=add(o[i],P)}}}
      else{const n=new Int32Array(w*h),k=8>>t.b,m=(1<<k)-1,q=(1<<t.b)-1;for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++)n[i]=t.d[t.b?(o[y*cw+(x>>t.b)]>>>8+k*(x&q))&m:o[i]>>>8&255]|0;o=n;cw=w}}
    return o}
  if(rd(8)!==0x2f)throw Error('kein VP8L');const w=rd(14)+1,h=rd(14)+1;rd(4);return{w,h,px:image(w,h,true)}}
// Höhe in Achtelmetern über -1000 m, passt in 16 Bit
function heights(buf){const b=new Uint8Array(buf),v=new DataView(b.buffer,b.byteOffset,b.length);let p=12;
  while(p<b.length){const t=v.getUint32(p),n=v.getUint32(p+4,true);
    if(t===0x5650384c){const i=vp8l(b.subarray(p+8,p+8+n)),o=new Uint16Array(i.px.length);if(i.w!==S||i.h!==S)throw Error('Kachelgröße');
      for(let k=0;k<o.length;k++){const c=i.px[k],q=(c>>>8&65535)*8+((c&255)>>5)-254144;o[k]=q<0?0:q>65535?65535:q}return o}
    p+=8+n+(n&1)}
  throw Error('kein WebP')}

// ---------- 2. Kacheln ----------
const mem=new Map(),MAX=90,URLS=(z,x,y)=>`https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`;
let getter=async u=>{let c=null;try{c=await caches.open('gb-fein-1');const h=await c.match(u);if(h)return h.arrayBuffer()}catch{}
  const a=new AbortController(),t=setTimeout(()=>a.abort(),20000);
  try{const r=await fetch(u,{signal:a.signal});if(!r.ok)throw Error('HTTP '+r.status);const k=r.clone(),d=await r.arrayBuffer();try{await c?.put(u,k)}catch{}return d}finally{clearTimeout(t)}};
function tile(z,x,y){const k=z+'/'+x+'/'+y;let p=mem.get(k);if(p){mem.delete(k);mem.set(k,p);return p}
  p=getter(URLS(z,x,y)).then(heights);mem.set(k,p);p.catch(()=>mem.delete(k));while(mem.size>MAX)mem.delete(mem.keys().next().value);return p}
const PX=z=>S*2**z,X=(lo,z)=>(lo+180)/360*PX(z),Y=(la,z)=>(1-Math.asinh(Math.tan(la*D))/Math.PI)/2*PX(z),res=(la,z)=>40075017*Math.cos(la*D)/PX(z);
const cover=(la,lo,z,r)=>{const k=r/res(la,z),x=X(lo,z),y=Y(la,z),l=[];for(let j=(y-k)/S|0;j<=((y+k)/S|0);j++)for(let i=(x-k)/S|0;i<=((x+k)/S|0);i++)l.push([z,i,j]);return l};
// Stufen: je näher, desto feiner. Erst die wichtigen, dann der Feinschliff
const STEPS=[[[12,5500],[10,24000]],[[13,2200],[12,5500],[11,12000],[10,24000]]];
const list=(la,lo)=>{const s=new Set,o=[];for(const st of STEPS)for(const[z,r]of st)for(const t of cover(la,lo,z,r)){const k=t.join('/');if(!s.has(k)){s.add(k);o.push(t)}}return o};
async function level(la,lo,z,r,b){const l=cover(la,lo,z,r),x0=l[0][1],y0=l[0][2],x1=l[l.length-1][1],y1=l[l.length-1][2],W=(x1-x0+1)*S,H=(y1-y0+1)*S,G=new Uint16Array(W*H);let miss=0,err;
  await Promise.all(l.map(async([z,x,y])=>{const o=(y-y0)*S*W+(x-x0)*S;let t;try{t=await tile(z,x,y)}catch(e){err=e;miss++;if(!b)return;t=coarse(b,z,x,y)}for(let j=0;j<S;j++)G.set(t.subarray(j*S,j*S+S),o+j*W)}));
  if(miss&&(!b||miss>l.length/2))throw err;                  // zu viele Lücken: lieber bei der Grundkarte bleiben
  return{G,W,H,x0:x0*S+.5,y0:y0*S+.5,z,px:PX(z),res:res(la,z),r:r*.97,k:.125,c:-1000,miss}}
// Fehlende Kachel (kein Empfang) aus der Grundkarte füllen
function coarse(b,z,x,y){const o=new Uint16Array(S*S),q=b.px/PX(z);for(let j=0,n=0;j<S;j++)for(let i=0;i<S;i++,n++){const u=(x*S+i+.5)*q-b.x0,v=(y*S+j+.5)*q-b.y0,c=Math.max(0,Math.min(b.W-2,u|0)),r=Math.max(0,Math.min(b.H-2,v|0)),f=Math.max(0,Math.min(1,u-c)),g=Math.max(0,Math.min(1,v-r)),k=r*b.W+c,G=b.G;
    o[n]=(b.c+b.k*((G[k]*(1-f)+G[k+1]*f)*(1-g)+(G[k+b.W]*(1-f)+G[k+b.W+1]*f)*g)+1000)*8}return o}
// Grundkarte der App (Mercator Zoom 10 zu 256 Pixeln, 4-m-Stufen) für alles, was weiter weg ist
const base=b=>({G:b.G,W:b.W,H:b.H,x0:b.x0+.5,y0:b.y0+.5,px:262144,res:0,r:1e9,k:4,c:0});

// ---------- 3. Strahlen ----------
const drop=d=>d*d*.435/RE;                                   // Erdkrümmung minus Lichtbrechung
function height(L,la,lo){const x=(lo+180)/360*L.px-L.x0,y=(1-Math.asinh(Math.tan(la*D))/Math.PI)/2*L.px-L.y0,i=x|0,j=y|0;
  if(x<0||y<0||i>=L.W-1||j>=L.H-1)return null;const u=x-i,v=y-j,k=j*L.W+i,G=L.G;return L.c+L.k*((G[k]*(1-u)+G[k+1]*u)*(1-v)+(G[k+L.W]*(1-u)+G[k+L.W+1]*u)*v)}
const BANDS=[1500,4000,8000,14000,24000,40000,62000,90000];
// Rundblick: Kammlinie je Entfernungsband, deren Entfernung und die Grate davor (wo der Blick über eine Kante ins Tal fällt)
function look(levels,la,lo,eye,N){
  const sil=BANDS.map(()=>new Float32Array(N).fill(-9)),tan=new Float32Array(N).fill(-9),dist=new Float32Array(N),raw=[];
  const cl=Math.cos(la*D),tl=Math.tan(la*D),sg=[];let from=30;
  for(const L of levels){const X0=(lo+180)/360*L.px-L.x0,Y0=(1-Math.asinh(tl)/Math.PI)/2*L.px-L.y0,kx=L.px/TAU,ky=L.px/TAU/cl,mr=L.res||40075017*cl/L.px,ds=[];
    let d=from;for(;d<Math.min(L.r,BANDS[7]);d+=Math.max(mr*.6,d*.0025))ds.push(d);from=d;sg.push({L,X0,Y0,kx,ky,ds:Float64Array.from(ds)})}
  for(let a=0;a<N;a++){const s=Math.sin(a/N*TAU),c=Math.cos(a/N*TAU),R=[];let m=-9,dm=0,b=0;
    for(const{L,X0,Y0,kx,ky,ds}of sg){const G=L.G,W=L.W,xm=L.W-1,ym=L.H-1,K=L.k,C=L.c-eye;
      for(let q=0;q<ds.length;q++){const d=ds[q],e=d/RE,dl=e*c-e*e*s*s*tl/2,x=X0+e*s/(cl-dl*cl*tl-dl*dl*cl/2)*kx,y=Y0-ky*(dl+dl*dl*tl/2),i=x|0,j=y|0;
        if(x<0||y<0||i>=xm||j>=ym)continue;const u=x-i,v=y-j,k=j*W+i,t=(C+K*((G[k]*(1-u)+G[k+1]*u)*(1-v)+(G[k+W]*(1-u)+G[k+W+1]*u)*v)-d*d*.435/RE)/d;
        while(d>BANDS[b])b++;
        if(t>sil[b][a])sil[b][a]=t;
        if(t>m){if(m>-8&&d-dm>120&&d-dm>dm*.08)R.push([m,dm,d-dm]);m=t;dm=d}}}
    R.push([m,dm,1e6]);tan[a]=m;dist[a]=dm;raw.push(R)}
  for(const o of sil)for(let a=0;a<N;a++)if(o[a]<-8)o[a]=-6;
  return{sil,tan,dist,lines:chain(raw,N)}}
// Punkte benachbarter Richtungen zu Linien verbinden: [Startrichtung, Stärke, Entfernung, Tangens...]
function chain(raw,N){const out=[];let act=[];const end=c=>{if(c.p.length>=16){c.f.sort((a,b)=>a-b);c.g.sort((a,b)=>a-b);const o=new Float32Array(c.p.length+3);o[0]=c.a;o[1]=c.g[c.g.length>>1];o[2]=c.f[c.f.length>>1];o.set(c.p,3);out.push(o)}};
  for(let a=0;a<N;a++){const R=raw[a],used=new Set,nx=[];
    for(const c of act){let b=-1,bq=1;for(let j=0;j<R.length;j++){if(used.has(j))continue;const r=R[j];if(r[2]>9e5)continue;const q=Math.max(Math.abs(r[0]-c.t)/.006,Math.abs(Math.log(r[1]/c.d))/.15);if(q<bq){bq=q;b=j}}
      if(b<0)end(c);else{const r=R[b];used.add(b);c.t=r[0];c.d=r[1];c.p.push(r[0]);c.f.push(r[1]);c.g.push(r[2]/r[1]);nx.push(c)}}
    for(let j=0;j<R.length;j++)if(!used.has(j)&&R[j][2]<9e5){const r=R[j];nx.push({a,t:r[0],d:r[1],p:[r[0]],f:[r[1]],g:[r[2]/r[1]]})}
    act=nx}
  act.forEach(end);return out}
// Um welchen Tangens verdeckt das Gelände davor den Gipfel? <=0: frei
function covered(levels,la,lo,eye,az,dist,t){const s=Math.sin(az),c=Math.cos(az),lim=dist*.985-Math.min(250,40+dist*.08),cl=Math.cos(la*D),tl=Math.tan(la*D);let m=-9,d=40;
  for(const L of levels){const X0=(lo+180)/360*L.px-L.x0,Y0=(1-Math.asinh(tl)/Math.PI)/2*L.px-L.y0,k=L.px/TAU,mr=L.res||100,G=L.G,W=L.W;
    for(;d<lim&&d<L.r&&m<.055;d+=Math.max(mr*.8,d*.006)){const e=d/RE,dl=e*c-e*e*s*s*tl/2,x=X0+e*s/(cl-dl*cl*tl-dl*dl*cl/2)*k,y=Y0-k/cl*(dl+dl*dl*tl/2),i=x|0,j=y|0;if(x<0||y<0||i>=W-1||j>=L.H-1)continue;
      const u=x-i,v=y-j,q=j*W+i,h=L.c+L.k*((G[q]*(1-u)+G[q+1]*u)*(1-v)+(G[q+W]*(1-u)+G[q+W+1]*u)*v),r=(h-eye-drop(d))/d-t;if(r>m)m=r}}
  return m}

// Gipfel auf den höchsten Punkt daneben setzen, damit sein Punkt genau auf der Kammlinie sitzt (Kartenpunkte liegen oft einige Meter daneben)
function summit(levels,la,lo,e,d){for(const L of levels){if(!L.res||d>L.r)continue;const X0=(lo+180)/360*L.px-L.x0,Y0=(1-Math.asinh(Math.tan(la*D))/Math.PI)/2*L.px-L.y0,R=Math.max(1.5,Math.min(90,30+d*.02)/L.res),G=L.G,W=L.W;
    let i=Math.round(X0),j=Math.round(Y0);if(i<4||j<4||i>W-5||j>L.H-5)return null;
    for(let n=0;n<60;n++){let b=G[j*W+i],x=i,y=j;for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++){const h=G[(j+v)*W+i+u];if(h>b){b=h;x=i+u;y=j+v}}if(x===i&&y===j)break;i=x;j=y;if(i<3||j<3||i>W-4||j>L.H-4)return null}
    const h=L.c+L.k*G[j*W+i],far=Math.hypot(i-X0,j-Y0)>R;if(far||Math.abs(h-e)>60)return null;         // Nebengipfel am Hang: Kartenpunkt behalten
    return{la:Math.atan(Math.sinh(Math.PI*(1-2*(j+L.y0)/L.px)))/D,lo:(i+L.x0)/L.px*360-180,h}}return null}
function rel(la,lo,a,o){const dl=(o-lo)*D,p=a*D,q=la*D,h=Math.sin((p-q)/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(dl/2)**2;
  return[(Math.atan2(Math.sin(dl)*Math.cos(p),Math.cos(q)*Math.sin(p)-Math.sin(q)*Math.cos(p)*Math.cos(dl))+TAU)%TAU,2*RE*Math.asin(Math.sqrt(h))]}

// ---------- 4. Ablauf ----------
// peaks: flach [Breite, Länge, Höhe, ...]. send(r) bekommt je Stufe ein Ergebnis, live() bricht ab
async function run({la,lo,base:b,peaks,N=7200},send,live=()=>true){
  const G=b?base(b):null,far=G?[G]:[];
  for(let st=0;st<STEPS.length;st++){let L;
    try{L=await Promise.all(STEPS[st].map(([z,r])=>level(la,lo,z,r,G)))}catch(e){if(!st)throw e;return}   // Feinschliff ist verzichtbar
    if(!live())return;
    const ground=height(L[0],la,lo),eye=ground+2,all=[...L,...far],r=look(all,la,lo,eye,N),n=peaks.length/3,p=new Float32Array(n*4);
    for(let i=0;i<n;i++){const q=[peaks[3*i],peaks[3*i+1]],e=peaks[3*i+2];let[az,d]=rel(la,lo,...q),h=e;const s=summit(L,...q,e,d);if(s){const[a2,d2]=rel(la,lo,s.la,s.lo);if(d2>60){az=a2;d=d2;h=s.h}}
      const t=(h-eye-drop(d))/d;p[4*i]=az;p[4*i+1]=d;p[4*i+2]=t;p[4*i+3]=covered(all,la,lo,eye,az,d,t)}
    if(!live())return;send({...r,ground,eye,peaks:p,miss:L.reduce((a,l)=>a+l.miss,0),step:st+1,of:STEPS.length})}}
root.Gelaende={vp8l,heights,run,list,rel,STEPS,URLS,set getter(f){getter=f}};
})(typeof self==='undefined'?globalThis:self);
if(typeof module!=='undefined')module.exports=globalThis.Gelaende;
else{let job=0,last=null;const C='gb-fein-1',G=self.Gelaende;
  // Speicher begrenzen: rund 100 MB, das Älteste zuerst löschen
  const trim=async()=>{try{const c=await caches.open(C),k=await c.keys();for(const q of k.slice(0,Math.max(0,k.length-700)))await c.delete(q)}catch{}};
  self.onmessage=async e=>{const m=e.data;
    if(m.save){ // Umgebung für unterwegs speichern
      const l=G.list(m.la,m.lo),n=l.length;let i=0,bad=0;await Promise.all([0,1,2,3,4,5].map(async()=>{while(l.length){const u=G.URLS(...l.shift());try{const c=await caches.open(C);if(!await c.match(u)){const r=await fetch(u);if(!r.ok)throw 0;await c.put(u,r)}}catch{bad++}postMessage({id:m.id,saved:++i,n})}}));postMessage({id:m.id,done:true,bad});return}
    if(m.base)last=m.base;job=m.id;
    try{await G.run({...m,base:last},r=>postMessage({id:m.id,...r}),()=>job===m.id);if(job===m.id){postMessage({id:m.id,end:true});trim()}}catch(x){postMessage({id:m.id,err:String(x)})}}}

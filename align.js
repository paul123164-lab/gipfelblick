'use strict';
// Gelände-Horizont berechnen, Berglinie im Kamerabild finden und beides abgleichen.
// Läuft im Browser (window.Align) und zum Testen in Node. Winkel in Bogenmaß, Azimut von Nord über Ost.
(root=>{
const D=Math.PI/180,TAU=2*Math.PI,PX=262144,RE=6371000;
const X=lon=>(lon+180)/360*PX,Y=lat=>(1-Math.asinh(Math.tan(lat*D))/Math.PI)/2*PX;

// ---------- 1. Gelände ----------
// G: Höhen in 4-m-Stufen, W*H Pixel (Mercator, Zoom 10), linke obere Ecke bei Pixel (x0,y0)
function terrain(G,W,H,x0,y0){
  const ox=x0+.5,oy=y0+.5;
  const at=(x,y)=>{const i=x|0,j=y|0;if(x<0||y<0||i>=W-1||j>=H-1)return 0;
    const u=x-i,v=y-j,k=j*W+i;return 4*((G[k]*(1-u)+G[k+1]*u)*(1-v)+(G[k+W]*(1-u)+G[k+W+1]*u)*v)};
  const elev=(la,lo)=>at(X(lo)-ox,Y(la)-oy);
  // Höhe in Entfernung d, Richtung (s=sin, c=cos des Azimuts); Mercator örtlich entwickelt
  const from=(la,lo)=>{const cl=Math.cos(la*D),tl=Math.tan(la*D),X0=X(lo)-ox,Y0=Y(la)-oy,ky=PX/360/cl;
    return(d,s,c)=>{const e=d/RE,dl=(e*c-e*e*s*s*tl/2)/D;return at(X0+e*s/Math.cos((la+dl)*D)/D*PX/360,Y0-ky*(dl+dl*dl*D*tl/2))}};
  const drop=d=>d*d*.435/RE;                                 // Erdkrümmung minus Lichtbrechung
  // Höchster Winkel je Entfernungsband, n Richtungen
  const bands=(la,lo,eye,n,B,step=.01)=>{const h=from(la,lo),out=B.map(()=>new Float32Array(n).fill(-9)),end=B[B.length-1];
    for(let a=0;a<n;a++){const s=Math.sin(a/n*TAU),c=Math.cos(a/n*TAU);let b=0;
      for(let d=100;d<end;d+=Math.max(60,d*step)){while(d>B[b])b++;const t=(h(d,s,c)-eye-drop(d))/d;if(t>out[b][a])out[b][a]=t}}
    for(const o of out)for(let a=0;a<n;a++)o[a]=o[a]<-8?-1.4:Math.atan(o[a]);return out};
  const horizon=(la,lo,eye,n,range=45000,step=.012)=>bands(la,lo,eye,n,[range],step)[0];
  // Um welchen Winkel(-Tangens) verdeckt das Gelände davor einen Punkt in Entfernung dist unter dem Tangens t? <=0: frei
  const cover=(la,lo,eye,az,dist,t)=>{const h=from(la,lo),s=Math.sin(az),c=Math.cos(az),lim=dist*.985-250;let m=-9;
    for(let d=120;d<lim&&m<.055;d+=Math.max(80,d*.012))m=Math.max(m,(h(d,s,c)-eye-drop(d))/d-t);return m};
  return{elev,bands,horizon,cover,drop}}

// ---------- 2. Himmelskante je Bildspalte ----------
// px: RGBA, Alpha 0 = unbekannt. Ergebnis je Spalte: Zeile der Kante, -1 = kein Himmel, NaN = unbekannt
function skyline(px,w,h){
  const n=w*h,L=new Float32Array(n),hist=new Float64Array(256),out=new Float32Array(w).fill(NaN);let cnt=0,sum=0;
  for(let i=0;i<n;i++){const v=(px[4*i]+2*px[4*i+1]+2*px[4*i+2])/5;L[i]=v;if(px[4*i+3]>200&&i<n*.75){hist[v|0]++;cnt++;sum+=v|0}}
  if(cnt<n*.05)return out;
  let wB=0,sB=0,best=-1,T=128,dark=0,light=0;                // Otsu-Schwelle hell/dunkel
  for(let t=0;t<256;t++){wB+=hist[t];if(!wB)continue;const wF=cnt-wB;if(!wF)break;sB+=t*hist[t];
    const a=sB/wB,b=(sum-sB)/wF,s=wB*wF*(a-b)*(a-b);if(s>best){best=s;T=t+1;dark=a;light=b}}
  if(light-dark<28)return out;                               // zu wenig Kontrast: Nebel, Nacht
  const min=T+(light-T)*.25;
  for(let x=0;x<w;x++){
    let y=0;while(y<h&&px[4*(y*w+x)+3]<=200)y++;
    if(y>h*.7)continue;
    const top=y;let ref=0,c=0;
    for(;y<h&&c<3&&px[4*(y*w+x)+3]>200;y++,c++)ref+=L[y*w+x];
    if(c<2)continue;ref/=c;
    if(ref<min){out[x]=-1;continue}
    let rough=0,m=0,bad=0,res=NaN,gap=false;
    for(;y<h;y++){const i=y*w+x;
      if(px[4*i+3]<=200){gap=true;bad=0;continue}
      const d=L[i]-ref;
      if(d<-Math.max(9,ref*.07)){if(gap)break;if(++bad>=3){res=y-2;break}}
      else{bad=0;gap=false;rough+=Math.abs(L[i]-L[i-w]);m++;ref+=d*(d>0?.25:.12)}}
    if(isNaN(res))continue;
    if(m>4&&rough/m>5){out[x]=-1;continue}                    // gemustert: Schneehang, kein Himmel
    let g=0,k=res;for(let q=Math.max(top+1,res-1);q<=Math.min(h-2,res+2);q++){const e=L[(q-1)*w+x]-L[(q+1)*w+x];if(e>g){g=e;k=q}}
    out[x]=k}
  const f=out.slice();                                       // Masten, Leitungen, Zweige entfernen
  for(let x=0;x<w;x++){if(!(out[x]>=0))continue;const a=[];for(let q=Math.max(0,x-4);q<=Math.min(w-1,x+4);q++)if(out[q]>=0)a.push(out[q]);
    if(a.length<4){f[x]=NaN;continue}a.sort((p,q)=>p-q);if(Math.abs(out[x]-a[a.length>>1])>h*.035)f[x]=NaN}
  return f}

// ---------- 3. Abgleich ----------
// views: [{r,u,f: Kameraachsen rechts/oben/vorn in Ost-Nord-Oben, F: Brennweite in Pixeln, cx, cy, s: skyline()}]
// v.q (0..1): Gewicht der Ansicht, z. B. kleiner bei schnellem Schwenk
function rays(views,k=1,step=1){
  const az=[],al=[],q=[];
  for(const v of views){const F=v.F*k;
    for(let x=0;x<v.s.length;x+=step){const y=v.s[x];if(!(y>=0))continue;
      const a=(x+.5-v.cx)/F,b=(v.cy-y)/F,e=a*v.r[0]+b*v.u[0]+v.f[0],n=a*v.r[1]+b*v.u[1]+v.f[1],z=a*v.r[2]+b*v.u[2]+v.f[2];
      az.push(Math.atan2(e,n));al.push(Math.atan2(z,Math.hypot(e,n)));q.push(v.q??1)}}
  return{az:Float32Array.from(az),al:Float32Array.from(al),q:Float32Array.from(q)}}
const bin=a=>((a/TAU*180)%180+180)%180|0;
function weights({az,q}){                                    // jede Himmelsrichtung (2 Grad) zählt gleich viel
  const c=new Float32Array(180),n=new Float32Array(180),w=new Float32Array(az.length);for(let i=0;i<az.length;i++){const b=bin(az[i]);c[b]+=q[i];n[b]++}
  let W=0;for(let i=0;i<w.length;i++){w[i]=q[i]*Math.min(1/3,1/c[bin(az[i])]);W+=w[i]}
  return{w,W,bins:n.reduce((a,v)=>a+(v>1),0)}}
// Himmel unterhalb der berechneten Berglinie ist unmöglich und zählt negativ; darüber stehen oft Bäume und Häuser
function score({az,al},{w,W},hor,yaw,pit,sg){
  const n=hor.length,q=n/TAU;let s=0;
  for(let i=0;i<az.length;i++){let p=((az[i]+yaw)*q)%n;if(p<0)p+=n;const k=p|0,t=p-k,r=(al[i]+pit-hor[k]*(1-t)-hor[k+1===n?0:k+1]*t)/sg;
    s+=w[i]*(r<-2.2?-.6:r>4?0:Math.exp(-.5*r*r))}
  return s/W}
// Sucht die Drehung (yaw), Neigung (pitch) und den Brennweitenfaktor k, mit denen alle Ansichten zum Horizont passen
function fit(views,hor,o={}){
  const{yaw0=0,range=20,prange=2.25,ks=[1],sYaw=12,sPit=1.5,step=1}=o;
  const pr=(y,p)=>.06*((y-yaw0)/D/sYaw)**2+.06*(p/D/sPit)**2;
  let best=null;const line=[];
  for(const k of ks){const R=rays(views,k,step);if(R.az.length<30)return null;const w=weights(R);
    for(let y=-range;y<=range+.01;y++)for(let p=-prange;p<=prange+.01;p+=.75){const a=yaw0+y*D,b=p*D,s=score(R,w,hor,a,b,.9*D)-pr(a,b);
      line.push(y,s);if(!best||s>best.s)best={s,y,yaw:a,pitch:b,k,R,w}}}
  let{yaw,pitch,k,R,w}=best,cur=-9;
  for(const[sg,st]of[[.7,.5],[.5,.25],[.4,.1]]){cur=score(R,w,hor,yaw,pitch,sg*D)-pr(yaw,pitch);
    for(let go=true,it=0;go&&it<40;it++){go=false;
      for(const[a,b,c]of[[st,0,0],[-st,0,0],[0,st,0],[0,-st,0],[0,0,1],[0,0,-1]]){
        let R2=R,k2=k;if(c){if(ks.length<2)break;k2=k*(1+c*st*.02);if(k2<ks[0]*.98||k2>ks[ks.length-1]*1.02)continue;R2=rays(views,k2,step)}
        const s=score(R2,w,hor,yaw+a*D,pitch+b*D,sg*D)-pr(yaw+a*D,pitch+b*D);if(s>cur+1e-5){cur=s;yaw+=a*D;pitch+=b*D;k=k2;R=R2;go=true}}}}
  // Güte: Anteil passender Spalten, Vorsprung vor anderen Richtungen, Höhenunterschied der passenden Linie
  const n=hor.length,bs=new Set;let hit=0,mx=-9,mn=9;
  for(let i=0;i<R.az.length;i++){let p=((R.az[i]+yaw)/TAU*n)%n;if(p<0)p+=n;const h=hor[p|0];
    if(Math.abs(R.al[i]+pitch-h)<.8*D){hit+=w.w[i];bs.add(bin(R.az[i]));mx=Math.max(mx,h);mn=Math.min(mn,h)}}
  let alt=-9;for(let i=0;i<line.length;i+=2){const e=Math.abs(line[i]-best.y);if(Math.min(e,360-e)>5&&line[i+1]>alt)alt=line[i+1]}
  return{yaw,pitch,k,score:cur+pr(yaw,pitch),hit:hit/w.W,seen:w.bins,bins:bs.size,rel:bs.size?(mx-mn)/D:0,lead:best.s-alt}}
// Passt das Ergebnis sicher genug? Bei breitem Schwenk (seen) genügt eine etwas schwächere Übereinstimmung
const good=r=>{if(!r)return false;const m=r.seen>=40?.75:1;return r.score>.1*m&&r.hit>.4*m&&r.lead>.12*m&&r.bins>=10&&r.rel>2.5};

// Einzelnes Foto: Neigung und Verkippung sind unbekannt, die Richtung höchstens ungefähr
function camera(yaw,pitch,roll){const s=Math.sin(yaw),c=Math.cos(yaw),S=Math.sin(pitch),C=Math.cos(pitch),a=Math.cos(roll),b=Math.sin(roll),R=[c,-s,0],U=[-s*S,-c*S,C];
  return{r:R.map((v,i)=>v*a+U[i]*b),u:R.map((v,i)=>-v*b+U[i]*a),f:[s*C,c*C,S]}}
function photo({s,F,cx,cy},hor,yaw0,range,sYaw=1e9){
  let best=null;const all=[],pr=(y,r)=>.06*(y/sYaw)**2+.0004*r*r,R0=(p,r,y=0)=>rays([{...camera(yaw0+y*D,p*D,r*D),F,cx,cy,s}]);
  for(let p=-12;p<=36;p+=1.5)for(const r of[-3,0,3]){const R=R0(p,r);if(R.az.length<25)return null;const w=weights(R);
    for(let y=-range;y<=range;y+=1.5){const e=score(R,w,hor,y*D,0,.9*D)-pr(y,r);all.push(y,p,e);if(!best||e>best.e)best={e,y,p,r}}}
  let alt=-9;for(let i=0;i<all.length;i+=3){let e=Math.abs(all[i]-best.y);e=Math.min(e,360-e);if(Math.hypot(e,all[i+1]-best.p)>7&&all[i+2]>alt)alt=all[i+2]}
  const ev=(q,sg)=>{const R=R0(q.p,q.r,q.y);return score(R,weights(R),hor,0,0,sg*D)-pr(q.y,q.r)};
  let b={y:best.y,p:best.p,r:best.r},cur=0;
  for(const[sg,st]of[[.7,.6],[.5,.3],[.4,.12]]){cur=ev(b,sg);
    for(let i=0,go=true;go&&i<40;i++){go=false;for(const k of'ypr')for(const d of[st,-st]){const q={...b,[k]:b[k]+d},e=ev(q,sg);if(e>cur+1e-5){cur=e;b=q;go=true}}}}
  return{yaw:yaw0+b.y*D,pitch:b.p*D,roll:b.r*D,score:cur+pr(b.y,b.r),lead:best.e-alt}}

// ---------- 4. Standort im weiten Umkreis suchen ----------
// Vergleicht den Rundblick mit der Silhouette zehntausender Punkte: grob für alle, feiner für die besten, genau für wenige
const seq=(q,a,b,c)=>{const o=[];for(let d=150;d<28000;d*=1+q){const s=d*q;o.push({d,l:s<a?0:s<b?1:s<c?2:3,drop:d*d*.435/RE})}return o};
const dirs=(n,st=1)=>{const o=[];for(let a=0;a<n;a+=st)o.push([a,Math.sin(a/n*TAU),-Math.cos(a/n*TAU)]);return o};
const NB=120,NF=360,S1=seq(.07,210,420,840),S2=seq(.028,160,320,1e9),D0=dirs(NB,3),D1=dirs(NB),D2=dirs(NF);
function pyramid(G,W,H){const L=[{g:G,w:W}];for(let k=1,h=H;k<4;k++){const p=L[k-1],w=p.w>>1,g=new Uint16Array(w*(h>>=1)),q=p.g,v=p.w; // jeweils das Höchste aus 2x2
  for(let y=0,o=0;y<h;y++)for(let x=0,a=2*y*v;x<w;x++,o++,a+=2)g[o]=Math.max(q[a],q[a+1],q[a+v],q[a+v+1]);L.push({g,w})}return L}
function cast(L,px,py,k,eye,dr,SQ,out){for(const[a,s0,c0]of dr){const s=s0*k,c=c0*k;let m=-1;
    for(let j=0;j<SQ.length;j++){const q=SQ[j],p=L[q.l],t=(4*p.g[(((py+c*q.d)|0)>>q.l)*p.w+(((px+s*q.d)|0)>>q.l)]-eye-q.drop)/q.d;if(t>m)m=t}
    out[a]=Math.atan(m)/D}}
function observe(views,turn,n,min){const R=rays(views),b=Array.from({length:n},()=>[]),al=new Float32Array(n),w=new Float32Array(n);let W=0;
  for(let i=0;i<R.az.length;i++){const a=((Math.round((R.az[i]+turn)/TAU*n)%n)+n)%n;b[a].push([R.al[i]/D,R.q[i]])}
  b.forEach((l,a)=>{if(l.length<min)return;l.sort((p,q)=>p[0]-q[0]);let s=0,c=0;for(const q of l)s+=q[1];for(const q of l){c+=q[1];if(c>=s/2){al[a]=q[0];break}}w[a]=Math.min(1,s/min*1.3);W+=w[a]});
  return{al,w,W}}
const lut=sg=>Float32Array.from({length:1800},(_,i)=>{const r=(i-900)/10;return r<-2.3*sg?-.7:r>4*sg?0:Math.exp(-.5*(r/sg)**2)}),LU1=lut(1.8),LU2=lut(1);
function match(o,h,n,dr,sh,L,pen){let best=-9,bs=0;for(let s=-sh;s<=sh;s++){let c=0,W=0; // h: Silhouette nur in den Richtungen dr
    for(let j=0;j<dr.length;j++){const b=dr[j][0];let a=b-s;if(a<0)a+=n;else if(a>=n)a-=n;const w=o.w[a];if(!w)continue;W+=w;const r=((o.al[a]-h[b])*10+900)|0;c+=w*L[r<0?0:r>1799?1799:r]}
    c=(W?c/W:-9)-pen*s*s;if(c>best){best=c;bs=s}}return[best,bs]}
// peaks: [[Breite, Länge, Höhe]]; rest(): wird regelmäßig gerufen, false bricht ab. Ergebnis: verschiedene Orte, bester zuerst
async function locate({G,W,H,x0,y0,views,turn,la,lo,R,peaks=[],st=250},rest=()=>true){
  const L=pyramid(G,W,H),T=terrain(G,W,H,x0,y0),o1=observe(views,turn,NB,3),o2=observe(views,turn,NF,2),k=PX/(40075017*Math.cos(la*D)),s=st*k,cx=X(lo)-x0,cy=Y(la)-y0,n=Math.ceil(R/st),h=new Float32Array(NB),h2=new Float32Array(NF);
  if(o1.W<25)return[];
  const inn=(x,y)=>x>280&&y>280&&x<W-280&&y<H-280,gr=(x,y)=>4*G[(y|0)*W+(x|0)];let C=[];
  for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){const x=cx+i*s,y=cy+j*s;if(i*i+j*j<=n*n&&inn(x,y))C.push([0,x,y,0,0])}
  for(const p of peaks){const x=X(p[1])-x0,y=Y(p[0])-y0;if(inn(x,y)&&Math.hypot(x-cx,y-cy)<R*k)C.push([0,x,y,0,p[2]])}
  for(const[dr,keep]of[[D0,.22],[D1,1]]){let i=0;for(const c of C){if(!(i++%150)&&!await rest())return[];cast(L,c[1],c[2],k,(c[4]||gr(c[1],c[2]))+2,dr,S1,h);[c[0],c[3]]=match(o1,h,NB,dr,4,LU1,.0025)}
    C.sort((a,b)=>b[0]-a[0]);C=C.slice(0,Math.ceil(C.length*keep))}
  const K=[],M=[];for(const c of C){if(K.length>=260)break;if(!K.some(q=>!q[4]===!c[4]&&Math.hypot(q[1]-c[1],q[2]-c[2])<s*1.3))K.push(c)}
  for(const c of K){if(!await rest())return[];let q=null;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){if(c[4]&&(i||j))continue;const x=c[1]+i*s/3,y=c[2]+j*s/3;
      cast(L,x,y,k,(c[4]||gr(x,y))+2,D2,S2,h2);const[e,b]=match(o2,h2,NF,D2,14,LU2,.0004);if(!q||e>q[0])q=[e,x,y,b,c[4]]}M.push(q)}
  M.sort((a,b)=>b[0]-a[0]);
  const LA=y=>Math.atan(Math.sinh(Math.PI*(1-2*(y+y0)/PX)))/D,LO=x=>(x+x0)/PX*360-180;
  const ev=(x,y,b,e)=>{const a=LA(y),o=LO(x),r=fit(views,T.horizon(a,o,(e||T.elev(a,o))+2,1080,30000,.013),{yaw0:turn+b*D,range:3,step:3,prange:1.5});return{la:a,lo:o,x,y,b,e,yaw:r?.yaw,pitch:r?.pitch,hit:r?.hit,s:r?r.score-.06*((r.yaw-turn)/D/14)**2:-9}};
  const E=[],F=[];for(const c of M.slice(0,16)){if(!await rest())return[];E.push(ev(...c.slice(1)))}
  E.sort((a,b)=>b.s-a.s);for(const c of E.slice(0,8)){let q=c;if(!c.e)for(const d of[80,40]){const p=q;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)if(i||j){if(!await rest())return[];const e=ev(p.x+i*d*k,p.y+j*d*k,p.b,0);if(e.s>q.s)q=e}}F.push(q)}
  F.sort((a,b)=>b.s-a.s);const out=[];for(const q of F)if(!out.some(o=>Math.hypot(o.x-q.x,o.y-q.y)<700*k))out.push(q);return out}

root.Align={X,Y,terrain,skyline,rays,weights,score,fit,good,camera,photo,locate};
})(typeof window==='undefined'?globalThis:window);
if(typeof module!=='undefined')module.exports=globalThis.Align;
else if(typeof window==='undefined')self.onmessage=async e=>{const id=e.data.id;try{postMessage({id,list:await globalThis.Align.locate(e.data)})}catch(x){postMessage({id,err:String(x)})}}; // als Worker

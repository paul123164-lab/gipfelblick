'use strict';
if(!Align.follower||typeof Sterne==='undefined'){ // Dateien aus zwei Fassungen gemischt (schlechter Empfang beim Aktualisieren): höchstens dreimal neu laden
  let n=3;try{n=+(sessionStorage.getItem('gb-neu')||0);sessionStorage.setItem('gb-neu',n+1)}catch{}
  if(n<3)setTimeout(()=>location.reload(),1500);document.getElementById('nm').textContent=n<3?'Neue Fassung lädt':'Bitte mit Internet neu öffnen';throw Error('Fassungen gemischt')}
{
const $=i=>document.getElementById(i),D=Math.PI/180,TAU=2*Math.PI,RANGE=90000,N=7200,PX=262144,{X,Y}=Align;
const LON=x=>x/PX*360-180,LAT=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/PX)))/D;
const store={get(k,d){try{return JSON.parse(localStorage.getItem('gb-'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('gb-'+k,JSON.stringify(v))}catch{}}};
const wait=(p,ms)=>Promise.race([p,new Promise(r=>setTimeout(r,ms,null))]);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const meters=(a,b,c,d)=>Math.hypot((a-c)*111200,(b-d)*111320*Math.cos(a*D));
const el=(t,txt)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;return e};
const BOX={x0:131,x1:139,y0:83,y1:93};                       // Kacheln mit Daten
const inBox=(x,y)=>x>=BOX.x0&&x<=BOX.x1&&y>=BOX.y0&&y<=BOX.y1,covered=(la,lo)=>inBox(X(lo)>>10,Y(la)>>10);
const OUT='Dort gibt es noch keine Daten. Abgedeckt sind die Alpen und die deutschen Mittelgebirge.';
const apple=/iP(hone|ad|od)|Macintosh/.test(navigator.userAgent),android=/Android/.test(navigator.userAgent);

// ---------- Daten: Höhenkacheln (16-Bit-PNG, 4-m-Stufen), Gipfel, Orte ----------
// Das PNG wird selbst dekodiert: Browser verrauschen Canvas-Pixel teils zum Schutz vor Tracking.
async function png16(buf){
  const dv=new DataView(buf),parts=[];let p=8,w=0,h=0;
  while(p<buf.byteLength){const n=dv.getUint32(p),t=dv.getUint32(p+4);
    if(t===0x49484452){w=dv.getUint32(p+8);h=dv.getUint32(p+12)}
    if(t===0x49444154)parts.push(new Uint8Array(buf,p+8,n));p+=12+n}
  const d=new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const s=w*2,out=new Uint16Array(w*h);let prev=new Uint8Array(s);
  for(let y=0,q=0;y<h;y++){const f=d[q++],r=d.subarray(q,q+s);q+=s;
    for(let i=0;i<s;i++){const a=i>1?r[i-2]:0,b=prev[i],c=i>1?prev[i-2]:0;
      if(f===1)r[i]+=a;else if(f===2)r[i]+=b;else if(f===3)r[i]+=(a+b)>>1;
      else if(f===4){const k=a+b-c,pa=Math.abs(k-a),pb=Math.abs(k-b),pc=Math.abs(k-c);r[i]+=pa<=pb&&pa<=pc?a:pb<=pc?b:c}}
    for(let x=0;x<w;x++)out[y*w+x]=r[2*x]<<8|r[2*x+1];prev=r}
  return out}
const tiles=new Map(),peakT=new Map();
// Geländedaten: erst aus dem Gerätespeicher, sonst laden und ablegen (offline am Berg)
async function data(u){let c=null;try{c=await caches.open('gb-geo-2');const h=await c.match(u);if(h)return h}catch{}
  let r;try{r=ok(await fetch(u))}catch(e){const h=await caches.match(u,{cacheName:'gb-geo-1'}).catch(()=>null);if(h)return h;throw e}   // ohne Netz: lieber die alte, gröbere Karte als keine
  try{await c?.put(u,r.clone())}catch(e){console.warn(e)}return r}
const ok=r=>{if(!r.ok)throw Error('HTTP '+r.status);return r};
function cached(m,k,load,max){let p=m.get(k);if(p){m.delete(k);m.set(k,p);return p}
  p=load();m.set(k,p);p.catch(()=>m.delete(k));if(m.size>max)m.delete(m.keys().next().value);return p}
const tile=(x,y)=>cached(tiles,x+'_'+y,()=>data(`geo/${x}_${y}.png`).then(r=>r.arrayBuffer()).then(png16),14);
const peakRow=y=>cached(peakT,y,()=>data(`geo/g${y}.json`).then(r=>r.json()).then(l=>{const m={};for(const p of l)(m[X(p[2])>>10]??=[]).push(p);return m}),12);
const peaksOf=(x,y)=>peakRow(y).then(m=>m[x]||[]);
let places=null;const loadPlaces=()=>places??=data('geo/orte.json').then(r=>r.json()).catch(e=>{places=null;throw e});

// ---------- Standort ----------
// src: genau (Foto, GPS, Koordinaten), grob (Suche, Karte), berge (an der Berglinie verfeinert)
const DEMO={la:47.50871,lo:11.14303,n:'Beispiel: Wank bei Garmisch',src:'demo',t:0};
function fromLink(){const m=/^#p-(\d{6,8})-(\d{5,8})$/.exec(location.hash);if(!m)return null;
  try{if(sessionStorage.getItem('gb-link')===m[0])return null;sessionStorage.setItem('gb-link',m[0])}catch{}
  const la=m[1]/1e5,lo=m[2]/1e5;return covered(la,lo)?{la,lo,n:'Standort aus Link',src:'genau',t:Date.now()}:null}
function firstPos(){const l=fromLink();if(l){store.set('ort',l);return l}
  const p=store.get('ort',null);if(p&&covered(p.la,p.lo))return p;
  const o=store.get('pos',null);if(o&&covered(o.la,o.lo)&&!/^Beispiel/.test(o.n))return{la:o.la,lo:o.lo,n:o.n,src:'grob',t:0}; // aus der ersten Version
  return DEMO}
let pos=firstPos(),scene=null,job=0;
// hold: nur ein paar Schritte weiter, die Ausrichtung bleibt gültig
function setPos(la,lo,n,src,t=Date.now(),keep=true,hold=false){pos={la,lo,n,src,t};if(keep)store.set('ort',pos);LOC.on=LOC.hide=false;abroad=null;if(hold||sky){FO.views.length=0;FO.cand=null;FO.miss=0}else loose();return build()}
addEventListener('hashchange',()=>{const l=fromLink();if(l){$('ortsheet').hidden=true;setPos(l.la,l.lo,l.n,l.src)}});
let sub='';function chip(t=sub){sub=t;const b=$('ort'),d=pos===DEMO&&!abroad,open=LOC.hide;b.textContent=open?(LOC.on?'Standort offen':'GPS wird gesucht'):abroad?'GPS-Standort':pos.n;b.classList.toggle('demo',d&&!open);b.append(el('small',open?'Zuletzt: '+pos.n:d&&scene?'Tippe hier und setz deinen Standort':sky?tOff?`Himmel um ${clock(nowMs())} Uhr`:`Himmel jetzt, ${clock(nowMs())} Uhr`:sub));measure()}

// ---------- Panorama für einen Standort ----------
// Zuerst mit der mitgelieferten Grundkarte (104 m je Bildpunkt), dann mit feinen Kacheln rund um den Standort (bis 6 m)
const BANDS=[1500,4000,8000,14000,24000,40000,62000,RANGE];
let mosaic=null;
async function groundMap(la,lo,my){ // Grundkarte und Gipfel im Umkreis
  const px=X(lo),py=Y(la),r=RANGE/(40075017*Math.cos(la*D)/PX),x0=(px-r)>>10,x1=(px+r)>>10,y0=(py-r)>>10,y1=(py+r)>>10,key=[x0,x1,y0,y1].join();
  if(mosaic?.key===key&&!mosaic.fail)return mosaic;
  const W=(x1-x0+1)*1024,H=(y1-y0+1)*1024,G=new Uint16Array(W*H),P=[],list=[];for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(inBox(x,y))list.push([x,y]);
  let done=0,fail=0;
  await Promise.all(list.map(async([x,y])=>{
    try{const[t,p]=await Promise.all([tile(x,y),peaksOf(x,y)]);if(my!==job)return;
      for(let j=0;j<1024;j++)G.set(t.subarray(j*1024,j*1024+1024),((y-y0)*1024+j)*W+(x-x0)*1024);P.push(...p)}
    catch(e){console.warn(e);fail++}
    if(my===job&&!scene?.fine)chip(`Lädt ${++done} von ${list.length} Kartenteilen`)}));
  return my===job?mosaic={key,G,W,H,x0:x0*1024,y0:y0*1024,P,fail}:null}
const marks=new WeakMap;                                     // Gipfel behalten ihr Schild, wenn das Panorama neu gerechnet wird
function mark(p,az,d,t,c){let m=marks.get(p);if(!m)marks.set(p,m={n:p[0],e:p[3],iso:p[4],d:-1});
  if(Math.abs(m.d-d)>40){m.d=d;m.w=0}m.az=az;m.alt=Math.atan(t);m.c=c;return m}
function show(o,near,first){ // o: {la,lo,ground,eye,tan,sil,wt,lines,fine}
  const vis=near.filter(p=>p.c<.004),hid=near.filter(p=>p.c>=.004&&p.c<.05&&p.d<15000&&p.iso>.6); // hid: knapp hinter dem sichtbaren Hang
  for(const p of vis)p.s=Math.log(p.iso+.15)*1.1-Math.log(p.d/1000+1.5)*.9+Math.max(-1,Math.min(1.5,p.alt/D*.12));
  vis.sort((a,b)=>b.s-a.s);const hor=Float32Array.from(o.tan,Math.atan);let mx=-9,mn=9;for(const v of hor){if(v>mx)mx=v;if(v<mn)mn=v}
  const start=!scene;scene={...o,vis,hid,hor,relief:(mx-mn)/D};if(!vis.includes(pin))pin=null;if(!vis.includes(target))target=null;AL.neu=true;
  if((start||first&&!sens)&&!photo&&!sky&&vis[0]){const b=vis.find(p=>p.d>2500)||vis[0];yaw=b.az;if(!cam)pitch=b.alt-.03}
  if(photo&&!fotoHand)alignPhoto()}
async function build(){
  const my=++job,{la,lo}=pos,keep=!!scene?.fine&&meters(la,lo,scene.la,scene.lo)<3000;           // feine Karte liegt schon bereit: ohne Zwischenstufe weiter
  if(!keep)chip('Panorama lädt');
  const M=await groundMap(la,lo,my);if(!M)return;if(!M.fail&&navigator.onLine)caches?.delete('gb-geo-1').catch(()=>{});          // neue Grundkarte ist da
  const T=Align.terrain(M.G,M.W,M.H,M.x0,M.y0),raw={G:M.G,W:M.W,H:M.H,x0:M.x0,y0:M.y0},near=[],extra={T,raw,pk:M.P.filter(p=>meters(la,lo,p[1],p[2])<46000)};let ground=T.elev(la,lo);
  for(const p of M.P){if(Math.abs(p[1]-la)>.85||Math.abs(p[2]-lo)>1.35)continue;const dl=(p[2]-lo)*D,a=p[1]*D,b=la*D;
    const h=Math.sin((a-b)/2)**2+Math.cos(a)*Math.cos(b)*Math.sin(dl/2)**2,d=12742000*Math.asin(Math.sqrt(h));
    if(d<130)ground=Math.max(ground,p[3]);
    if(d<120||d>RANGE)continue;
    near.push([p,(Math.atan2(Math.sin(dl)*Math.cos(a),Math.cos(b)*Math.sin(a)-Math.sin(b)*Math.cos(a)*Math.cos(dl))+TAU)%TAU,d])}
  const text=(g,n,x)=>chip(`${Math.round(g)} m Höhe, ${n} Gipfel sichtbar`+(M.fail?', Daten unvollständig':x));
  const rough=()=>{const eye=ground+2,sil=T.bands(la,lo,eye,N,BANDS),tan=new Float32Array(N).fill(-6),wt=new Float32Array(N).fill(1),l=[];
    for(const[p,az,d]of near)if(d>250){const t=(p[3]-eye-T.drop(d))/d;l.push(mark(p,az,d,t,T.cover(la,lo,eye,az,d,t)))}
    sil.forEach((s,b)=>{for(let i=0;i<N;i++){const t=s[i]=Math.tan(s[i]);if(t>tan[i]){tan[i]=t;wt[i]=b?1:.35}}});                // ganz nahe Hänge trifft die Grundkarte schlecht
    show({la,lo,ground,eye,sil,tan,wt,lines:[],fine:false,...extra},l,true)};
  if(!keep){rough();text(ground,scene.vis.length,', feine Karte lädt')}
  if(M.fail)say('Einige Kartenteile konnten nicht geladen werden. Prüfe die Verbindung.',[['Erneut laden',build]]);
  if(pos===DEMO)return text(ground,scene.vis.length,'');       // Beispielort: keine Daten dafür laden
  let got=false;
  try{await fine({la,lo,raw,peaks:Float64Array.from(near.flatMap(([p])=>[p[1],p[2],p[3]]))},r=>{if(my!==job)return;got=true;
      const wt=Float32Array.from(r.dist,d=>Math.max(0,Math.min(1,(d-200)/500))),l=near.map(([p,,d0],i)=>{const m=mark(p,r.peaks[4*i],d0,r.peaks[4*i+2],r.peaks[4*i+3]);return m});
      show({la,lo,ground:r.ground,eye:r.eye,sil:r.sil,tan:r.tan,dist:r.dist,wt,lines:r.lines,fine:true,miss:r.miss,...extra},l,false);text(r.ground,scene.vis.length,r.miss?', feine Karte lückenhaft':r.step<r.of?', wird verfeinert':'')})}
  catch(e){console.warn(e)}
  if(my!==job)return;
  if(!got&&keep)rough();
  if(!got)text(ground,scene.vis.length,', nur grobe Karte');
  clearTimeout(again);if(!got||scene.miss)again=setTimeout(()=>{if(my===job)build()},got?90000:25000)}                // später noch einmal versuchen
let again=0;addEventListener('online',()=>{if(scene&&(!scene.fine||scene.miss)){clearTimeout(again);again=setTimeout(build,1500)}});
// Rechnet in einem Worker, damit das Kamerabild flüssig bleibt
let fw=null,fid=0,fbase=null;const jobs=new Map;
function crew(){if(fw)return fw;fw=new Worker('gelaende.js');fw.onmessage=e=>jobs.get(e.data.id)?.(e.data);fw.onerror=e=>{e.preventDefault?.();for(const f of jobs.values())f({err:'Worker'});fw?.terminate();fw=null;fbase=null};return fw}
function fine({la,lo,raw,peaks},got){return new Promise((ok,no)=>{const w=crew(),id=++fid,end=(f,v)=>{jobs.delete(id);f(v)};
  jobs.set(id,m=>{if(m.err)end(no,Error(m.err));else if(m.end)end(ok);else got(m)});
  const base=fbase===raw.G?null:raw;fbase=raw.G;w.postMessage({id,la,lo,base,peaks});setTimeout(()=>jobs.has(id)&&end(no,Error('Zeit')),90000)})}
function saveFine(la,lo,tick){return new Promise(ok=>{const id=++fid;jobs.set(id,m=>{if(m.err||m.done){jobs.delete(id);ok(m.err?99:m.bad)}else tick(m.saved,m.n)});crew().postMessage({id,save:true,la,lo})})}

// ---------- Blickrichtung ----------
// So viele Sekunden hinkt das Kamerabild den Sensoren nach. An einer iPhone-Aufnahme gemessen: Mit 0,06 s kamen Linie und Schilder
// 0,05 s zu spät, bei Drehung, Neigung und Kippen gleich. Sensoren in Android rauschen mehr und werden geglättet
const LATE=apple?.01:.06;
let yaw=Math.PI,pitch=0,roll=0,offYaw=0,offPitch=0,offRoll=0,panFov=62,zoom=1;
const FOV0=apple?76:android?67:66;let fov=store.get('fov2',FOV0),fovFoto=70;  // Bildwinkel der langen Seite; iPhone-Hauptkamera im Browser: 73 bis 77 Grad gemessen, die App misst selbst nach
let cam=false,photo=false,sens=false,frozen=false,view=null;
let sky=false,live=false,abroad=null,tOff=0;                   // Sternmodus: an, Sensoren laufen dafür, Standort außerhalb der Bergdaten, Minuten ab jetzt
let raw=null,sm=null,om=0,tE=0,t0S=0,hist=[],turn=null,turnV=0,nTurn=0,haveDir=false,lt=0;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],norm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const d2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
const rotZ=(v,a)=>{const s=Math.sin(a),c=Math.cos(a);return[v[0]*c+v[1]*s,-v[0]*s+v[1]*c,v[2]]}; // dreht den Azimut um +a
const decl=()=>{const lo=(abroad||pos).lo;return lo>-12&&lo<32?(2.83+(lo-5)*.213)*D:0}; // magnetische Missweisung, Europa Ende 2026
function basis(al,be,ga){ // Geräteachsen in Ost/Nord/Oben, W3C-Reihenfolge Z-X'-Y''
  const cA=Math.cos(al),sA=Math.sin(al),cB=Math.cos(be),sB=Math.sin(be),cG=Math.cos(ga),sG=Math.sin(ga);
  return{x:[cA*cG-sA*sB*sG,sA*cG+cA*sB*sG,-cB*sG],y:[-sA*cB,cA*cB,sB],z:[cA*sG+sA*sB*cG,sA*sG-cA*sB*cG,cB*cG]}}
function setTurn(t){if(AL.ok||AL.hand)offYaw=wrap(offYaw+(turn??t)-t);turn=t}
function onOri(e){
  if(e.alpha==null||e.beta==null)return;
  const ios=typeof e.webkitCompassHeading==='number'&&e.webkitCompassHeading>=0,abs=e.type==='deviceorientationabsolute'||e.absolute===true;
  if(!ios&&!abs&&haveDir)return;                              // es gibt schon eine Quelle mit Himmelsrichtung
  if(abs&&!ios&&!haveDir){haveDir=true;raw=sm=null;hist=[];AL.views=[];turn=decl()}
  const now=e.timeStamp>0?e.timeStamp:performance.now(),dt=Math.min(.2,Math.max(.004,(now-tE)/1000)),b=basis(e.alpha*D,e.beta*D,e.gamma*D);t0S||=now;
  const a=(typeof window.orientation==='number'?window.orientation:screen.orientation?.angle??0)*D,c=Math.cos(a),s=Math.sin(a);
  const r=b.x.map((v,i)=>c*v-s*b.y[i]),u=b.x.map((v,i)=>s*v+c*b.y[i]),f=cross(u,r);
  if(raw&&now-tE<300){const w=Math.sqrt((d2(r,raw.r)+d2(u,raw.u)+d2(f,raw.f))/2)/dt/D;om+=(w-om)*(1-Math.exp(-dt/.12))}
  raw={r,u,f};tE=now;hist.push({t:now,r,u,f});if(hist.length>40)hist.shift();
  if(ios){needle=true;const q=e.webkitCompassAccuracy;if(q!=null)kAcc+=((q<0?90:q)-kAcc)*.02; // iOS liefert den Kompass getrennt von der Lage. Beim Drehen hinkt er nach, deshalb nur in Ruhe nachführen
    const hx=b.y[0]-b.z[0],hy=b.y[1]-b.z[1];
    if(Math.abs(b.x[2])<(sky&&haveDir?.15:.35)&&Math.hypot(hx,hy)>.4&&b.z[2]>-.55){const t=e.webkitCompassHeading*D-Math.atan2(hx,hy)+decl();
      if(!haveDir){haveDir=true;nTurn=1;setTurn(t)}
      else if(AL.ok);                                         // an den Bergen ausgerichtet: der Kompass stört nur noch
      else if(nTurn<25){if(om<60)setTurn(turn+wrap(t-turn)/++nTurn)}
      else if(om<12)setTurn(turn+wrap(t-turn)*(1-Math.exp(-dt/2)))}
    if(!haveDir&&now-t0S>1500)turn??=0}
  else if(!abs)turn??=0;
  if(turn!=null)sens=true}
function poseAt(t){ // Lage zum Zeitpunkt t, zwischen zwei Messungen gemittelt
  const n=hist.length;if(n<2||t>=hist[n-1].t)return hist[n-1];let i=n-2;while(i>0&&hist[i].t>t)i--;const a=hist[i],b=hist[i+1],q=Math.max(0,Math.min(1,(t-a.t)/(b.t-a.t||1)));
  const f=norm(a.f.map((v,j)=>v+(b.f[j]-v)*q)),r0=a.r.map((v,j)=>v+(b.r[j]-v)*q),k=dot(r0,f),r=norm(r0.map((v,j)=>v-f[j]*k));return{t,r,u:cross(r,f),f}}
function updateView(t){
  const dt=Math.min(.1,Math.max(0,(t-lt)/1000));lt=t;
  if(sens&&raw){
    if(!frozen||!sm){ // schnell beim Schwenken, ruhig beim Zielen
      sm??={r:raw.r,u:raw.u};const k=1-Math.exp(-dt/(apple?LATE:Math.max(LATE,1/(TAU*(.7+.22*om)))));
      const u=norm(sm.u.map((v,i)=>v+(raw.u[i]-v)*k));let r=sm.r.map((v,i)=>v+(raw.r[i]-v)*k);const q=dot(r,u);sm={r:norm(r.map((v,i)=>v-u[i]*q)),u};turnV=turn}
    if(FO.ok&&!AL.off){const q=1-Math.exp(-dt/.12);offYaw+=wrap(FO.yaw-turnV-offYaw)*q;offPitch+=(FO.pitch-offPitch)*q;offRoll+=(FO.roll-offRoll)*q}
    const R=rotZ(sm.r,turnV+offYaw),U=rotZ(sm.u,turnV+offYaw),F=cross(U,R),c=Math.cos(offPitch),s=Math.sin(offPitch),a=Math.cos(offRoll),b=Math.sin(offRoll),V=U.map((v,i)=>v*c-F[i]*s);
    view={r:R.map((v,i)=>v*a+V[i]*b),u:V.map((v,i)=>v*a-R[i]*b),f:F.map((v,i)=>v*c+U[i]*s)};
    yaw=Math.atan2(view.f[0],view.f[1]);pitch=Math.asin(Math.max(-1,Math.min(1,view.f[2])))
  }else view=Align.camera(yaw,pitch,photo?roll:0)}

// ---------- Automatisch an der Berglinie ausrichten ----------
// FO (Align.follower) legt die berechnete Kammlinie auf die Kanten im Kamerabild und führt sie in jedem Bild nach.
// AL.views/solve arbeiten mit der Himmelskante und prüfen nur noch den Standort, wenn es kein GPS gibt.
const FO=Align.follower(),AL={views:[],neu:false,ok:false,hand:false,off:false,busy:false,wrong:0,tried:null,seen:-1e9,tDrag:0,res:null,fovN:0,tFov:0,bad:0};
const loose=()=>{AL.ok=AL.hand=AL.off=false;AL.wrong=0;FO.reset();offYaw=offPitch=offRoll=0;status()};
const seed=(y,p)=>{FO.reset();FO.ok=AL.ok=true;FO.yaw=wrap(y);FO.pitch=p};
// Bild klein rechnen: erst grob über den Browser, dann n x n mitteln. Das dämpft Rauschen in allen Browsern gleich
const c1=el('canvas'),g1=c1.getContext('2d',{willReadFrequently:true});
function grab(src,w0,h0,L=228,n=3){const s=L/Math.max(w0,h0),w=Math.round(w0*s),h=Math.round(h0*s),Wn=n*w,q=1/(n*n);
  if(c1.width!==Wn||c1.height!==n*h){c1.width=Wn;c1.height=n*h}
  g1.imageSmoothingQuality='high';g1.drawImage(src,0,0,Wn,n*h);const a=g1.getImageData(0,0,Wn,n*h).data,px=new Uint8ClampedArray(w*h*4);
  for(let y=0,o=0;y<h;y++)for(let x=0;x<w;x++,o+=4){let r=0,g=0,b=0;for(let j=0;j<n;j++)for(let i=0,p=4*((n*y+j)*Wn+n*x);i<n;i++,p+=4){r+=a[p];g+=a[p+1];b+=a[p+2]}
    px[o]=r*q;px[o+1]=g*q;px[o+2]=b*q;px[o+3]=255}
  return{w,h,px}}
const flen=(w,h)=>Math.max(w,h)/2/Math.tan(fov*D/2);
function sample(){
  if(!cam||!sens||!raw||frozen||!scene||pos===DEMO||sky&&hs?.sun<-9||document.hidden||AL.off||AL.busy||om>(LOC.on?50:45)||!$('ortsheet').hidden)return;
  const v=$('cam');if(!v.videoWidth||v.paused)return;const t=performance.now(),q=poseAt(Math.min(t,tE+30)-LATE*1000);
  try{
    if(LOC.on||pos.src==='grob')skyView(grab(v,v.videoWidth,v.videoHeight),q,t);
    if(LOC.hide||far())return;
    const im=grab(v,v.videoWidth,v.videoHeight,456,2);
    for(const w of FO.views)w.F=flen(im.w,im.h);
    FO.see({r:q.r,u:q.u,f:q.f,F:flen(im.w,im.h),cx:im.w/2,cy:im.h/2,e:Align.edges(im.px,im.w,im.h),om,t},{tan:scene.tan,w:scene.wt},AL.hand?turn+offYaw:haveDir?turn:null,{range:AL.hand?6:0});
    if(FO.k!==1){fov=2*Math.atan(Math.tan(fov*D/2)/FO.k)/D;FO.k=1;AL.fovN=0;AL.tFov=0}
    if(FO.ok)AL.seen=t;if(AL.ok!==FO.ok){AL.ok=FO.ok;status()}
    // Bildwinkel nachmessen, bis er sich nicht mehr ändert
    if(FO.ok&&!AL.hand&&t-AL.tFov>(AL.fovN>3?20000:2500)){AL.tFov=t;const z=FO.zoom({tan:scene.tan,w:scene.wt});if(z){const f=2*Math.atan(Math.tan(fov*D/2)/z.k)/D;if(f>50&&f<95){AL.fovN=Math.abs(f-fov)<.5?AL.fovN+1:0;fov+=(f-fov)*.5;store.set('fov2',+fov.toFixed(2))}}}
    AL.bad=0;
  }catch(e){console.warn(e);if(++AL.bad>8){AL.off=true;status()}}}                 // einzelne Aussetzer der Kamera verzeihen
const far=()=>meters(scene.la,scene.lo,pos.la,pos.lo)>250;    // Panorama gehört noch zum vorigen Standort
function skyView(im,q,t){
  const az=Math.atan2(q.f[0],q.f[1]),al=Math.asin(q.f[2]);
  if(Math.abs(al)<.8)for(let i=-2;i<=2;i++)LOC.seen[(Math.floor((az+turn)/TAU*36+.5+i*.8)%36+36)%36]=t; // diese Richtungen sind angeschaut
  const s=Align.skyline(im.px,im.w,im.h);let c=0;for(const y of s)if(y>=0)c++;if(c<im.w*.1)return;
  const key=Math.round(az/D/3)+'_'+Math.round(al/D/4),i=AL.views.findIndex(o=>o.key===key);
  if(i>=0){if(AL.views[i].om+6<om&&t-AL.views[i].t<8000)return;AL.views.splice(i,1)}
  AL.views.push({r:q.r,u:q.u,f:q.f,s,w:im.w,h:im.h,cx:im.w/2,cy:im.h/2,t,az,al,om,key,q:1/(1+(om/10)**2)});if(AL.views.length>60)AL.views.shift();AL.neu=true}
const setF=l=>{for(const v of l)v.F=flen(v.w,v.h);return l};
function solve(){
  if(sky||!(LOC.on||pos.src==='grob')||!AL.neu||!cam||!sens||!scene||AL.off||AL.busy||pos===DEMO)return;AL.neu=false;
  const now=performance.now();AL.views=AL.views.filter(v=>now-v.t<LOC_AGE);const vs=setF(AL.views),step=vs.length>30?3:vs.length>14?2:1;
  const r=AL.res=Align.fit(vs,scene.hor,{...(FO.ok?{yaw0:FO.yaw,range:5,sYaw:4}:haveDir?{yaw0:turn,range:22}:{yaw0:0,range:180,sYaw:1e9}),step});
  if(Align.good(r)){AL.wrong=0;
    if(LOC.on&&r.seen>=45&&r.score>.25){LOC.on=LOC.hide=false;say()} // Standort an den Bergen bestätigt
    if(!LOC.on&&r.seen>=35&&now-LOC.kept>20000){LOC.kept=now;pos.t=Date.now();store.set('ort',pos)}
    status();
    if(pos.src==='grob'&&r.seen>=55)refine(700,r.seen)
  }else if(r&&r.seen>=45&&!AL.hand&&!FO.ok&&haveDir&&(r.score<.05||r.hit<.3)&&++AL.wrong>=3){AL.wrong=0;if(!LOC.on&&LOC.mute!==pos&&scene.relief>4)begin(`Die Berge passen nicht zu „${pos.n}“. Dreh dich langsam im Kreis, ich suche deinen Standort.`,'Doch, stimmt')}}
// Standort verschieben, bis die gesehene Berglinie passt
async function refine(R,seen){
  if(AL.busy||AL.views.length<4||AL.tried?.pos===pos&&(AL.tried.n>3||seen<AL.tried.seen+20))return; // erst nach deutlich mehr Rundblick erneut
  AL.tried={pos,seen,n:AL.tried?.pos===pos?AL.tried.n+1:1};AL.busy=true;status();
  const T=scene.T,p0=pos,vs=setF(AL.views.slice()),cl=Math.cos(p0.la*D),o={yaw0:FO.ok?FO.yaw:turn,range:FO.ok?6:16,step:3};let t0=performance.now();
  const rest=async()=>{if(performance.now()-t0>12){await new Promise(r=>setTimeout(r,6));t0=performance.now()}return pos===p0&&cam};
  const ev=(la,lo,n,st)=>{const r=Align.fit(vs,T.horizon(la,lo,T.elev(la,lo)+2,n,30000,st),o);return{la,lo,r,s:r?r.score:-9}};
  try{
    const now=ev(p0.la,p0.lo,1080,.013),L=[],st=170,k=Math.ceil(R/st);let best=null;
    for(let i=-k;i<=k;i++)for(let j=-k;j<=k;j++){if(Math.hypot(i,j)*st>R)continue;if(!await rest())return;L.push(ev(p0.la+i*st/111200,p0.lo+j*st/111320/cl,480,.02))}
    L.sort((a,b)=>b.s-a.s);
    for(const c of L.slice(0,5))for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){if(!await rest())return;const e=ev(c.la+i*60/111200,c.lo+j*60/111320/cl,1080,.013);if(!best||e.s>best.s)best=e}
    const d=meters(best.la,best.lo,p0.la,p0.lo),n=p0.n.replace(/ \(angepasst\)$/,'');
    if(Align.good(best.r)&&best.s>.35&&d>80&&best.s>now.s+.08&&best.s>now.s*1.25){ // streng: lieber nicht verschieben als falsch
      AL.busy=false;const q=setPos(best.la,best.lo,n+' (angepasst)','berge',p0.t);
      seed(best.r.yaw,best.r.pitch);await q;
      say(`Standort um ${Math.round(d/10)*10} m angepasst, damit die Berglinie passt.`,[],6000)}
  }finally{AL.busy=false;status()}}

// ---------- Standort automatisch bestimmen ----------
// Ohne GPS: einmal im Kreis drehen und die Silhouette mit dem Gelände im Umkreis von 30 km vergleichen
const LOC_AGE=120000,FULL=.85,LOC={on:false,hide:false,want:false,run:false,far:false,seen:new Float64Array(36).fill(-1e9),last:0,kept:0,mute:null};
const around=()=>{const t=performance.now()-LOC_AGE;return LOC.seen.reduce((a,v)=>a+(v>t),0)/36}; // Anteil des Rundblicks
function begin(txt,stay){LOC.on=LOC.hide=true;LOC.last=0;pin=target=null;status();
  say(txt,[[stay,()=>{LOC.on=LOC.hide=false;LOC.mute=pos;pos.t=Date.now();store.set('ort',pos);status()},1],['Selbst setzen',()=>openMap(false)]])}
const ask=()=>scene.relief<4?say(`Stehst du noch hier: ${pos.n}?`,[['Ja',()=>{pos.t=Date.now();store.set('ort',pos)}],['Neuer Standort',()=>openMap(false)]]):begin('Dreh dich einmal langsam im Kreis, dann finde ich deinen Standort.',`Noch hier: ${pos.n}`);
let wk=null,wid=0;
const pause=(()=>{let t0=0;return async()=>{if(performance.now()-t0>12){await new Promise(r=>setTimeout(r,6));t0=performance.now()}return cam&&LOC.on}})();
function find(a){return new Promise((ok,no)=>{const here=()=>{wk=false;ok(Align.locate(a,pause))}; // ohne Worker im Hauptprogramm, häppchenweise
  if(wk===false)return here();
  try{wk??=new Worker('align.js')}catch{return here()}
  const id=++wid;setTimeout(()=>no(Error('Zeit')),60000);wk.onerror=e=>{e.preventDefault?.();wk.terminate();here()};wk.onmessage=e=>{if(e.data.id===id)e.data.err?no(Error(e.data.err)):ok(e.data.list)};
  try{wk.postMessage({id,...a})}catch{here()}})}
const sure=(l,full)=>!!l[0]&&l[0].s>.26&&l[0].s-(l[1]?.s??0)>(full?.05:.08); // Abstand zum zweitbesten Ort, an simulierten Orten geeicht
async function seek(){
  const see=around();if(LOC.run||AL.busy||see<.42||AL.views.length<5||see<LOC.last+.14&&!(see>=FULL&&LOC.last<FULL))return;
  LOC.run=true;LOC.last=see;const p0=pos,full=see>=FULL;let l=[];
  for(const R of full?[30000,60000]:[30000]){                 // voller Rundblick ohne Treffer: weiter weg suchen
    LOC.far=R>30000;status();
    try{l=await find({...scene.raw,views:setF(AL.views.slice()).map(v=>({r:v.r,u:v.u,f:v.f,F:v.F,cx:v.cx,cy:v.cy,s:v.s,q:1/(1+(v.om/20)**2)})),turn,la:p0.la,lo:p0.lo,R,st:R>30000?300:250,peaks:R>30000?[]:scene.pk.map(p=>[p[1],p[2],p[3]])})}catch(e){console.warn(e);l=[]}
    if(!cam||!LOC.on||pos!==p0||sure(l,full))break}
  LOC.run=LOC.far=false;LOC.list=l;if(!cam||!LOC.on||pos!==p0)return status();
  if(sure(l,full))return take(l[0]);
  status();if(!full)return;                                   // erst den ganzen Rundblick abwarten
  await loadPlaces().then(l=>ortL=l).catch(()=>{});if(!LOC.on||pos!==p0)return;
  const c=l.filter(q=>q.s>.18&&q.s>l[0].s-.1).slice(0,3),other=['Ort eingeben',()=>openMap(false)];
  if(c.length)say(`Nicht eindeutig. Stehst du hier?`,[...c.map(q=>[nameOf(q),()=>take(q),1]),other]);
  else say(`Im Umkreis von 60 km um ${p0.n} passt nichts. Bist du weiter weg, oder verdecken Häuser und Bäume die Berge?`,[other,['Nochmal drehen',()=>{LOC.seen.fill(-1e9);AL.views=[];LOC.last=0}]])}
async function take(q){
  LOC.on=false;status();await loadPlaces().then(l=>ortL=l).catch(()=>{});const n=nameOf(q),p=setPos(q.la,q.lo,n,'berge');say();seed(q.yaw,q.pitch);status();await p;
  say(`Standort gefunden: ${n}, ${Math.round(scene.ground)} m.`,[['Passt',()=>{}],['Stimmt nicht',()=>openMap(false)]],9000)}
function nameOf(q){let b=null,bd=q.e?60:140;for(const p of scene.pk){const d=meters(q.la,q.lo,p[1],p[2]);if(d<bd){bd=d;b=p}}if(b)return b[0];
  const n=placeName(q.la,q.lo);if(!/^\d/.test(n))return n;bd=4000;for(const p of scene.pk){const d=meters(q.la,q.lo,p[1],p[2])-Math.min(4,p[4])*400;if(d<bd){bd=d;b=p}}return b?'Nähe '+b[0]:n}
setInterval(sample,200);setInterval(solve,650);setInterval(()=>LOC.on&&scene&&sens&&seek(),700);
let stT=0;
let was=false;
function status(){if(was!==LOC.hide){was=LOC.hide;chip()}if(sky)return skyStatus();const s=$('stat'),on=cam&&sens&&pos!==DEMO,ok=on&&AL.ok&&!AL.busy&&!LOC.on;clearTimeout(stT);
  const t=!on?'':LOC.on?(LOC.run?(LOC.far?'Suche weiter weg':'Vergleiche mit dem Gelände'):om>50?'Langsamer drehen':`Rundblick ${Math.round(around()*100)} %`):AL.busy?'Gleiche Berglinie ab':AL.off||AL.hand&&!AL.ok?'Von Hand ausgerichtet':AL.ok?'An den Bergen ausgerichtet':'Langsam über die Berge schwenken';
  s.hidden=!t;s.textContent=t;s.classList.toggle('ok',ok);
  if(ok)stT=setTimeout(()=>{s.textContent='Ausgerichtet';measure()},3500);else if(on&&LOC.on)stT=setTimeout(status,300);measure()}

// ---------- Zeichnen ----------
const cv=$('c'),g=cv.getContext('2d');let W=0,H=0,dpr=1,uiTop=80;
function measure(){uiTop=$('top').getBoundingClientRect().bottom+8}
function size(){dpr=Math.min(2.5,devicePixelRatio||1);W=cv.clientWidth||innerWidth;H=cv.clientHeight||innerHeight;cv.width=W*dpr;cv.height=H*dpr;measure();if(!$('ortsheet').hidden)drawMap()}
addEventListener('resize',size);
function focal(){
  if(cam&&$('cam').videoWidth){const w=$('cam').videoWidth,h=$('cam').videoHeight;return Math.max(W/w,H/h)*Math.max(w,h)/2/Math.tan(fov*D/2)*zoom}
  if(photo){const w=$('foto').naturalWidth,h=$('foto').naturalHeight;return Math.min(W/w,H/h)*Math.max(w,h)/2/Math.tan(fovFoto*D/2)*zoom}
  return Math.max(W,H*.75)/2/Math.tan(panFov*D/2)}
function setZoom(z){zoom=Math.max(1,Math.min(8,z));if(zoom<1.04)zoom=1;$('cam').style.transform=$('foto').style.transform=zoom>1?`scale(${zoom})`:'';
  $('z').hidden=zoom===1;$('z').textContent=zoom.toFixed(1).replace('.',',')+'×'}
$('z').onclick=()=>setZoom(1);
let F=500;
const proj=(az,alt)=>{const c=Math.cos(alt),v=[Math.sin(az)*c,Math.cos(az)*c,Math.sin(alt)],z=dot(v,view.f);
  return z<.12?null:[W/2+F*dot(v,view.r)/z,H/2-F*dot(v,view.u)/z]};
const FAR=['#1f3a34','#2f5148','#45685f','#5d7f7c','#7896a0','#93adbf','#adc4d6','#c3d6e4'];
const SN=new Float32Array(N),CS=new Float32Array(N);for(let i=0;i<N;i++){SN[i]=Math.sin(i/N*TAU);CS[i]=Math.cos(i/N*TAU)}
const half=()=>Math.min(N/2-1,Math.ceil(Math.atan(Math.hypot(W,H)/2/F)*1.25/TAU*N)+8);          // sichtbarer Ausschnitt in Schritten
function ridge(a){const pts=[],mid=Math.round(yaw/TAU*N),h=half(),st=F<650&&!cam&&!photo?2:1,{r,u,f}=view;
  for(let i=mid-h;i<=mid+h;i+=st){const k=((i%N)+N)%N,s=SN[k],c=CS[k],t=a[k],z=s*f[0]+c*f[1]+t*f[2];if(z>.12*Math.hypot(1,t))pts.push([W/2+F*(s*r[0]+c*r[1]+t*r[2])/z,H/2-F*(s*u[0]+c*u[1]+t*u[2])/z])}return pts}
// Linie aus Tangenswerten t ab Richtung a0 an den Pfad hängen; use(k) lässt Stücke aus
function trail(t,o,a0,n,use){const{r,u,f}=view;let on=false;
  for(let i=0;i<n;i++){const k=((a0+i)%N+N)%N,s=SN[k],c=CS[k],h=t[o<0?k:o+i],z=s*f[0]+c*f[1]+h*f[2];if(z<.15||use&&!use(k)){on=false;continue}
    const x=W/2+F*(s*r[0]+c*r[1]+h*r[2])/z,y=H/2-F*(s*u[0]+c*u[1]+h*u[2])/z;if(x<-40||x>W+40||y<-60||y>H+60){on=false;continue}
    if(on)g.lineTo(x,y);else g.moveTo(x,y);on=true}}
function ink(w,color,halo){g.lineJoin='round';g.lineCap='round';if(halo){g.lineWidth=w+2.2;g.strokeStyle=halo;g.stroke()}g.lineWidth=w;g.strokeStyle=color;g.stroke()}
function lines(){
  const mid=Math.round(yaw/TAU*N),h=half(),d=scene.dist;
  // Grate vor dem Hauptkamm: dünn, je nach Tiefensprung kräftiger
  for(const strong of[false,true]){g.beginPath();for(const l of scene.lines){if(l[1]>.5!==strong||l[2]<250)continue;const n=l.length-3;let e=((l[0]+n/2-mid)%N+N)%N;if(e>N/2)e=N-e;if(e>h+n/2)continue;trail(l,3,l[0],n)}
    ink(strong?1.4:1.1,strong?'rgba(255,210,31,.72)':'rgba(255,210,31,.5)','rgba(0,0,0,.16)')}
  if(d){g.beginPath();trail(scene.tan,-1,mid-h,2*h+1,k=>d[k]<=250);ink(1.4,'rgba(255,210,31,.45)')}                            // Hang direkt vor den Füßen: nur angedeutet
  g.beginPath();trail(scene.tan,-1,mid-h,2*h+1,d?k=>d[k]>250:null);ink(2.2,'#ffd21f','rgba(0,0,0,.35)')}
const path=p=>{g.beginPath();p.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]))};
const FONT='"Barlow Semi Condensed","Arial Narrow",sans-serif';
let pin=null,target=null,boxes=[];
const km=d=>d<10000?(d/1000).toFixed(1).replace('.',','):Math.round(d/1000)+'';
const DIR=['N','NO','O','SO','S','SW','W','NW'],dir=a=>DIR[Math.round(((a/D)%360+360)%360/45)%8];
function draw(t){
  requestAnimationFrame(draw);
  if(!$('ortsheet').hidden||!$('hilfe').hidden||!$('finde').hidden)return;
  updateView(t);F=focal();g.setTransform(dpr,0,0,dpr,0,0);if(sky)return night(t);
  const real=cam||photo;
  if(real)g.clearRect(0,0,W,H);
  else{const h=proj(yaw,0),y=h?h[1]:H/2,s=g.createLinearGradient(0,y-H*.75,0,y);s.addColorStop(0,'#2f79bd');s.addColorStop(1,'#d9e9f3');g.fillStyle=s;g.fillRect(0,0,W,H)}
  if(!scene)return;
  if(real&&pos===DEMO&&!LOC.hide){boxes=[];if(card!=='demo'){card='demo';$('nm').textContent='Standort fehlt';$('inf').textContent=''}return} // Beispieldaten nie über echte Bilder legen
  if(real&&(LOC.hide||far())){compass();boxes=[];const k=LOC.hide?(LOC.on?'Standort wird gesucht':'GPS wird gesucht'):'Panorama wird berechnet';if(card!==k){card=k;$('nm').textContent=k;$('inf').textContent=''}return} // keine Namen, solange der Ort nicht stimmt
  if(real)lines()
  else for(let b=BANDS.length-1;b>=0;b--){const p=ridge(scene.sil[b]);if(p.length<2)continue;
    const down=H*3;path(p);const sx=view.r[2],sy=view.u[2],l=Math.hypot(sx,sy)||1; // Richtung "unten" auf dem Bildschirm
    const ux=-sx/l*down,uy=sy/l*down,a=p[0],z=p[p.length-1];g.lineTo(z[0]+ux,z[1]+uy);g.lineTo(a[0]+ux,a[1]+uy);g.closePath();
    g.fillStyle=FAR[b];g.fill();path(p);g.lineWidth=1;g.strokeStyle='rgba(255,255,255,.35)';g.stroke()}
  compass();labels()}
function compass(){
  const y=H-($('bot').offsetHeight||130)-8;g.textAlign='center';g.textBaseline='alphabetic';
  g.fillStyle='rgba(17,17,17,.62)';g.fillRect(0,y-24,W,26);
  if(LOC.on){const now=performance.now()-LOC_AGE;g.fillStyle='#48d16a';for(let i=0;i<36;i++)if(LOC.seen[i]>now){const e=wrap((i-.5)*10*D-yaw),f=wrap((i+.5)*10*D-yaw);if(Math.abs(e)<1.2&&Math.abs(f)<1.2){const x=W/2+F*Math.tan(e);g.fillRect(x,y-28,F*Math.tan(f)-F*Math.tan(e)+.5,4)}}} // schon angeschaut
  const st=F>2600?1:5,c=Math.round(yaw/D/st)*st;
  for(let d=c-60;d<=c+60;d+=st){const e=d*D-yaw,x=W/2+F*Math.tan(e);if(Math.abs(e)>1.2||x<-20||x>W+20)continue;
    const n=((d%360)+360)%360;g.fillStyle='#fff';
    if(n%45===0){g.font='700 17px '+FONT;g.fillText(DIR[n/45],x,y-5)}
    else if(n%(st*3)===0){g.font='500 13px '+FONT;g.fillText(n+'°',x,y-6)}
    else g.fillRect(x-.5,y-12,1,6)}
  g.fillStyle='#ffd21f';g.beginPath();g.moveTo(W/2-6,y-30);g.lineTo(W/2+6,y-30);g.lineTo(W/2,y-22);g.fill()}
function labels(){
  const low=H-($('bot').offsetHeight||130)-40,topY=uiTop,max=Math.max(7,Math.min(18,W/48|0)),cand=[],h=40;
  for(const p of scene.vis){let q=Math.abs(p.az-yaw)%TAU;if(q>Math.PI)q=TAU-q;if(q>1.3){p.on=false;continue}
    const s=proj(p.az,p.alt);if(!s||s[0]<4||s[0]>W-4||s[1]<20||s[1]>low+20){p.on=false;continue}
    p.x=s[0];p.y=s[1];cand.push(p)}
  // Gipfel, auf den man zielt: vor allem die Richtung zählt
  let best=null,bd=W*.24;
  for(const p of cand){const d=Math.hypot(p.x-W/2,(p.y-(topY+low)/2)*.2)-p.s*6-(p===target?14:0);if(d<bd){bd=d;best=p}}
  target=pin&&cand.includes(pin)?pin:best;
  const pr=p=>p===target?99:p.s+(p.on?.7:0);cand.sort((a,b)=>pr(b)-pr(a));
  boxes=[];
  for(const p of cand){
    if(boxes.length>=max){p.on=false;continue}
    if(!p.w){g.font='700 17px '+FONT;const a=g.measureText(p.n).width;g.font='500 14px '+FONT;p.sub=`${p.e.toLocaleString('de')} m · ${km(p.d)} km`;p.w=Math.max(a,g.measureText(p.sub).width)+16}
    const x=Math.max(4,Math.min(W-p.w-4,p.x-p.w/2)),up=Math.min(low-h,p.y-34-h),dn=Math.max(topY,p.y+24);let hit=false;
    // Reihen 0..7 über dem Gipfel, -1..-6 darunter (wenn oben kein Platz ist)
    for(const r of p.on&&p.row!=null?[p.row,0,1,2,3,4,5,6,7,-1,-2,-3,-4,-5,-6]:[0,1,2,3,4,5,6,7,-1,-2,-3,-4,-5,-6]){const y=r>=0?up-r*(h+5):dn+(-1-r)*(h+5);
      if(y<topY||y>low-h||boxes.some(b=>x<b.x+b.w+4&&x+p.w+4>b.x&&y<b.y+h+3&&y+h+3>b.y))continue;
      p.row=r;boxes.push({x,y,w:p.w,h,p});hit=true;break}
    p.on=hit}
  for(const{x,y,w,p}of boxes){const lx=Math.max(x+6,Math.min(x+w-6,p.x)),ly=y>p.y?y:y+h;g.lineWidth=3.5;g.strokeStyle='rgba(0,0,0,.45)';g.beginPath();g.moveTo(lx,ly);g.lineTo(p.x,p.y);g.stroke();g.lineWidth=1.5;g.strokeStyle='#ffd21f';g.stroke();
    g.fillStyle=p===target?'#d5001c':'#111';g.beginPath();g.arc(p.x,p.y,p===target?5:3.5,0,7);g.fill();g.lineWidth=1.5;g.strokeStyle='#fff';g.stroke()}
  g.textAlign='left';g.textBaseline='alphabetic';
  for(const{x,y,w,p}of boxes){const T=p===target;g.fillStyle='rgba(0,0,0,.3)';g.fillRect(x+1,y+2,w,h);g.fillStyle=T?'#d5001c':'#ffd21f';g.fillRect(x,y,w,h);
    g.fillStyle=T?'#fff':'#111';g.font='700 17px '+FONT;g.fillText(p.n,x+8,y+18);g.font='500 14px '+FONT;g.fillText(p.sub,x+8,y+34)}
  // Kein sichtbarer Gipfel: den Berg nennen, zu dem der Hang gehört
  let k=target,back=false;if(!k){let bd=9*D;for(const p of scene.hid){const d=Math.abs(wrap(p.az-yaw))+p.c*1.5-Math.min(3,p.iso)*D;if(d<bd){bd=d;k=p;back=true}}}
  const key=k?k.n+k.d+back:scene.vis.length?'-':'0';
  if(key!==card){card=key;$('nm').textContent=k?(back?'Dahinter: ':'')+k.n:scene.vis.length?'Kein Gipfel in der Mitte':'Keine Gipfel in Sicht';$('inf').textContent='';
    if(k)$('inf').append(k.e.toLocaleString('de')+' m',el('br'),`${km(k.d)} km, ${dir(k.az)} ${Math.round(k.az/D)}°`)}}
let card='';
document.fonts?.load('700 17px "Barlow Semi Condensed"').then(()=>{for(const p of scene?.vis||[])p.w=0}).catch(()=>{});

// ---------- Finger: ausrichten, umsehen, zoomen ----------
const pts=new Map();let moved=0,fotoHand=false;
cv.addEventListener('pointerdown',e=>{try{cv.setPointerCapture(e.pointerId)}catch{}pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===1)moved=0});
cv.addEventListener('pointermove',e=>{const o=pts.get(e.pointerId);if(!o||!view)return;
  const n=[e.clientX,e.clientY];pts.set(e.pointerId,n);
  if(pts.size===2){const q=[...pts].find(([i])=>i!==e.pointerId)[1],a=Math.hypot(o[0]-q[0],o[1]-q[1]),b=Math.hypot(n[0]-q[0],n[1]-q[1]);pinch(b/(a||1));moved=99;return}
  const dx=n[0]-o[0],dy=n[1]-o[1],was=moved;moved+=Math.abs(dx)+Math.abs(dy);if(moved<9)return;
  const l=Math.hypot(view.r[2],view.u[2])||1,c=view.u[2]/l,s=view.r[2]/l,hx=dx*c+dy*s,hy=dx*s-dy*c,az=-hx/F/Math.max(.3,Math.cos(pitch)),al=-hy/F; // Verkippung herausrechnen
  if(LOC.hide&&sens&&!sky)return;
  if(sens){if(was<9){if(!sky&&AL.hand&&performance.now()-AL.tDrag<30000)AL.off=true;AL.hand=true;AL.ok=false;FO.reset();AL.tDrag=performance.now();status()} // zweimal nachgebessert: Automatik aus
    offYaw=wrap(offYaw+az);offPitch=Math.max(-.3,Math.min(.3,offPitch+al))}
  else{fotoHand=photo;goal=null;yaw+=az;pitch=sky?Math.max(-.5,Math.min(1.56,pitch+al)):Math.max(-1.2,Math.min(1.2,pitch+al))}});
const up=e=>{if(pts.delete(e.pointerId)&&e.type==='pointerup'&&moved<9){if(sky)return skyTap(e.clientX,e.clientY);const b=boxes.find(b=>e.clientX>b.x-4&&e.clientX<b.x+b.w+4&&e.clientY>b.y-4&&e.clientY<b.y+b.h+4);pin=b?(pin===b.p?null:b.p):null}};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
function pinch(k){if(cam||photo)setZoom(zoom*k);else panFov=Math.max(8,Math.min(100,2*Math.atan(Math.tan(panFov*D/2)/k)/D))}
cv.addEventListener('wheel',e=>{e.preventDefault();pinch(Math.exp(-e.deltaY*.0015))},{passive:false});
addEventListener('keydown',e=>{if(e.target.matches('input'))return;const s=.04;
  if(e.key==='Escape'){$('ortsheet').hidden=$('hilfe').hidden=$('finde').hidden=true}
  const m={ArrowLeft:[-s,0],ArrowRight:[s,0],ArrowUp:[0,s/2],ArrowDown:[0,-s/2]}[e.key];if(m&&!sens&&$('ortsheet').hidden&&$('finde').hidden){yaw+=m[0];pitch=Math.max(-1.2,Math.min(1.56,pitch+m[1]))}});

// ---------- Hinweise ----------
let sayT=0;
function say(txt,acts=[],ms=0){const m=$('msg');clearTimeout(sayT);m.hidden=!txt;m.textContent='';m.onclick=null;
  if(txt){m.append(el('span',txt));
    if(acts.length){const d=el('div');acts.forEach(([l,f,plain],i)=>{const b=el('button',l);if(!i&&!plain)b.className='ja';b.onclick=()=>{say();f()};d.append(b)});m.append(d)}else m.onclick=()=>say();
    if(ms)sayT=setTimeout(say,ms)}
  measure()}

// ---------- Kamera und Sensoren ----------
function listen(){addEventListener('deviceorientationabsolute',onOri);addEventListener('deviceorientation',onOri)}
function unlisten(){removeEventListener('deviceorientationabsolute',onOri);removeEventListener('deviceorientation',onOri);sens=haveDir=false;raw=sm=turn=null;hist=[];nTurn=om=t0S=0;AL.views=[];LOC.on=LOC.hide=false;LOC.seen.fill(-1e9);loose()}
let stream=null,busy=false,wantCam=false;
async function start(){
  if(busy||cam)return;busy=true;say();closePhoto(false);
  // iOS verlangt die Sensorfreigabe direkt aus dem Tippen heraus
  const DO=window.DeviceOrientationEvent,allow=DO?.requestPermission?DO.requestPermission().catch(()=>'denied'):null;
  if(allow)await allow;listen();
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error('keine Kamera');
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
    const v=$('cam');v.srcObject=stream;v.hidden=false;LOC.seen.fill(-1e9);v.play().catch(()=>{});cam=true;listen();setZoom(1);stream.getVideoTracks()[0].onended=stop;
  }catch(e){console.warn(e);busy=LOC.want=false;if(sky)return say('Die Kamera ist nicht freigegeben. Die Sterne siehst du auch ohne.',[],6000);stopGPS();unlisten();
    say('Die Kamera ist nicht freigegeben. Lade die Seite neu und erlaube Kamera und Bewegung. Du kannst auch ein Bergfoto beschriften.',[['Foto wählen',()=>pick('foto')],['Schließen',()=>{}]]);return}
  busy=false;buttons();status();
  if(LOC.want){LOC.want=false;ask()}
  setTimeout(()=>{status();if(sky)return;if(cam&&!sens)say('Keine Bewegungssensoren verfügbar. Schieb die gelbe Linie mit dem Finger auf die Berge.',[],8000);
    else if(cam&&!haveDir){if(LOC.on){LOC.on=LOC.hide=false;status()}say('Dieses Gerät meldet keine Himmelsrichtung. Schwenk über die Berge, dann sucht die App sie selbst.',[],8000)}},2000)}
function stop(){if(!live)stopGPS();stream?.getTracks().forEach(t=>t.stop());stream=null;cam=false;$('cam').hidden=true;$('cam').srcObject=null;setFrozen(false);setZoom(1);say();if(!live){unlisten();pitch=Math.max(-.3,Math.min(.3,pitch))}buttons();status()}
$('bcam').onclick=()=>{
  if(cam)return stop();
  if(sky)return start().then(()=>{if(cam&&!sky&&gpsOK&&watch==null)runGPS()}); // Sensoren und Standort laufen schon
  if(gpsOK){start().then(()=>{if(cam)runGPS()});return}          // nacheinander, damit sich die Freigabe-Fragen nicht stapeln
  if(pos===DEMO)return openMap(true);                         // ohne echten Standort wäre alles falsch
  LOC.want=Date.now()-(pos.t||0)>36e5;                         // älter als eine Stunde: Standort neu bestimmen
  start()};
// Nach einer Pause im Hintergrund zählen die Lagesensoren von einem neuen Nullpunkt aus: Kompass und Ausrichtung neu bestimmen
let stale=false;function fresh(){stale=false;haveDir=false;turn=null;raw=sm=null;hist=[];nTurn=t0S=om=0;AL.views=[];loose()}
document.addEventListener('visibilitychange',()=>{if(document.hidden||!cam&&!live)return;if(frozen){stale=true;return}if(cam)$('cam').play().catch(()=>{});fresh()});
function setFrozen(f){frozen=f;if(!f&&stale)fresh();if(cam)f?$('cam').pause():$('cam').play().catch(()=>{});buttons()}
function buttons(){$('bcam').textContent=cam?'Kamera aus':sky?'Kamera dazu':'Kamera starten';$('bort').textContent=sky?'Suchen':'Standort';const b=$('bfix');if(sky){b.textContent='Uhrzeit';return b.setAttribute('aria-pressed',!$('zeit').hidden)}b.textContent=cam?(frozen?'Weiter':'Standbild'):photo?'Schließen':'Foto';b.setAttribute('aria-pressed',frozen||photo)}
$('bfix').onclick=()=>sky?($('zeit').hidden=!$('zeit').hidden,setTime(0),buttons()):cam?setFrozen(!frozen):photo?closePhoto():pick('foto');
$('bhilf').onclick=()=>{$('hilfe').hidden=false;const d=$('hilfe').querySelector('div');d.scrollTop=sky?$('hstern').offsetTop-d.offsetTop-10:0};$('hilfzu').onclick=()=>$('hilfe').hidden=true;
$('reset').onclick=()=>{loose();AL.views=[];AL.tried=null;AL.fovN=0;fov=FOV0;store.set('fov2',fov);panFov=62;setZoom(1);$('hilfe').hidden=true};

// ---------- Fotos: Standort auslesen, Berge beschriften ----------
// Sucht den Exif-Block in JPEG und HEIC und liest GPS, Blickrichtung, Brennweite und Aufnahmezeit
function exif(buf){
  const b=new Uint8Array(buf),dv=new DataView(buf);
  for(let i=0;i<b.length-20;i++){
    if(b[i]!==69||b[i+1]!==120||b[i+2]!==105||b[i+3]!==102||b[i+4]||b[i+5])continue;
    const t=i+6,le=b[t]===73&&b[t+1]===73;if(!le&&!(b[t]===77&&b[t+1]===77))continue;
    try{
      const u16=p=>dv.getUint16(p,le),u32=p=>dv.getUint32(p,le),SZ=[0,1,1,2,4,8,1,1,2,4,8];
      const ifd=o=>{const m={},n=u16(t+o);for(let k=0;k<n;k++){const p=t+o+2+12*k,ty=u16(p+2),c=u32(p+4),l=(SZ[ty]||1)*c;m[u16(p)]={ty,c,p:l>4?t+u32(p+8):p+8}}return m};
      const num=(e,k=0)=>{const p=e.p+k*SZ[e.ty];return e.ty===3?u16(p):e.ty===4?u32(p):e.ty===5?u32(p)/u32(p+4):NaN},str=e=>String.fromCharCode(...b.subarray(e.p,e.p+e.c)).replace(/\0.*/,'');
      const m=ifd(u32(t+4)),x=m[0x8769]?ifd(num(m[0x8769])):{},q=m[0x8825]?ifd(num(m[0x8825])):{},r={};
      const deg=(v,h)=>{const w=num(v)+num(v,1)/60+(num(v,2)||0)/3600;return/[SW]/i.test(str(h))?-w:w};
      if(q[2]&&q[4]){r.la=deg(q[2],q[1]);r.lo=deg(q[4],q[3]);if(!isFinite(r.la)||!isFinite(r.lo)||(!r.la&&!r.lo))delete r.la}
      if(q[31])r.acc=num(q[31]);
      if(q[17]&&isFinite(num(q[17]))){r.dir=num(q[17])*D;r.mag=q[16]&&/M/i.test(str(q[16]))}
      if(x[0xA405]&&num(x[0xA405])>8)r.f35=num(x[0xA405]);
      if(x[0x9003]){const d=str(x[0x9003]).match(/\d+/g);if(d?.length>5)r.t=+new Date(d[0],d[1]-1,...d.slice(2,6))}
      return r}catch{}}
  return{}}
const file=el('input');file.type='file';file.accept='image/*';file.id='file';file.hidden=true;document.body.append(file);
let mode='',meta={},back=null;
const pick=m=>{mode=m;file.value='';file.click()};
file.onchange=async()=>{const f=file.files[0];if(!f)return;let x={};try{x=exif(await f.arrayBuffer())}catch(e){console.warn(e)}
  if(mode==='ort'){
    if(x.la==null){$('orttxt').textContent='In diesem Foto steckt kein Standort. Nimm eins aus der Mediathek, das mit der Kamera-App entstanden ist, und lass unter „Optionen“ den Standort an.';return}
    if(!covered(x.la,x.lo)){$('orttxt').textContent=OUT;return}
    const old=x.t&&Date.now()-x.t>3*36e5;mv={x:X(x.lo),y:Y(x.la),s:4};mapSrc=x.acc>60?'grob':'genau';mapT=x.t||Date.now();mapName=old?'Foto vom '+new Date(x.t).toLocaleDateString('de',{day:'numeric',month:'numeric'}):'Standort aus Foto';drawMap();return}
  const i=$('foto'),url=URL.createObjectURL(f);
  if(!await new Promise(r=>{i.onload=()=>r(true);i.onerror=()=>r(false);i.src=url}))return say('Dieses Bild lässt sich nicht öffnen.',[],5000);
  back??=pos;photo=true;fotoHand=false;meta=x;i.hidden=false;roll=0;setZoom(1);buttons();
  const w=i.naturalWidth,h=i.naturalHeight,L=Math.max(w,h);fovFoto=x.f35?2*Math.atan(L/2/(x.f35/43.27*Math.hypot(w,h)))/D:70;
  if(x.la!=null&&covered(x.la,x.lo))setPos(x.la,x.lo,'Standort aus Foto','genau',x.t||0,false);
  else if(pos===DEMO)say('In diesem Foto steckt kein Standort. Wo wurde es aufgenommen?',[['Standort setzen',()=>openMap(false)]]);
  else alignPhoto()};
function alignPhoto(){const i=$('foto');if(!photo||!scene)return;
  const w=i.naturalWidth,h=i.naturalHeight,known=meta.dir!=null,y0=known?meta.dir+(meta.mag?decl():0):yaw,fl=m=>Math.max(m.w,m.h)/2/Math.tan(fovFoto*D/2);
  let im=grab(i,w,h,512,2),r=Align.still(Align.edges(im.px,im.w,im.h),fl(im),im.w/2,im.h/2,{tan:scene.tan,w:scene.wt},y0,known?25:180,known?12:1e9),ok=r.score>.35&&r.lead>(known?.07:.1);
  if(!ok){im=grab(i,w,h);r=Align.photo({s:Align.skyline(im.px,im.w,im.h),F:fl(im),cx:im.w/2,cy:im.h/2},scene.hor,y0,known?25:180,known?12:1e9);ok=r&&r.score>.3&&(r.lead>(known?.05:.08)||known&&r.score>.6)}
  if(ok){yaw=r.yaw;pitch=r.pitch;roll=r.roll;say('Berglinie gefunden. Sitzt sie nicht, zieh sie mit dem Finger passend.',[],6000)}
  else{yaw=y0;pitch=.08;roll=0;say('Zieh die gelbe Linie mit dem Finger auf die Berge.',[],8000)}}
function closePhoto(rebuild=true){if(!photo)return;photo=false;$('foto').hidden=true;URL.revokeObjectURL($('foto').src);meta={};setZoom(1);buttons();say();
  if(back&&back!==pos&&pos.src==='genau'&&!sameStored()){pos=back;loose();if(rebuild||pos!==DEMO)build()}back=null}
const sameStored=()=>{const s=store.get('ort',null);return!!s&&s.la===pos.la&&s.lo===pos.lo};

// ---------- Standort: Suche, Karte, GPS ----------
const mc=$('map'),mg=mc.getContext('2d'),hills=new Map(),mapPk=new Map();let mv={x:0,y:0,s:1.2},mapName=null,mapSrc='grob',mapT=0,mq=false,ortL=[];
function openMap(forCam){wantCam=forCam===true;say();$('ortsheet').hidden=false;$('frage').hidden=pos!==DEMO&&!wantCam;$('auto').hidden=pos===DEMO;$('hier').textContent=wantCam?'Hier, Kamera an':'Hier stehe ich';
  mv={x:X(pos.lo),y:Y(pos.la),s:pos===DEMO?.45:Math.max(mv.s,1.6)};mapName=pos===DEMO?null:pos.n;mapSrc=pos===DEMO?'grob':pos.src;mapT=0;$('such').value='';$('treffer').hidden=true;drawMap();loadPlaces().then(l=>{ortL=l;drawMap()}).catch(()=>{})}
$('ort').onclick=()=>openMap(false);$('bort').onclick=()=>{if(!sky)return openMap(false);$('finde').hidden=false;skyList()};$('ortzu').onclick=()=>{wantCam=false;$('ortsheet').hidden=true};
$('ausfoto').onclick=()=>pick('ort');
$('auto').onclick=()=>{if(sky)setSky(false);wantCam=false;manual=true;stopGPS();$('ortsheet').hidden=true;if(cam){LOC.seen.fill(-1e9);AL.views=[];ask()}else{LOC.want=true;start()}};
function hill(x,y){const k=x+'_'+y;if(hills.has(k))return hills.get(k);hills.set(k,null);
  tile(x,y).then(h=>{const c=el('canvas');c.width=c.height=1024;const q=c.getContext('2d'),im=q.createImageData(1024,1024),d=im.data;
    for(let j=0;j<1024;j++)for(let i=0;i<1024;i++){const p=j*1024+i,a=i?p-1:p,b=i<1023?p+1:p,u=j?p-1024:p,v=j<1023?p+1024:p;
      const e=h[p]*4,s=Math.max(.45,Math.min(1.12,.97+((h[b]-h[a])+(h[v]-h[u]))*.0125)),t=Math.min(1,e/3000);
      const r=t<.5?198+t*76:236+(t-.5)*38,G=t<.5?216+t*24:228+(t-.5)*54,B=t<.5?178+t*76:216+(t-.5)*78,o=p*4;d[o]=r*s;d[o+1]=G*s;d[o+2]=B*s;d[o+3]=255}
    q.putImageData(im,0,0);if(hills.size>9)hills.delete(hills.keys().next().value);hills.set(k,c);drawMap()}).catch(()=>hills.delete(k));
  peaksOf(x,y).then(p=>{mapPk.set(k,p);drawMap()}).catch(()=>{});return null}
function drawMap(){if(!mq){mq=true;requestAnimationFrame(()=>{mq=false;paintMap()})}}
function paintMap(){
  const w=mc.clientWidth,h=mc.clientHeight;if(!w)return;if(mc.width!==Math.round(w*dpr)||mc.height!==Math.round(h*dpr)){mc.width=Math.round(w*dpr);mc.height=Math.round(h*dpr)}
  mg.setTransform(dpr,0,0,dpr,0,0);mg.fillStyle='#dfe6d8';mg.fillRect(0,0,w,h);
  const sx=x=>(x-mv.x)*mv.s+w/2,sy=y=>(y-mv.y)*mv.s+h/2,l=[];
  for(let y=(mv.y-h/2/mv.s)>>10;y<=(mv.y+h/2/mv.s)>>10;y++)for(let x=(mv.x-w/2/mv.s)>>10;x<=(mv.x+w/2/mv.s)>>10;x++)if(inBox(x,y)){
    const c=hill(x,y);if(c)mg.drawImage(c,sx(x*1024),sy(y*1024),1024*mv.s+.6,1024*mv.s+.6);
    for(const p of mapPk.get(x+'_'+y)||[])if(p[4]>1.6/mv.s**1.3)l.push([p[0],p[1],p[2],Math.log(p[4]+.1)*2+3,p[3]])}
  for(const o of ortL)if(o[3]>0)l.push([o[0],o[1],o[2],Math.log(o[3])]);
  const v=[];for(const o of l){const x=sx(X(o[2])),y=sy(Y(o[1]));if(x>0&&x<w&&y>0&&y<h)v.push([o,x,y])}
  v.sort((a,b)=>b[0][3]-a[0][3]);const used=[];mg.textAlign='center';mg.lineJoin='round';
  for(const[o,x,y]of v){if(used.length>45)break;const pk=o[4]!=null,t=pk?`${o[0]} ${o[4]}`:o[0];mg.font=(pk?'500 13px ':'600 15px ')+FONT;const tw=mg.measureText(t).width/2+5;
    if(used.some(u=>Math.abs(u[0]-x)<u[2]+tw&&Math.abs(u[1]-y)<27))continue;used.push([x,y,tw]);
    mg.fillStyle=pk?'#6b3410':'#111';mg.beginPath();if(pk){mg.moveTo(x-5,y+3);mg.lineTo(x+5,y+3);mg.lineTo(x,y-5)}else mg.arc(x,y,3,0,7);mg.fill();
    mg.lineWidth=3;mg.strokeStyle='rgba(255,255,255,.85)';mg.strokeText(t,x,y-9);mg.fillText(t,x,y-9)}
  $('orttxt').textContent=mapName||(mv.s<.7?'Such deinen Ort oder zoom in die Karte.':placeName(LAT(mv.y),LON(mv.x)))}
function placeName(la,lo){let b=null,bd=3500;for(const o of ortL)if(o[3]>0&&Math.abs(o[1]-la)<.04){const d=meters(la,lo,o[1],o[2]);if(d<bd){bd=d;b=o}}return b?(bd<250?'':'Nähe ')+b[0]:`${la.toFixed(4)}, ${lo.toFixed(4)}`}
const mp=new Map();
mc.addEventListener('pointerdown',e=>{try{mc.setPointerCapture(e.pointerId)}catch{}mp.set(e.pointerId,[e.clientX,e.clientY]);$('treffer').hidden=true;$('such').blur()});
mc.addEventListener('pointermove',e=>{const o=mp.get(e.pointerId);if(!o)return;const n=[e.clientX,e.clientY];
  if(mp.size===2){const q=[...mp].find(([i])=>i!==e.pointerId)[1];mzoom(Math.hypot(n[0]-q[0],n[1]-q[1])/(Math.hypot(o[0]-q[0],o[1]-q[1])||1))}
  else{mv.x-=(n[0]-o[0])/mv.s;mv.y-=(n[1]-o[1])/mv.s;mapName=null;mapSrc='grob';mapT=0;drawMap()}mp.set(e.pointerId,n)});
for(const t of['pointerup','pointercancel'])mc.addEventListener(t,e=>mp.delete(e.pointerId));
const mzoom=k=>{mv.s=Math.max(.35,Math.min(8,mv.s*k));drawMap()};
mc.addEventListener('wheel',e=>{e.preventDefault();mzoom(Math.exp(-e.deltaY*.0015))},{passive:false});
$('zp').onclick=()=>mzoom(1.6);$('zm').onclick=()=>mzoom(1/1.6);
const fold=s=>s.toLowerCase().replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,''),fold2=s=>fold(s.toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue')); // Oetz = Ötz
function coords(s){ // Dezimal ("47.42, 10.98") oder Grad/Minuten/Sekunden
  let m=s.match(/^\s*(-?\d{1,2}[.,]\d+)\s*°?\s*[NS]?[\s,;]+(-?\d{1,3}[.,]\d+)\s*°?\s*[EOW]?\s*$/i);
  if(m)return[+m[1].replace(',','.'),+m[2].replace(',','.')];
  const a=[...s.matchAll(/(\d{1,3})\s*°\s*(\d{1,2})\s*['′’]\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*["″”]|(\d{1,2}(?:[.,]\d+)?)\s*(?:''|’’))?/g)];
  return a.length===2?a.map(m=>+m[1]+m[2]/60+(+(m[3]||m[4]||'0').replace(',','.'))/3600):null}
let sq=0;
$('such').oninput=async()=>{const my=++sq,s=$('such').value.trim(),T=$('treffer');if(s.length<2){T.hidden=true;return}
  const row=(t,sub,f)=>{const b=el('button',t+' ');if(sub)b.append(el('small',sub));if(f)b.onclick=f;else b.disabled=true;T.append(b)};
  const c=coords(s);let hit=[];
  if(!c){let l;try{l=await loadPlaces()}catch{if(my===sq){T.textContent='';T.hidden=false;row('Ortsliste konnte nicht geladen werden.')}return}
    const q=fold(s),q2=fold2(s);for(const o of l){const n=o.f??=fold(o[0]),n2=o.f2??=fold2(o[0]);let i=n.indexOf(q),m=n,qq=q;if(i<0){i=n2.indexOf(q2);m=n2;qq=q2}if(i<0||(i&&/[a-z]/.test(m[i-1])))continue;hit.push([o,(m===qq?30:i?0:12)+(o[3]>0?Math.log(o[3]):6+o[4]/900)])}
    hit.sort((a,b)=>b[1]-a[1])}
  if(my!==sq)return;T.textContent='';T.hidden=false;
  const go=(la,lo,n,src)=>{if(!covered(la,lo)){T.textContent='';row(OUT);return}mv={x:X(lo),y:Y(la),s:Math.max(mv.s,2.4)};mapName=n;mapSrc=src;mapT=0;T.hidden=true;$('such').blur();drawMap()};
  if(c)row('Koordinaten',c.map(v=>v.toFixed(5)).join(', '),()=>go(c[0],c[1],c.map(v=>v.toFixed(4)).join(', '),'genau'));
  else if(!hit.length)row('Nichts gefunden. Koordinaten gehen auch.');
  else for(const[o]of hit.slice(0,12))row(o[0],o[3]>0?o[4]:o[4]+' m, Gipfel',()=>go(o[1],o[2],o[0],o[3]>0?'grob':'genau'))};
$('such').onkeydown=e=>{if(e.key==='Enter')$('treffer').querySelector('button:not(:disabled)')?.click()};
$('hier').onclick=()=>{const la=LAT(mv.y),lo=LON(mv.x);
  if(!covered(la,lo)){$('orttxt').textContent=OUT;return}
  if(mv.s<.7&&!mapName){$('orttxt').textContent='So ist der Punkt zu ungenau. Such deinen Ort oder zoom näher heran.';return}
  const go=wantCam;wantCam=false;$('ortsheet').hidden=true;if(go)start().then(()=>{if(cam&&!manual)runGPS()}); // zuerst: iOS braucht das Tippen für die Freigaben
  const g=mapName==='GPS-Standort';back=null;if(go)manual=!g;if(cam||live||go&&!g){manual=!g;if(manual)stopGPS();else if(watch==null)runGPS()}setPos(la,lo,mapName||placeName(la,lo),mapSrc,mapT||Date.now())};
// ---------- GPS ----------
// Läuft mit, solange die Kamera an ist. Wer den Standort von Hand setzt, schaltet das Mitlaufen ab, bis er wieder auf GPS tippt.
const gpsOK=!!navigator.geolocation;let watch=null,manual=false,tFix=0,acc=1e9,vague=false;$('gps').hidden=!gpsOK;
const PRECISE={enableHighAccuracy:true,timeout:20000,maximumAge:10000};
function onFix(p){const{latitude:a,longitude:o,accuracy:q}=p.coords;if(manual)return;
  if(!covered(a,o)){LOC.hide=false;if(sky){abroad={la:a,lo:o};status();return chip()}status();stopGPS();say(OUT,[['Ort wählen',()=>openMap(false)]]);return}
  const rough=q>150,moved=pos===DEMO?1e9:meters(a,o,pos.la,pos.lo),now=performance.now();
  if(rough&&!vague){vague=true;say('Dein Standort ist nur ungefähr. Schalte in den iPhone-Einstellungen bei den Ortungsdiensten für diesen Browser „Genauer Standort“ ein.',[],12000)}
  // Nahe Grate verschieben sich schon bei 15 Metern sichtbar. Deshalb bei gutem Empfang fein nachziehen, sonst nur größere Schritte
  if(pos.src!=='genau'&&!rough||moved>Math.max(15,q*1.2)&&(LOC.hide||now-tFix>8000||q<acc*.5)){
    if(rough&&!LOC.hide&&moved<q*1.5)return;
    tFix=now;acc=q;return setPos(a,o,'GPS-Standort',rough?'grob':'genau',Date.now(),true,AL.ok&&!LOC.on&&moved<1500)}  // beim Gehen bleibt die Ausrichtung erhalten
  if(LOC.hide||now-LOC.kept>20000){LOC.kept=now;pos.t=Date.now();store.set('ort',pos)}
  if(LOC.hide){LOC.on=LOC.hide=false;status()}}
function noFix(e){console.warn(e.message);if(!(cam||live)||tFix||manual||abroad)return;                     // schon einmal gefunden: weiter mit dem letzten Stand
  if(e.code===1)stopGPS();
  const why=e.code===1?'Der Standort ist nicht erlaubt. Schalte ihn in den iPhone-Einstellungen unter Datenschutz, Ortungsdienste für diesen Browser ein.':'Kein GPS-Empfang.';
  LOC.hide=false;status();
  if(sky)say(why+(pos===DEMO?' Ohne Standort stimmt der Himmel nur ungefähr.':` Ich nehme den letzten Standort: ${pos.n}.`),[['Ort eingeben',()=>openMap(false)],['In Ordnung',()=>{}]]);
  else if(pos===DEMO)say(why,[['Ort eingeben',()=>openMap(false)]]);
  else say(why+` Ich nehme den letzten Standort: ${pos.n}.`,[['In Ordnung',()=>{}],['Automatisch suchen',()=>ask()]])}
function stopGPS(){if(watch!=null)navigator.geolocation.clearWatch(watch);watch=null}
function runGPS(){manual=false;tFix=0;acc=1e9;stopGPS();LOC.hide=pos===DEMO||Date.now()-(pos.t||0)>6e5;status();watch=navigator.geolocation.watchPosition(onFix,noFix,PRECISE)}
$('gps').onclick=()=>{$('orttxt').textContent='GPS wird gesucht';navigator.geolocation.getCurrentPosition(p=>{const{latitude:a,longitude:o,accuracy:q}=p.coords;
    if(!covered(a,o)){$('orttxt').textContent=OUT;return}
    mv={x:X(o),y:Y(a),s:4};mapName='GPS-Standort';mapSrc=q>150?'grob':'genau';mapT=0;drawMap()},
  e=>{$('orttxt').textContent=e.code===1?'Standort nicht erlaubt. Bitte in den Einstellungen unter Ortungsdienste einschalten.':'Kein GPS-Empfang. Nimm die Suche oder ein Foto.'},PRECISE)};

// ---------- App auf dem Homebildschirm, offline ----------
// Neue Fassung: einmal neu laden, sobald sie vollständig da ist. Bei laufender Kamera erst beim nächsten Start
if('serviceWorker'in navigator){const S=navigator.serviceWorker,had=!!S.controller;S.addEventListener('controllerchange',()=>{if(had&&!cam&&!sky&&!photo&&$('ortsheet').hidden)location.reload()});S.register('sw.js').catch(e=>console.warn(e))}
let saving=false;$('offline').onclick=async()=>{if(saving)return;saving=true;const b=$('offline'),l=['geo/orte.json'];
  for(let y=BOX.y0;y<=BOX.y1;y++){l.push(`geo/g${y}.json`);for(let x=BOX.x0;x<=BOX.x1;x++)l.push(`geo/${x}_${y}.png`)}
  let n=l.length,i=0,bad=0;try{await navigator.storage?.persist?.()}catch{}
  await Promise.all([0,1,2,3].map(async()=>{while(l.length){const u=l.shift();try{await data(u)}catch{bad++}b.textContent=`Grundkarte ${++i} von ${n}`}}));
  const here=pos!==DEMO;if(here)try{bad+=await saveFine(pos.la,pos.lo,(i,n)=>b.textContent=`Feine Karte ${i} von ${n}`)}catch{bad++}
  b.textContent=bad?`${bad} Dateien fehlen, nochmal tippen`:'Alles offline gespeichert';saving=false};
let wake=null;setInterval(async()=>{const on=(cam||live&&sens)&&!document.hidden;if(on&&(!wake||wake.released))try{wake=await navigator.wakeLock?.request('screen')}catch{}else if(!on&&wake){wake.release?.().catch(()=>{});wake=null}},3000); // Bildschirm anlassen

// ---------- Sterne ----------
// Zweiter Modus im selben Blickfeld: der Sternhimmel über dem berechneten Bergkamm. Dafür reichen die Lagesensoren, die Kamera kann dazu.
const clock=ms=>new Date(ms).toLocaleTimeString('de',{hour:'2-digit',minute:'2-digit'}),nowMs=()=>Date.now()+tOff*6e4,here=()=>abroad||pos;
const rocky=()=>!!scene&&!abroad&&!LOC.hide&&!far()&&!(live&&pos===DEMO);    // der Kamm gehört zum Standort; sonst flacher Horizont
// Alles, was sich benennen lässt. k: 1 Sternbild, 2 Stern, 3 Sternhaufen oder Nebel, 4 Sonne, Mond, Planet
const FIG=Sterne.figs.map(f=>({k:1,n:f.n,sub:f.alt,rank:f.rank,f,v0:f.c,w:f.stars.reduce((a,i)=>a+10**(-.4*Sterne.mag[i]),0)}));
const STA=[...Sterne.names].map(([i,n])=>{const v0=Sterne.star(i);return{k:2,n,i,m:Sterne.mag[i],v0,in:FIG.find(o=>o.f.stars.includes(i))||FIG.reduce((a,o)=>Sterne.dot(o.v0,v0)>Sterne.dot(a.v0,v0)?o:a)}});
const DEE=Sterne.deep.map(d=>({k:3,n:d.n,sub:d.sub,r:d.r,v0:d.c})),BOD=[['Sonne','#fff1b8'],['Mond','#f4f1e6'],['Merkur','#e3d9c8'],['Venus','#fff8e0'],['Mars','#ff9d6b'],['Jupiter','#ffe7c4'],['Saturn','#f5dd9a']].map(([n,c])=>({k:4,n,c}));
// Milchstraße als weiches Band entlang der Ebene der Galaxis: Länge, Breite, Helligkeit
const MWT=[[0,12,1],[30,10,.85],[70,10,.85],[110,8,.55],[145,7,.38],[180,7,.3],[215,7,.4],[250,8,.6],[285,8,.9],[320,10,.95],[360,12,1]],MW=[];
for(let l=0;l<360;l+=5){let i=0;while(MWT[i+1][0]<=l)i++;const a=MWT[i],b=MWT[i+1],q=(l-a[0])/(b[0]-a[0]);MW.push({v0:Sterne.milky(l,1.6*Math.sin(l*.11)+1.1*Math.sin(l*.29)),w:a[1]+(b[1]-a[1])*q,a:a[2]+(b[2]-a[2])*q})}
const TINT=Array.from({length:24},(_,i)=>{const b=i/10-.4,T=[[-.4,160,186,255],[0,206,221,255],[.4,250,249,255],[.8,255,238,212],[1.2,255,216,168],[1.9,255,182,122]];let j=0;while(j<4&&T[j+1][0]<b)j++;const q=Math.max(0,Math.min(1,(b-T[j][0])/(T[j+1][0]-T[j][0])));return T[j].slice(1).map((v,k)=>Math.round(v+(T[j+1][k+1]-v)*q)).join()});
const tint=i=>TINT[Math.max(0,Math.min(23,Math.round((Sterne.bv[i]+.4)*10)))],dots=new Map; // weiche Lichtflecken, einmal gemalt
function dot0(c){let d=dots.get(c);if(d)return d;d=el('canvas');d.width=d.height=96;const q=d.getContext('2d'),s=q.createRadialGradient(48,48,0,48,48,48);s.addColorStop(0,`rgba(${c},1)`);s.addColorStop(.25,`rgba(${c},.55)`);s.addColorStop(.6,`rgba(${c},.14)`);s.addColorStop(1,`rgba(${c},0)`);q.fillStyle=s;q.fillRect(0,0,96,96);dots.set(c,d);return d}
// Milchstraße: leicht körnig, sonst sieht man auf dunklem Grund Farbstufen
let mist=null;function haze(){if(mist)return mist;mist=el('canvas');mist.width=mist.height=256;const q=mist.getContext('2d'),im=q.createImageData(256,256),a=im.data;
  for(let y=0,o=0;y<256;y++)for(let x=0;x<256;x++,o+=4){const e=Math.hypot(x-127.5,y-127.5)/127.5;a[o]=158;a[o+1]=178;a[o+2]=218;a[o+3]=e<1?255*(Math.exp(-4*e*e)-.0183)*(.35+1.3*Math.random()):0}
  q.putImageData(im,0,0);return mist}
const glow=(c,x,y,R,a)=>{g.globalAlpha=a;g.drawImage(dot0(c),x-R,y-R,2*R,2*R);g.globalAlpha=1};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
let hs=null,hT=-1e9,goal=null,goalT=0,hold=null,aimF=null,aimO=null,minute='',shown=[],tN=0;
const az0=v=>(Math.atan2(v[0],v[1])+TAU)%TAU,al0=v=>Math.asin(Math.max(-1,Math.min(1,v[2])));
const crest=(k,v)=>k?k[Math.round(az0(v)/TAU*N)%N]:0,over=v=>v[2]>crest(hs.k,v)*Math.hypot(v[0],v[1]);
// Örter für Ort und Zeit, zweimal je Sekunde neu; beim Schieben der Uhrzeit sofort
function heaven(t){
  const p=here(),k=rocky()?scene.tan:null;if(hs&&t-hT<500&&hs.off===tOff&&hs.la===p.la&&hs.lo===p.lo&&hs.k===k)return;
  if(hs?.k!==k)card='';hT=t;const s=hs=Object.assign(Sterne.sky(nowMs(),p.la,p.lo),{k,off:tOff}),n=Sterne.N,V=s.S,free=s.free=new Uint8Array(n),vec=i=>[V[3*i],V[3*i+1],V[3*i+2]];
  for(let i=0;i<n;i++)free[i]=over(vec(i))?1:0;
  for(const o of FIG){let c=0;for(const i of o.f.stars)c+=free[i];o.part=c/o.f.stars.length;o.v=s.at(o.v0);o.on=over(o.v);o.seg=[];
    if(c)for(const[a,b]of o.f.seg){if(!free[a]&&!free[b])continue;let p=vec(a),q=vec(b);
      if(!free[a]||!free[b]){let x=free[a]?0:1,y=1-x;const at=m=>p.map((w,i)=>w+(q[i]-w)*m);for(let z=0;z<9;z++){const m=(x+y)/2;over(at(m))?x=m:y=m}const w=at(x);if(free[a])q=w;else p=w} // am Kamm abschneiden
      o.seg.push([p,q,free[a],free[b],a,b])}}
  for(const o of STA){o.v=vec(o.i);o.on=!!free[o.i]}
  for(const o of DEE){o.v=s.at(o.v0);o.on=over(o.v)}
  for(const o of BOD){const b=s.bodies.find(b=>b.n===o.n);Object.assign(o,{v:b.v,m:b.m,lit:b.lit,wax:b.wax,away:b.el});o.on=over(o.v)}
  for(const o of MW)o.v=s.at(o.v0);
  s.sun=al0(BOD[0].v)/D;if(AL.ok&&t-AL.seen>3e5&&(!cam||s.sun<-9))AL.ok=FO.ok=false;                // lange keine Berge mehr gesehen: der Kompass darf wieder nachführen
  const m=clock(s.ms);if(m!==minute){minute=m;$('ztxt').textContent=m;chip()}skyStatus()}
// Wann der Stand der Sonne h erreicht, ab jetzt; up: morgens
function sunAt(h,up){const p=here(),t0=nowMs(),a=t=>al0(Sterne.body('Sonne',t,p.la,p.lo))/D-h;let b=a(t0);for(let i=1;i<=150;i++){const c=a(t0+i*6e5);if(up?b<0&&c>=0:b>=0&&c<0)return t0+(i-1+b/(b-c))*6e5;b=c}return null}
const later=(o,key,f)=>{const k=[key,here().la,here().lo,tOff,Math.floor(Date.now()/12e4),!!hs.k].join();if(o.ck!==k||o.cr!==hs.k){o.ck=k;o.cr=hs.k;o.cv=f()}return o.cv}; // zwei Minuten lang merken
const dusk={},dawn={},nightAt=()=>later(dusk,'d',()=>sunAt(-10,false)),mornAt=()=>later(dawn,'m',()=>sunAt(-10,true));
// Nächster Auf- oder Untergang, gerechnet gegen den echten Bergkamm
const course=o=>later(o,'c',()=>{const p=here(),t0=nowMs(),at=o.k===4?t=>Sterne.body(o.n,t,p.la,p.lo):Sterne.track(o.v0,t0,p.la,p.lo),first=over(at(t0));
  for(let i=1;i<=287;i++)if(over(at(t0+i*3e5))!==first){let a=t0+(i-1)*3e5,b=a+3e5;for(let z=0;z<7;z++){const m=(a+b)/2;over(at(m))===first?a=m:b=m}return{first,t:b,az:az0(at(b)),rise:at(t0+3e5)[2]>at(t0)[2]}}
  return{first,t:null,rise:at(t0+3e5)[2]>at(t0)[2]}});
function behind(az){let b=null,bs=-9;if(hs.k)for(const p of scene.vis){const d=Math.abs(wrap(p.az-az));if(d<2.5*D&&p.s-d*20>bs){bs=p.s-d*20;b=p}}return b?.n}
function when(o){const c=course(o),n=mornAt(),dim=hs.sun<-10,fig=o.k===1,ab=fig?'gegen ':'',T=c.t&&clock(fig?Math.round(c.t/6e5)*6e5:c.t);
  if(fig&&!c.first&&o.part)return[c.rise?'geht gerade auf':'geht gerade unter'];
  if(!c.t)return[c.first?'geht nie unter':'heute nicht zu sehen'];
  if(c.first&&dim&&n&&c.t>n&&o.n!=='Mond')return['bis zum Morgen zu sehen'];
  const b=behind(c.az);if(!hilly())return[`geht ${ab}${T} Uhr ${c.first?'unter':'auf'}`];
  return c.first?[`verschwindet ${ab}${T} Uhr`,'hinter '+(b||'dem Kamm im '+dir(c.az))]:[`erscheint ${ab}${T} Uhr`,b?'über '+b:'im '+dir(c.az)]}
const place=o=>{const a=Math.round(al0(o.v)/D);return a<0?'unter dem Horizont':`${a}° hoch, ${dir(az0(o.v))}`};
function skyCard(o,way){if(way===true){if(card!=='lost'){card='lost';$('nm').textContent='Richtung fehlt noch';$('inf').textContent=''}return}const k=o?o.n+(way||'')+place(o):'nichts'+(view.f[2]<-.1);if(k===card)return;card=k;const n=$('nm'),i=$('inf');i.textContent='';
  if(!o){n.textContent=view.f[2]<-.1?'Halte das Handy höher':'Kein Sternbild in der Mitte';return}
  n.textContent=o.n;const s=o.k===2?`Sternbild ${o.in.n}`:o.n==='Mond'?`${Math.round(o.lit*100)} % hell, ${o.wax?'zunehmend':'abnehmend'}`:o.k===4&&o.n!=='Sonne'?'Planet':o.sub;if(s)n.append(el('small',s));
  const l=way?[way,place(o)]:[place(o),...when(o)];l.forEach((t,j)=>{if(j)i.append(el('br'));i.append(t)})}
// Hinweise oben: das Wichtigste zuerst. #weg lässt sich antippen und beendet, was darauf steht
let needle=false,kAcc=0,undo=null;const lost=()=>live&&sens&&!haveDir&&!AL.hand&&!AL.ok,hilly=()=>!!hs.k&&scene.relief>2.5;
function skyStatus(){const s=$('stat'),w=$('weg');let t='',x='';undo=null;clearTimeout(stT);
  if(lost())t=needle?'Handy kurz aufrecht halten, dann stimmt die Richtung':'Richtung fehlt. Dreh den Himmel mit dem Finger';
  else if(goal){x='Suche '+goal.n;undo=()=>{goal=null}}
  else if(sens&&AL.hand){x='Von Hand verschoben';undo=()=>{loose();goal=null}}
  else if(sens&&!AL.ok&&kAcc>35)t='Kompass gestört. Beweg das Handy in einer Acht';
  else if(hs?.sun>-10){const n=nightAt();t='Zu hell für Sternbilder'+(n?`, ab etwa ${clock(Math.round(n/3e5)*3e5)} Uhr`:'')}
  else if(sens&&AL.ok)t='An den Bergen ausgerichtet';
  if(s.textContent!==t||s.hidden!==!t||w.hidden!==!x||x&&w.textContent!==x){s.hidden=!t;s.textContent=t;w.hidden=!x;w.textContent=x;measure()}s.classList.toggle('ok',!!t&&sens&&AL.ok&&!(hs?.sun>-10))}
$('weg').onclick=()=>{undo?.();skyStatus()};
const DAY=[[-18,4,8,18,17,30,50],[-9,9,20,42,48,62,94],[-3,24,50,90,146,126,122],[3,34,80,128,120,158,186]]; // Sonnenhöhe, Farbe oben, Farbe am Horizont
const NEAR=['#03060b','#060b13','#0a121c','#0d1826','#111e2f','#152539','#1a2c43','#1f344d'];                // Bergketten bei Nacht, nah bis fern
function night(t){
  heaven(t);const s=hs,dt=Math.min(.1,(t-tN)/1000);tN=t;const{r,u,f}=view,X=W/2,Y=H/2,low=H-($('bot').offsetHeight||130)-38,dark=Math.max(0,Math.min(1,(-3-s.sun)/8)),blind=lost();
  const P=v=>{const z=dot(v,f);return z<.1?null:[X+F*dot(v,r)/z,Y-F*dot(v,u)/z]},inside=(p,m=0)=>p&&p[0]>-m&&p[0]<W+m&&p[1]>-m&&p[1]<H+m;
  if(!sens&&goal){const k=calm?1:1-Math.exp(-dt*5);yaw+=wrap(az0(goal.v)-yaw)*k;pitch+=(al0(goal.v)-pitch)*k}                       // ohne Sensoren dreht die App selbst hin
  // Himmel: oben dunkler als am Horizont, Farbe nach dem Stand der Sonne
  if(cam){g.clearRect(0,0,W,H);g.fillStyle='rgba(4,8,18,.5)';g.fillRect(0,0,W,H)}
  else{let i=0;while(i<2&&DAY[i+1][0]<s.sun)i++;const a=DAY[i],b=DAY[i+1],q=Math.max(0,Math.min(1,(s.sun-a[0])/(b[0]-a[0]))),c=a.map((v,j)=>v+(b[j]-v)*q),l=Math.hypot(r[2],u[2]),R=Math.hypot(W,H)/2,
      shade=h=>{const k=Math.min(1,Math.max(0,h/D/42))**.6;return`rgb(${[1,2,3].map(j=>Math.round(c[j+3]+(c[j]-c[j+3])*k)).join()})`};
    if(l<.03)g.fillStyle=shade(1.5);else{const x=r[2]/l,y=-u[2]/l,G=g.createLinearGradient(X-x*R,Y-y*R,X+x*R,Y+y*R);for(let j=0;j<=10;j++){const e=(j/5-1)*R/F;G.addColorStop(j/10,shade(Math.asin(Math.max(-1,Math.min(1,(f[2]+e*l)/Math.hypot(1,e))))))}g.fillStyle=G}
    g.fillRect(0,0,W,H);
    if(dark>.2&&!blind)for(const o of MW){const p=P(o.v),R=F*Math.tan(o.w*D)*1.5;if(inside(p,R)){g.globalAlpha=o.a*.105*dark;g.drawImage(haze(),p[0]-R,p[1]-R,2*R,2*R)}}g.globalAlpha=1}
  shown=[];const bright=.5+.5*dark,lines=[];
  // Sternbildlinien aufs Bild bringen und das nächste zur Bildmitte suchen
  let best=null,bd=Math.min(W,H)*.44;
  for(const o of FIG){o.px=null;const l=[];let d=1e9,n=0;
    for(const[a,b,fa,fb,ia,ib]of o.seg){let za=dot(a,f),zb=dot(b,f);if(za<.1&&zb<.1)continue;let v=a,w=b;if(za<.1||zb<.1){const m=(.101-za)/(zb-za),c=a.map((x,j)=>x+(b[j]-x)*m);if(za<.1)v=c;else w=c}
      const p=P(v),q=P(w);if(!p||!q||Math.max(p[0],q[0])<0||Math.min(p[0],q[0])>W||Math.max(p[1],q[1])<0||Math.min(p[1],q[1])>H)continue;
      const dx=q[0]-p[0],dy=q[1]-p[1],L=Math.hypot(dx,dy)||1,m=Math.max(0,Math.min(1,((X-p[0])*dx+(Y-p[1])*dy)/L/L));d=Math.min(d,Math.hypot(p[0]+dx*m-X,p[1]+dy*m-Y));
      const e=Math.min(6,L*.2),ga=fa?e/L:0,gb=fb?e/L:0;l.push([p[0]+dx*ga,p[1]+dy*ga,q[0]-dx*gb,q[1]-dy*gb,ia,ib])}
    if(!l.length)continue;o.px=l;o.d=d;lines.push(o);const k=d+(o.rank-1)*16-(o===aimF?20:0);if(k<bd){bd=k;best=o}}
  // Planeten und die hellsten Sterne gehen vor, wenn man genau darauf zielt; alle anderen per Tippen
  let obj=null,od=1;for(const l of[BOD,STA,DEE])for(const o of l){o.p=null;if(!o.on)continue;const p=P(o.v);if(!inside(p,20))continue;o.p=p;const R=o.k===4?44:o.k===3?14:o.m<1.4?24:o.n==='Polarstern'?20:0;if(!R)continue;const k=Math.hypot(p[0]-X,p[1]-Y)/(R*Math.max(1,Math.min(2,F/900)))-(o===aimO?.25:0);if(k<od){od=k;obj=o}}
  if(hold&&(hold.k===1?hold.px:hold.p)){if(hold.k===1){best=hold;obj=null}else obj=hold}
  aimF=blind?null:goal?goal.k===1?goal:null:obj?.k===2?obj.in:best;aimO=blind?null:goal?goal.k===1?null:goal:obj;
  g.lineCap='round';
  for(const o of lines){const T=o===aimF;g.beginPath();for(const q of o.px){g.moveTo(q[0],q[1]);g.lineTo(q[2],q[3])}g.lineWidth=T?2:1.2;g.strokeStyle=T?`rgba(255,210,31,${.85*bright})`:`rgba(150,182,232,${[.55,.42,.28][o.rank-1]*bright})`;g.stroke()}
  // Sterne: heller = größer
  const lim=Math.min(6,4.9+2.2*Math.log10(Math.max(1,F/520))),V=s.S,mag=Sterne.mag,fr=s.free,q=blind?.5:bright;
  for(let i=0,j=0;i<Sterne.N;i++,j+=3){const m=mag[i];if(m>lim)break;if(!fr[i])continue;const z=V[j]*f[0]+V[j+1]*f[1]+V[j+2]*f[2];if(z<.1)continue;
    const x=X+F*(V[j]*r[0]+V[j+1]*r[1]+V[j+2]*r[2])/z,y=Y-F*(V[j]*u[0]+V[j+1]*u[1]+V[j+2]*u[2])/z;if(x<-8||x>W+8||y<-8||y>H+8)continue;
    const R=.3+3.1*10**(-.15*m),c=tint(i);if(m<1.8)glow(c,x,y,R*3.4,.5*q);
    g.fillStyle=`rgba(${c},${(m<3?1:1-(m-3)*.24)*q})`;g.beginPath();g.arc(x,y,R,0,7);g.fill()}
  for(const o of DEE)if(o.p)glow('190,205,235',o.p[0],o.p[1],Math.max(7,F*o.r*D),.5*q);
  for(const o of BOD)if(o.p){const[x,y]=o.p;
    if(o.n==='Sonne'){glow('255,232,160',x,y,60,.9);g.fillStyle='#fff3c4';g.beginPath();g.arc(x,y,Math.max(11,F*.0047),0,7);g.fill()}
    else if(o.n==='Mond')moonAt(o,x,y,Math.max(11,F*.0045));
    else{const R=1.6+2.4*10**(-.13*(o.m+1));glow(hex(o.c),x,y,R*3.6,.55*q);g.fillStyle=o.c;g.globalAlpha=Math.max(.6,q);g.beginPath();g.arc(x,y,R,0,7);g.fill();g.globalAlpha=1}}
  // Berge davor
  if(!cam){if(s.k)for(let b=BANDS.length-1;b>=0;b--)ground(ridge(scene.sil[b]),NEAR[b]);else ground(ridge(FLAT),'#070d15')}
  else if(s.k){g.beginPath();const m=Math.round(yaw/TAU*N),h=half();trail(s.k,-1,m-h,2*h+1);ink(1.6,'rgba(255,210,31,.75)','rgba(0,0,0,.3)')}
  if(!blind)names(P,inside,low,dark);
  compass();if(goal&&!blind)lead(t,P,low);else skyCard(aimO||aimF,blind)}
const FLAT=new Float32Array(N),hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join();
function ground(p,c){if(p.length<2)return;const l=Math.hypot(view.r[2],view.u[2])||1,x=-view.r[2]/l*H*3,y=view.u[2]/l*H*3,a=p[0],z=p[p.length-1];path(p);g.lineTo(z[0]+x,z[1]+y);g.lineTo(a[0]+x,a[1]+y);g.closePath();g.fillStyle=c;g.fill();path(p);g.lineWidth=1;g.strokeStyle='rgba(170,195,230,.2)';g.stroke()}
function moonAt(o,x,y,R){const S=BOD[0].v,d=dot(S,o.v),v=S.map((a,i)=>a-o.v[i]*d),w=Math.atan2(-dot(v,view.u),dot(v,view.r)),c=2*o.lit-1; // beleuchtete Seite zeigt zur Sonne
  glow('225,228,235',x,y,R*3,.35*o.lit+.08);g.save();g.translate(x,y);g.rotate(w);g.fillStyle='#29323f';g.beginPath();g.arc(0,0,R,0,7);g.fill();
  g.fillStyle='#f4f1e6';g.beginPath();g.arc(0,0,R,-Math.PI/2,Math.PI/2);g.ellipse(0,0,R*Math.abs(c),R,0,Math.PI/2,-Math.PI/2,c<0);g.fill();g.restore()}
// Namen, die wichtigsten zuerst; was nicht mehr hinpasst, bleibt weg
function names(P,inside,low,dark){
  const bright=.8+.2*dark,halo=`rgba(4,8,16,${.3+.42*dark})`,top=uiTop,put=(txt,font,h,spots,color,o)=>{g.font=font;const w=g.measureText(txt).width;
    for(const[x0,y,al]of spots){const x=Math.max(5,Math.min(W-w-5,al==='l'?x0:x0-w/2));if(al==='l'&&Math.abs(x-x0)>1||y-h<top||y>low)continue;if(shown.some(b=>x<b.x+b.w+5&&x+w+5>b.x&&y-h<b.y+2&&y+2>b.y-b.h))continue;
      shown.push({x,y,w,h,o});g.textAlign='left';g.textBaseline='alphabetic';g.lineJoin='round';g.lineWidth=3.5;g.strokeStyle=halo;g.strokeText(txt,x,y);g.fillStyle=color;g.fillText(txt,x,y);return true}return false};
  const round=(p,d)=>[[p[0]+d,p[1]+5,'l'],[p[0],p[1]-d-2],[p[0],p[1]+d+14]],F1='700 18px '+FONT,F2='600 16px '+FONT,F3='500 14px '+FONT;
  const mark=o=>{const p=o.p,R=o.k===4&&(o.n==='Mond'||o.n==='Sonne')?20:14;g.beginPath();g.arc(p[0],p[1],R,0,7);g.lineWidth=2;g.strokeStyle='#ffd21f';g.stroke()};
  if(aimO?.p)mark(aimO);if(goal?.p&&goal!==aimO)mark(goal);
  for(const o of BOD)if(o.p){const R=o.n==='Mond'||o.n==='Sonne'?15:6;shown.push({x:o.p[0]-R,y:o.p[1]+R,w:2*R,h:2*R,o})}             // Mond und Planeten nicht überschreiben
  const body=o=>put(o.n,o===aimO?F1:F2,o===aimO?17:15,round(o.p,o.n==='Mond'||o.n==='Sonne'?24:o===aimO?20:13),o===aimO?'#ffd21f':'#ffe9c2',o);
  if(aimO?.p)body(aimO);
  const figure=o=>{let p=o.on?P(o.v):null;if(!inside(p,-24)||p[1]>low-4||p[1]<top+16){let x=0,y=0,n=0;for(const q of o.px)for(let j=0;j<4;j+=2)if(q[j]>0&&q[j]<W&&q[j+1]>top&&q[j+1]<low){x+=q[j];y+=q[j+1];n++}if(n<4&&!(o===aimF&&n))return;p=[x/n,y/n]}
    const T=o===aimF&&!(aimO&&aimO.k!==2),[x,y]=p;put(o.n,T?F1:o.rank<3?F2:F3,T?17:14,[[x,y],[x,y-22],[x,y+22],[x,y-44],[x,y+44]],T?'#ffd21f':`rgba(176,199,235,${[.95,.85,.65][o.rank-1]*bright})`,o)};
  if(aimF?.px)figure(aimF);
  for(const o of BOD)if(o.p&&o!==aimO)body(o);
  for(const o of FIG.filter(o=>o.px&&o!==aimF).sort((a,b)=>a.rank-b.rank||b.w-a.w))figure(o);
  const big=F>1100;for(const o of STA)if(o.p&&o!==aimO&&(o.m<1.4||o.n==='Polarstern'||o.in===aimF&&o.m<(big?4.2:2.6)||big&&o.m<2.6))put(o.n,F3,12,round(o.p,9),`rgba(226,232,242,${.8*bright})`,o);
  for(const o of DEE)if(o.p&&o!==aimO)put(o.n,F3,12,round(o.p,12),`rgba(190,205,235,${.7*bright})`,o);
  const z=P([0,0,1]);if(inside(z,-10)&&z[1]>top&&z[1]<low){g.strokeStyle='rgba(176,199,235,.5)';g.lineWidth=1;g.beginPath();g.moveTo(z[0]-5,z[1]);g.lineTo(z[0]+5,z[1]);g.moveTo(z[0],z[1]-5);g.lineTo(z[0],z[1]+5);g.stroke();put('Zenit',F3,12,round(z,9),'rgba(176,199,235,.7)',null)}
  if(hilly()){let n=0;for(const p of scene.vis){if(n>3)break;const q=proj(p.az,p.alt);if(!q||q[0]<10||q[0]>W-10||q[1]<top||q[1]>low-14)continue;if(put(p.n,F3,12,[[q[0],q[1]+20]],'rgba(154,176,204,.9)',null)){n++;g.fillStyle='rgba(154,176,204,.9)';g.beginPath();g.moveTo(q[0]-4,q[1]+7);g.lineTo(q[0]+4,q[1]+7);g.lineTo(q[0],q[1]+1);g.fill()}}}}
// Pfeil zum gesuchten Objekt
function lead(t,P,low){const v=goal.v,X=W/2,Y=H/2,x=dot(v,view.r),y=-dot(v,view.u),a=Math.acos(Math.max(-1,Math.min(1,dot(v,view.f)))),w=Math.atan2(y,x),deg=Math.round(a/D),p=P(v);
  const seen=p&&p[0]>30&&p[0]<W-30&&p[1]>uiTop+20&&p[1]<low-10;
  if(!seen){const R=Math.min(W,H)*.3;g.save();g.translate(X+R*Math.cos(w),Y+R*Math.sin(w));g.rotate(w);g.beginPath();g.moveTo(26,0);g.lineTo(-10,-19);g.lineTo(-3,-6);g.lineTo(-30,-6);g.lineTo(-30,6);g.lineTo(-3,6);g.lineTo(-10,19);g.closePath();g.lineJoin='round';g.lineWidth=6;g.strokeStyle='rgba(4,8,16,.7)';g.stroke();g.fillStyle='#ffd21f';g.fill();g.restore()}
  const side=Math.abs(x)>Math.abs(y)?(x<0?'nach links':'nach rechts'):y<0?'höher':'tiefer';skyCard(goal,seen?'im Bild':`noch ${deg}° ${side}`);
  if(a<9*D){goalT||=t;if(t-goalT>900){hold=goal;goal=null;card='';skyStatus()}}else goalT=0}
function aim(o){goal=o;goalT=0;hold=null;card='';skyStatus()}
// Tippen wählt, was unter dem Finger liegt; noch einmal tippen löst die Auswahl
function skyTap(x,y){if(goal)return;let b=null,bd=1;const near=(o,d)=>{if(o&&d<bd){bd=d;b=o}};for(const q of shown)if(q.o&&x>q.x-8&&x<q.x+q.w+8&&y>q.y-q.h-10&&y<q.y+10)near(q.o,.5);
  for(const l of[BOD,STA,DEE])for(const o of l)if(o.p&&(o.k!==2||o.m<2.6||o.in===aimF))near(o,Math.hypot(o.p[0]-x,o.p[1]-y)/30);
  if(!b)for(const o of FIG)for(const q of o.px||[]){const dx=q[2]-q[0],dy=q[3]-q[1],m=Math.max(0,Math.min(1,((x-q[0])*dx+(y-q[1])*dy)/(dx*dx+dy*dy||1)));near(o,Math.hypot(q[0]+dx*m-x,q[1]+dy*m-y)/24)}
  hold=b===hold?null:b;card=''}
// Liste für „Suchen“
function skyList(){hT=-1e9;heaven(performance.now());const L=$('fliste'),dim=hs.sun<-10,n=mornAt(),night=nightAt();L.textContent='';
  if(!dim&&night)L.append(el('p',`Es ist zu hell. Sternbilder siehst du ab etwa ${clock(Math.round(night/3e5)*3e5)} Uhr. Hier steht, was jetzt am Himmel ist.`));
  const line=(o,t,go)=>{const b=el(go?'button':'div');b.className='zeile';const q=el('b',o.n);if(o.sub)q.append(el('small',o.sub));b.append(q,el('span',t));if(go)b.onclick=()=>{$('finde').hidden=true;aim(o)};return b},part=(h,l)=>{if(l.length)L.append(el('h2',h),...l)};
  const now=o=>o.k===1?o.on&&o.part>.5&&al0(o.v)>4*D:o.on,eye=o=>(o.w||1)*Math.sin(al0(o.v))**.7,high=l=>l.filter(now).sort((a,b)=>(a.rank||0)-(b.rank||0)||eye(b)-eye(a)).map(o=>line(o,place(o),true));
  const pl=BOD.filter(o=>o.n!=='Sonne'&&(o.n!=='Merkur'||o.away>14)&&(o.n==='Mond'||o.away>8)),st=STA.filter(o=>o.m<1.5||o.n==='Polarstern');
  part('Mond und Planeten',high(pl));part('Sternbilder',high(FIG));part('Helle Sterne',high(st));part('Sternhaufen und Nebel',high(DEE));
  const soon=[...pl,...FIG.filter(o=>o.rank<3),...st].filter(o=>!now(o)&&!(o.k===1&&o.on)).map(o=>[o,course(o)]).filter(([,c])=>!c.first&&c.t&&(!dim||!n||c.t<n)).sort((a,b)=>a[1].t-b[1].t);
  part(dim?'Kommen heute Nacht noch':'Kommen später',soon.map(([o,c])=>line(o,`ab ${clock(o.k===1?Math.round(c.t/6e5)*6e5:c.t)} Uhr, ${dir(c.az)}`)));L.scrollTop=0}
$('findzu').onclick=()=>$('finde').hidden=true;
function setTime(m){tOff=m;$('zreg').value=m;hT=-1e9;card='';minute='';if(sky&&view)heaven(performance.now())}
$('zreg').oninput=()=>setTime(+$('zreg').value);$('zjetzt').onclick=()=>setTime(0);
// Umschalten zwischen Bergen und Sternen. Die Sensorfreigabe verlangt iOS direkt aus dem Tippen heraus
async function setSky(on){
  if(sky===on)return;sky=on;goal=hold=null;card='';say();$('zeit').hidden=true;tOff=0;minute='';hs=null;hT=-1e9;document.body.classList.toggle('nacht',on);$('mberg').setAttribute('aria-pressed',!on);$('mstern').setAttribute('aria-pressed',on);$('weg').hidden=true;
  cv.setAttribute('aria-label',on?'Sternhimmel mit Namen':'Bergpanorama mit Gipfelnamen');
  if(!on){const out=abroad;live=false;abroad=null;if(!cam){unlisten();stopGPS();pitch=Math.max(-.3,Math.min(.3,pitch));panFov=62}else if(out)runGPS();buttons();chip();return status()}
  if(photo)closePhoto();if(frozen)setFrozen(false);if(LOC.on)LOC.on=LOC.hide=false;if(!cam)panFov=62;live=true;buttons();
  const DO=window.DeviceOrientationEvent,allow=!cam&&DO?.requestPermission?DO.requestPermission().catch(()=>'denied'):null;
  if(!sens){heaven(performance.now());const b=FIG.filter(o=>o.on&&al0(o.v)>.3&&al0(o.v)<1.05).sort((a,b)=>b.w-a.w)[0];pitch=.5;if(b){yaw=az0(b.v);pitch=al0(b.v)}} // zu Beginn auf das hellste Sternbild schauen
  chip();skyStatus();const a=allow?await allow:'granted';if(!sky)return;
  if(!cam){listen();if(gpsOK&&!manual)runGPS()}
  setTimeout(()=>{if(!sky)return;if(!sens)say(a==='granted'?'Keine Bewegungssensoren gefunden. Zieh mit dem Finger, um dich umzusehen.':'Die Bewegungssensoren sind nicht freigegeben. Zieh mit dem Finger, um dich umzusehen, oder öffne die App neu und erlaube sie.',[],9000);
    else if(!store.get('sterne',0)&&$('msg').hidden){store.set('sterne',1);say('Halte das Handy vor den Himmel. Steht er etwas versetzt, zieh ihn mit dem Finger zurecht.',[],9000)}},1800)}
$('mberg').onclick=()=>setSky(false);$('mstern').onclick=()=>setSky(true);

size();buttons();requestAnimationFrame(draw);
build().catch(e=>{console.error(e);say('Das Panorama konnte nicht berechnet werden.',[['Erneut laden',build]])});
window.__t={setSky,skyList,setTime,aim,course,when,behind,BOD,STA,FIG,DEE,get h(){return{sky,live,hs,goal,hold,aimF,aimO,abroad,shown,haveDir,kAcc}},onOri,exif,AL,FO,LOC,around,find,grab,get s(){return{yaw,pitch,view,scene,sens,offYaw,offPitch,turn,fov,F,target,boxes,pos,om,photo,cam,roll}}};
}

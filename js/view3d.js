// 三世紀の推定地形を立体で描く。1単位 = 1km。x は東、z は南。
import * as THREE from './vendor/three.module.min.js';
const WK = 1242, HK = 905;
const VERT = `
uniform sampler2D tD; uniform vec2 uC; uniform float uR, uEx; varying vec3 vP; varying float vF;
float hgt(vec2 p){ vec3 d=texture2D(tD,p/vec2(${WK}.,${HK}.)).rgb; float s=(d.g-.5)*16.; return d.r*d.r*2.5*uEx*smoothstep(.0,.5,s); }
void main(){ vec2 q=position.xy; q=sign(q)*(.22*abs(q)+.78*abs(q)*abs(q)*abs(q)); vec2 w=uC+q*uR; vP=vec3(w.x,hgt(w),w.y);
 vec4 m=viewMatrix*vec4(vP,1.); vF=-m.z; gl_Position=projectionMatrix*m; }`;
const FRAG = `
uniform sampler2D tD,tN,tF,tC; uniform float uT,uD,uEx,uStorm,uNight; uniform vec3 uCam,uSun,uSunC,uAmb,uHaze,uFire; uniform vec4 uSe; varying vec3 vP; varying float vF;
const vec2 S=vec2(${WK}.,${HK}.); const mat2 R1=mat2(.80,.60,-.60,.80), R2=mat2(-.52,.854,-.854,-.52);
float hh(vec2 p){ vec3 d=texture2D(tD,p/S).rgb; return d.r*d.r*2.5*uEx*smoothstep(.0,.5,(d.g-.5)*16.); }
void main(){
 vec2 p=vP.xz; vec3 d=texture2D(tD,p/S).rgb; float sd=(d.g-.5)*16., rv=(d.b-.5)*6., m=d.r*d.r*2500.; vec3 L=uSun;
 float n1=texture2D(tN,R1*p*.021).r, n2=texture2D(tN,R2*p*.13+.3).r, n3=texture2D(tN,p*.71).r; float near=1.-smoothstep(12.,90.,uD), mid=1.-smoothstep(120.,330.,uD);
 sd+=(n2-.5)*.45+(n3-.5)*.16*near; vec3 V=normalize(uCam-vP), lit=uAmb+uSunC*.62; vec3 c;
 float e=max(.55,uD*.0035); float h0=hh(p),hx=hh(p+vec2(e,0)),hz=hh(p+vec2(0,e));
#ifdef HQ
 float hx2=hh(p-vec2(e,0)),hz2=hh(p-vec2(0,e));
#else
 float hx2=2.*h0-hx,hz2=2.*h0-hz;
#endif

 vec3 N=normalize(vec3(hx2-hx,2.*e,hz2-hz)); float slope=1.-N.y;
 // 樹冠。視点の高さに合わせて粒の大きさを段階的に替える
 float lv=log2(max(uD,14.)/30.), lk=floor(lv), cs=1./(8.6*exp2(lk)); vec4 cr=mix(texture2D(tC,R1*p*cs),texture2D(tC,R1*p*cs*.5),smoothstep(.45,1.,lv-lk));
 float f=smoothstep(12.,80.,m+(n1-.5)*80.+(n2-.5)*60.+slope*260.+(cr.r-.5)*26.);
 // 陸の色: 春夏秋冬。照葉樹(常緑)と落葉樹がまじる
 vec3 plain=mix(vec3(.36,.43,.19),vec3(.46,.47,.26),n1)*uSe.x+mix(vec3(.24,.38,.12),vec3(.35,.44,.17),n1)*uSe.y+mix(vec3(.66,.52,.21),vec3(.50,.45,.20),n1)*uSe.z+mix(vec3(.52,.45,.31),vec3(.43,.40,.27),n1)*uSe.w;
 plain*=.80+.40*n3; float share=.26+.40*smoothstep(150.,800.,m)+(n2-.5)*.5, dec=clamp((cr.g-.5)*2.6*mid+share,0.,1.), q=fract(cr.g*7.+n2);
 vec3 ever=mix(vec3(.085,.17,.075),vec3(.16,.26,.10),n2), fall=mix(vec3(.62,.17,.07),vec3(.76,.50,.12),smoothstep(.2,.8,q));
 vec3 leaf=mix(vec3(.23,.35,.11),vec3(.32,.42,.17),q)*uSe.x+vec3(.13,.25,.08)*uSe.y+fall*uSe.z+mix(vec3(.30,.25,.20),vec3(.38,.32,.25),q)*uSe.w;
 leaf=mix(leaf,vec3(.74,.55,.57),uSe.x*.85*smoothstep(.90,.95,cr.g)*smoothstep(700.,300.,m)*mid);
 vec3 forest=mix(ever,leaf,dec), rock=mix(vec3(.38,.36,.31),vec3(.52,.50,.45),n3);
 forest*=mix(1.,.42+.86*cr.r,mid);
 vec3 g=mix(plain,forest,f); g=mix(g,rock,smoothstep(1500.,2100.,m+(n2-.5)*500.)*.8+smoothstep(.42,.62,slope)*.35);
 float north=smoothstep(640.,120.,p.y), snow=uSe.w*smoothstep(.30,.62,m/1100.+north*.45+(n1-.5)*.75+(n2-.5)*.5-slope*.5-.03)*(1.-f*.35*(1.-cr.r));
 g=mix(vec3(.80,.73,.55),g,smoothstep(.10,.55,sd+(n3-.5)*.2)); g=mix(g,vec3(.80,.84,.90),snow*smoothstep(.2,.9,sd)*.84);
#ifdef HQ
 vec2 bn=vec2(texture2D(tN,p*1.9).r-texture2D(tN,p*1.9+.012).r,texture2D(tN,p*1.9).r-texture2D(tN,p*1.9+vec2(0,.012)).r)*near*2.;
#else
 vec2 bn=vec2((n3-.5)*near*.35,(n2-.5)*near*.35);
#endif
 vec2 cn=transpose(R1)*(cr.ba*2.-1.)*f*mid*.95; vec3 N2=normalize(N+vec3(bn.x+cn.x,0,bn.y+cn.y)); float df=max(dot(N2,L),0.);
#ifdef HQ
 float sh=0.; for(int i=1;i<5;i++){ float t=e*float(i)*1.5; sh=max(sh,hh(p+L.xz*t)-h0-L.y*t*1.05); } df*=1.-smoothstep(0.,e*.9,sh)*.75;
#endif
 float cl=smoothstep(.48,.70,texture2D(tN,p*.0065+vec2(uT*.0022,uT*.0009)).r)*.38*(1.-smoothstep(250.,600.,uD)); df*=1.-cl;
 float ao=clamp(.5+(h0*4.-hx-hz-hx2-hz2)/(e*1.6),.35,1.15)*mix(1.,.55+.6*cr.r,f*mid);
 g*=uSunC*df*1.16+uAmb*ao;
 // 川
 float w=max(fwidth(rv),.03); float r=smoothstep(-w,w,rv+.05+(n3-.5)*.10*near); vec3 rc=mix(vec3(.14,.31,.34)*lit,uHaze*.86,pow(1.-V.y,3.))*(.8+.35*n2); g=mix(g,rc,r*step(.05,sd));
 // 海
 float dp=clamp(m/2500.,0.,1.), off=clamp(-sd/8.,0.,1.);
 vec3 s=mix(vec3(.20,.52,.50),vec3(.055,.27,.36),smoothstep(0.,.35,off)); s=mix(s,vec3(.02,.13,.24),smoothstep(.02,.45,sqrt(dp)*off+dp)); s=mix(s,vec3(.015,.07,.15),smoothstep(.35,.95,sqrt(dp)));
 s=mix(s,dot(s,vec3(.3,.5,.2))*vec3(.82,.98,1.10),uSe.w*.45+uStorm*.4)*(1.+uSe.y*.12);
 float sc=1./max(1.,uD*.05); vec2 a=p*sc*.5; float t=uT*.02;
 vec3 w1=texture2D(tN,R1*a+vec2(t,t*.6)).rgb-.5, w2=texture2D(tN,R2*a*2.17-vec2(t*1.3,-t)).rgb-.5; vec2 wn=w1.rg+w2.rg;
#ifdef HQ
 wn+=(texture2D(tN,a*5.3+vec2(-t*2.,t*1.4)).rg-.5)*.8*mid;
#endif
 vec3 WN=normalize(vec3(wn.x*(.5+uStorm*.5),1.,wn.y*(.5+uStorm*.5)));
 float fr=pow(1.-max(dot(V,WN),0.),4.); s*=(1.08+.55*(wn.x+wn.y)*(1.-.6*smoothstep(80.,400.,uD)))*lit; s=mix(s,uHaze*.95,fr*.66); s*=1.-cl*.45;
 float gl=max(dot(reflect(-L,WN),V),0.); s+=uSunC*(pow(gl,150.)*.55+pow(gl,18.)*.10)*(1.-smoothstep(60.,260.,uD));
 float fo=smoothstep(-.9,-.02,sd)*smoothstep(.45,.75,texture2D(tN,vec2(sd*.55+uT*.05,n1*2.)+p*.05).r+smoothstep(-.28,0.,sd)*.35)+uStorm*smoothstep(.16,.30,w1.r+w2.g)*.5; s=mix(s,vec3(.88,.94,.92)*min(lit,vec3(1.)),clamp(fo,0.,1.)*.75*(1.-smoothstep(60.,420.,uD)));
 float aa=max(fwidth(sd),.02); c=mix(s,g,smoothstep(-aa,aa,sd));
 // 一行のたいまつ
 vec2 fd=(p-uFire.xy)/(uD*.16); c+=c*vec3(3.4,1.9,.8)*exp(-dot(fd,fd)*3.)*uFire.z;
 // 未踏の霞と遠景
 float un=texture2D(tF,p/S).a; float ms=texture2D(tN,p*.006+vec2(uT*.0016,0.)).r; float gr=dot(c,vec3(.3,.55,.15)); c=mix(c,mix(vec3(gr),vec3(.80,.83,.79)*min(lit,vec3(1.)),.50+.22*(ms-.5)),un*1.35*clamp(.45+uD/500.,.0,.82));
 vec3 hz1=mix(uHaze,uHaze*vec3(.30,.33,.38),uStorm); c=mix(c,c*vec3(.45,.52,.60),uStorm*.75);
 c=mix(c,hz1,smoothstep(1.1,3.8,vF/uD)*.95); vec2 ed=min(p,S-p); c=mix(hz1,c,smoothstep(-30.,6.,min(ed.x,ed.y)));
 c=clamp(c,0.,1.); c=mix(c,c*c*(3.-2.*c),.28); gl_FragColor=vec4(c,1.); }`;
// 煙・灯・舞うもの
const PV = `attribute vec4 aS; uniform float uT,uPx,uV,uMode; uniform vec3 uBox; varying float vA; varying vec2 vR;
void main(){ vec4 m;
 if(uMode<.5){ float k=fract(uT*.11+aS.x); m=viewMatrix*vec4(position+vec3(k*k*2.4+sin(k*7.+aS.x*9.)*.15,k*4.6+.8,-k*.5)*uV,1.); vA=sin(k*3.14159)*(1.-k*.6); gl_PointSize=uPx*uV*(.5+k*2.1)/-m.z; }
 else if(uMode<1.5){ m=viewMatrix*vec4(position+vec3(0.,.5*uV,0.),1.); vA=.82+.18*sin(uT*9.+aS.x*40.)*sin(uT*5.3+aS.x*17.); gl_PointSize=max(uPx*uV*6./-m.z,9.); }
 else { vec3 q=fract(aS.xyz+vec3(.035+.03*aS.w,-uBox.y*(.7+.6*aS.w),.02)*uT+vec3(sin(uT*.8+aS.w*30.)*.02,0.,0.)); m=vec4((q.x-.5)*2.4,(q.y-.5)*1.7,-(.35+q.z*.8),1.); vA=smoothstep(0.,.1,q.y)*smoothstep(1.,.9,q.y); m.xyz*=uBox.z; gl_PointSize=uPx*uV*(.6+.8*aS.w)/(.35+q.z*.8); }
 vR=vec2(cos(uT*(1.+aS.w*2.)+aS.x*20.),sin(uT*(1.+aS.w*2.)+aS.x*20.)); gl_Position=projectionMatrix*m; }`;
const PF = `uniform vec3 uC,uC2; uniform float uA,uMode,uBoxS; varying float vA; varying vec2 vR;
void main(){ vec2 q=gl_PointCoord*2.-1.; float a; vec3 c=uC;
 if(uMode<1.5){ a=max(0.,1.-dot(q,q)); a*=a; } else { q=vec2(q.x*vR.x-q.y*vR.y,q.x*vR.y+q.y*vR.x); q.y*=uBoxS; a=1.-smoothstep(.75,1.,length(q)); c=mix(uC,uC2,step(0.,vR.x*vR.y)); }
 gl_FragColor=vec4(c,a*vA*uA); if(gl_FragColor.a<.01) discard; }`;
// 一日の光。[時, 日の色, 空の光, 空の色]。0 = 夜明け
const SKY = [[0, [.95, .60, .42], [.27, .28, .38], [.90, .66, .54]], [.07, [1.25, .92, .66], [.30, .34, .43], [.90, .80, .72]], [.17, [1.24, 1.12, .92], [.30, .39, .50], [.70, .80, .83]], [.45, [1.24, 1.12, .90], [.30, .39, .50], [.70, .80, .83]], [.55, [1.34, .84, .48], [.32, .31, .40], [.93, .68, .46]], [.62, [1.10, .46, .24], [.27, .23, .36], [.82, .42, .32]], [.69, [.27, .36, .56], [.16, .22, .37], [.13, .16, .28]], [.92, [.27, .36, .56], [.16, .22, .37], [.10, .14, .25]], [1, [.95, .60, .42], [.27, .28, .38], [.90, .66, .54]]];
const sky = f => { let i = 0; while (SKY[i + 1][0] < f) i++; const a = SKY[i], b = SKY[i + 1], k = (f - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(n => a[n].map((v, j) => v + (b[n][j] - v) * k)); };
// 季節の重み [春,夏,秋,冬]。変わり目の五分の一でなだらかに移る
export const seasonW = s => { s = ((s % 4) + 4) % 4; const i = Math.floor(s), b = Math.max(0, (s - i - .8) / .2), w = [0, 0, 0, 0]; w[i] = 1 - b; w[(i + 1) % 4] += b; return w; };

// 部品を一つの形にまとめ、描画回数を減らす
function bake(parts) {
  const P = [], N = [], C = [], c = new THREE.Color(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const [geo, col, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    nm.getNormalMatrix(m); c.set(col); const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(c.r, c.g, c.b); }
  }
  const o = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) o.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return o;
}
const crown = (() => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .30 * (Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 437.5) % 1 - .5); p.setXYZ(i, x * k, y * k, z * k); n.setXYZ(i, x, y, z); } return g; })();
function shade(g) { const p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const k = .45 + .6 * Math.min(1, Math.max(0, (p.getY(i) - .25) / .95)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } return g; }
const box = new THREE.BoxGeometry(1, 1, 1), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n), ball = new THREE.SphereGeometry(1, 10, 8);
function person(robe, o = {}) {
  const p = [[cyl(.13, .34, 1.05, 12), robe, 0, .55, 0], [cyl(.24, .2, .34, 12), robe, 0, 1.12, 0], [cyl(.27, .27, .09, 12), o.belt || '#1d1b20', 0, .86, 0], [ball, o.skin || '#c98f63', 0, 1.45, 0, .17, .2, .17],
    [cyl(.07, .12, .62, 8), robe, -.27, .98, .1, 1, 1, 1, -.5, 0, -.25], [cyl(.07, .12, .62, 8), robe, .27, .98, .1, 1, 1, 1, -.5, 0, .25]];
  if (o.hat) p.push([cyl(.17, .19, .1, 10), '#17161b', 0, 1.6, 0], [box, '#17161b', 0, 1.74, -.02, .17, .24, .15]); else p.push([ball, '#1c1a1f', 0, 1.53, -.02, .18, .15, .18], [ball, '#1c1a1f', 0, 1.7, -.03, .07, .08, .07], [cyl(.185, .185, .05, 10), o.band || '#f5efd9', 0, 1.53, 0]);
  if (o.spear) p.push([cyl(.02, .02, 2.3, 6), '#6b4a2a', .42, 1.15, .22], [cyl(0, .06, .26, 6), '#cfd6d8', .42, 2.42, .22]);
  if (o.pack) p.push([box, '#c9a03c', 0, 1.08, -.33, .42, .4, .26]);
  return p;
}
const put = (parts, x, y, z, s = 1, ry = 0) => parts.map(([g, c, a = 0, b = 0, d = 0, sx = 1, sy = sx, sz = sx, rx = 0, r = 0, rz = 0]) => { const k = Math.cos(ry), n = Math.sin(ry); return [g, c, x + (a * k + d * n) * s, y + b * s, z + (d * k - a * n) * s, sx * s, sy * s, sz * s, rx, r + ry, rz]; });
function hullGeo() {
  const P = [], n = 14, sec = i => { const t = i / n * 2 - 1, w = .78 * Math.pow(1 - Math.abs(t) ** 2.6, .6), y = .62 + .75 * t * t; return [[-w, y, t * 3.1], [-w * .72, .15 + .35 * t * t, t * 2.8], [0, -.12 + .45 * t * t * t * t, t * 2.55], [w * .72, .15 + .35 * t * t, t * 2.8], [w, y, t * 3.1]]; };
  for (let i = 0; i < n; i++) { const a = sec(i), b = sec(i + 1); for (let k = 0; k < 4; k++) for (const v of [a[k], a[k + 1], b[k], a[k + 1], b[k + 1], b[k], a[k], b[k], a[k + 1], a[k + 1], b[k], b[k + 1]]) P.push(...v); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
function sailGeo() { const g = new THREE.PlaneGeometry(2.3, 2.7, 8, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, .42 * (1 - (p.getX(i) / 1.15) ** 2)); g.computeVertexNormals(); return g; }
function boatParts(sail, crew) {
  const h = hullGeo(), r = [[h, '#7a4a2a'], [box, '#9b6a3c', 0, .42, 0, 1.05, .06, 4.2], [cyl(.05, .07, 4, 8), '#4c3324', 0, 2.3, .3], [sailGeo(), sail, 0, 2.75, .34], [cyl(.035, .035, 2.5, 6), '#5a4224', 0, 4.1, .34, 1, 1, 1, 0, 0, Math.PI / 2], [cyl(.035, .035, 2.5, 6), '#5a4224', 0, 1.4, .34, 1, 1, 1, 0, 0, Math.PI / 2]];
  for (let i = 0; i < 4; i++) r.push([box, '#9c7f45', 0, 1.85 + i * .55, .75, 2, .03, .03]);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) r.push([cyl(.025, .025, 1.7, 5), '#5a4224', s * 1.15, .35, -1.5 + i * .85, 1, 1, 1, 0, 0, s * 1.05]);
  return r.concat(crew);
}
const HUT = [[cyl(.05, 1, 1.15, 14), '#a07f49', 0, .57, 0], [cyl(.06, .5, .6, 10), '#7f6236', 0, .98, 0, 1.05, 1, 1.05], [box, '#231a12', 0, .22, .84, .36, .46, .3]];
const roof = new THREE.CylinderGeometry(.75, .75, 1.7, 3, 1); roof.rotateX(Math.PI / 2); roof.rotateZ(Math.PI);roof.rotateZ(Math.PI/1);
const legs = (w, d, h, c = '#5a4224') => [-1, 1].flatMap(a => [-1, 1].map(b => [cyl(.06, .07, h, 6), c, a * w, h / 2, b * d]));
const STORE = [...legs(.45, .6, .9), [box, '#a98650', 0, 1.2, 0, 1.1, .62, 1.4], [cyl(.04, .95, .8, 4), '#7a5d30', 0, 1.9, 0, 1, 1, 1.15, 0, Math.PI / 4]];
const TOWER = [...legs(.42, .42, 2.3), [box, '#a98650', 0, 2.35, 0, 1.15, .12, 1.15], [box, '#8d6d3d', 0, 2.65, 0, 1.05, .45, 1.05], [cyl(.04, 1, .75, 4), '#7a5d30', 0, 3.3, 0, 1, 1, 1, 0, Math.PI / 4]];
function village() {
  const r = [...put(HUT, -1.6, 0, .6), ...put(HUT, 1.5, 0, 1, .85, .7), ...put(HUT, -.2, 0, 1.9, .8, -.4), ...put(HUT, 1.9, 0, -.9, .75, 1), ...put(STORE, -.1, 0, -.5, .85), ...put(STORE, -1.9, 0, -1.3, .75, .5), ...put(TOWER, .9, 0, -2, .8)];
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; if (Math.abs(a - Math.PI / 2) < .2) continue; r.push([cyl(.05, .07, .7, 5), '#6b5230', Math.cos(a) * 3.3, .3, Math.sin(a) * 3.1]); }
  return bake(r);
}
const flagGeo = () => { const g = new THREE.PlaneGeometry(1.7, 1, 8, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + .85) * 3.4) * .14); g.computeVertexNormals(); return bake([[g, '#c5402c', .88, 3.3, 0], [cyl(.05, .06, 4, 8), '#efe6cf', 0, 2, 0], [ball, '#e3b93f', 0, 4.05, 0, .12]]); };

export class View3D {
  constructor(canvas, fogCanvas, lite) {
    this.lite = lite; const R = this.r = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: 'high-performance' });
    this.pr = Math.min(devicePixelRatio || 1, lite ? 1.25 : 2); R.setPixelRatio(this.pr);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(42, 1, .1, 4000); this.v = { x: 600, z: 500, d: 700, yaw: 0 }; this.fogT = new THREE.CanvasTexture(fogCanvas); this.fogT.flipY = false; this.t = 0; this.slow = 0;
    this.season = 0; this.tod = .2; this.scene.background = new THREE.Color(); this.sun = new THREE.DirectionalLight('#fff', 2.1); this.hemi = new THREE.HemisphereLight('#fff', '#fff', 3.6); this.scene.add(this.sun, this.hemi); this.calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  }
  async load(blob) {
    const bm = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = this.tex = new THREE.Texture(bm); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const c = document.createElement('canvas'); c.width = 1242; c.height = 905; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0, 1242, 905); this.px = g.getImageData(0, 0, 1242, 905).data;
    const n = 256, d = new Uint8Array(n * n * 4), lat = k => { const a = Array.from({ length: k * k }, () => Math.random()); return (x, y) => { x = x / n * k; y = y / n * k; const i = x | 0, j = y | 0, s = q => q * q * (3 - 2 * q), u = s(x - i), v = s(y - j), f = (a_, b) => a[(b % k) * k + a_ % k]; return (f(i, j) * (1 - u) + f(i + 1, j) * u) * (1 - v) + (f(i, j + 1) * (1 - u) + f(i + 1, j + 1) * u) * v; }; };
    for (let ch = 0; ch < 3; ch++) { const o = [8, 16, 32, 64].map(lat); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d[(y * n + x) * 4 + ch] = 255 * (o[0](x, y) * .45 + o[1](x, y) * .28 + o[2](x, y) * .17 + o[3](x, y) * .1); }
    const nt = new THREE.DataTexture(d, n, n); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.magFilter = THREE.LinearFilter; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.generateMipmaps = true; nt.needsUpdate = true;
    const CN = this.lite ? 256 : 512, K = 24, cd = new Uint8Array(CN * CN * 4), ch = new Float32Array(CN * CN), cg = Array.from({ length: K * K }, () => [Math.random(), Math.random(), Math.random(), .75 + Math.random() * .5]);
    for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) { const u = x / CN * K, v = y / CN * K, i = u | 0, j = v | 0; let b = 9, r = 0; for (let q = -1; q < 2; q++) for (let k = -1; k < 2; k++) { const g = cg[((j + q + K) % K) * K + (i + k + K) % K], l = Math.hypot(i + k + g[0] - u, j + q + g[1] - v) / g[3]; if (l < b) { b = l; r = g[2]; } } const o = y * CN + x; ch[o] = Math.sqrt(Math.max(0, 1 - b * b * 1.35)); cd[o * 4] = 255 * ch[o]; cd[o * 4 + 1] = 255 * r; }
    for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) { const o = y * CN + x, k = CN / K * .22, gx = ch[y * CN + (x + CN - 1) % CN] - ch[y * CN + (x + 1) % CN], gy = ch[((y + CN - 1) % CN) * CN + x] - ch[((y + 1) % CN) * CN + x]; cd[o * 4 + 2] = 255 * Math.max(0, Math.min(1, .5 + gx * k)); cd[o * 4 + 3] = 255 * Math.max(0, Math.min(1, .5 + gy * k)); }
    const ct = new THREE.DataTexture(cd, CN, CN); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.magFilter = THREE.LinearFilter; ct.minFilter = THREE.LinearMipmapLinearFilter; ct.generateMipmaps = true; ct.anisotropy = this.lite ? 1 : 4; ct.needsUpdate = true;
    const N = this.lite ? 110 : 260, geo = new THREE.PlaneGeometry(2, 2, N, N);
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, defines: this.lite ? {} : { HQ: 1 }, uniforms: { tD: { value: t }, tN: { value: nt }, tF: { value: this.fogT }, uC: { value: new THREE.Vector2() }, uR: { value: 100 }, uEx: { value: 3 }, uT: { value: 0 }, uD: { value: 100 }, uStorm: { value: 0 }, uCam: { value: this.cam.position }, tC: { value: ct }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector3() }, uFire: { value: new THREE.Vector3() }, uNight: { value: 0 }, uSe: { value: new THREE.Vector4(1, 0, 0, 0) } } });
    const m = new THREE.Mesh(geo, this.mat); m.frustumCulled = false; this.scene.add(m); this.N = N;
    const M = this.lam = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), mesh = g => { const o = new THREE.Mesh(g, M); o.visible = false; o.frustumCulled = false; this.scene.add(o); return o; };
    const wei = (c, o) => person(c, { hat: 1, skin: '#d9a67a', ...o });
    this.boat = mesh(bake(boatParts('#ead9ad', [...put(wei('#8f2f2a'), 0, .45, 1.5, .8), ...put(wei('#3a4f7a'), -.3, .45, .9, .75), ...put(wei('#3e6a52'), .3, .45, .8, .75), ...put(person('#e6dcc0'), -.4, .45, -.6, .75, 1.5), ...put(person('#e6dcc0'), .4, .45, -.9, .75, -1.5), ...put(person('#6b5a42', { band: '#2b2320' }), 0, .6, -2.2, .7, 3)])));
    this.crew = [wei('#8f2f2a'), wei('#3a4f7a', { pack: 1 }), wei('#3e6a52'), wei('#7a5a2c', { pack: 1 }), person('#4a5560', { spear: 1, belt: '#a63a2a', band: '#59646e' }), person('#e6dcc0', { pack: 1 })].map(p => mesh(bake(p)));
    const fb = bake(boatParts('#3b2f33', [...put(person('#3b3340', { spear: 1, band: '#a63a2a' }), -.25, .45, 1.4, .85), ...put(person('#4a3b2e', { spear: 1, band: '#a63a2a' }), .3, .45, .7, .85), ...put(person('#3b3340', { band: '#a63a2a' }), 0, .45, -1, .8)])), fp = bake(person('#3b3340', { spear: 1, band: '#a63a2a' }));
    this.fBoats = [mesh(fb), mesh(fb)]; this.fMen = Array.from({ length: 6 }, () => mesh(fp));
    const arrow = bake([[cyl(.02, .02, 1, 5), '#e8d7a8', 0, 0, 0, 1, 1, 1, Math.PI / 2]]); this.arrows = Array.from({ length: 14 }, () => mesh(arrow));
    this.vil = new THREE.InstancedMesh(village(), M, 60); this.vil.count = 0; this.vil.frustumCulled = false; this.scene.add(this.vil);
    this.flagG = flagGeo(); this.flags = [];
    const tree = shade(bake([[cyl(.05, .09, .4, 5), '#6a5644', 0, .2, 0], [crown, '#d8d8d8', 0, .64, 0, .5, .42, .5], [crown, '#f2f2f2', .27, .82, .16, .33, .31, .35, 0, 1], [crown, '#c4c4c4', -.3, .74, -.14, .35, .33, .33, 0, 2], [crown, '#ffffff', -.04, 1.0, .04, .31, .27, .31, 0, 3]])), pine = shade(bake([[cyl(.04, .08, .5, 5), '#7a5a48', 0, .25, 0], [cyl(.0, .44, .62, 7), '#d0d0d0', 0, .6, 0], [cyl(0, .35, .55, 7), '#e8e8e8', 0, .92, 0, 1, 1, 1, 0, .5], [cyl(0, .24, .46, 7), '#ffffff', 0, 1.24, 0, 1, 1, 1, 0, 1]]));
    const inst = (g, n, m = M) => { const o = new THREE.InstancedMesh(g, m, n); o.count = 0; o.frustumCulled = false; this.scene.add(o); return o; }, TN = this.lite ? 420 : 2600;
    const disc = new THREE.CircleGeometry(1, this.lite ? 8 : 14); disc.rotateX(-Math.PI / 2); this.shm = new THREE.MeshBasicMaterial({ color: '#0b1512', transparent: true, opacity: .3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.trees = inst(tree, TN); this.pines = inst(pine, TN); this.shT = inst(disc, TN, this.shm); this.shP = inst(disc, 80, this.shm); this.tk = '';
    this.field = inst(bake([[box, '#6f5b3c', 0, .02, 0, 2, .07, 1.5], [box, '#ffffff', -.48, .04, 0, .88, .07, 1.32], [box, '#ececec', .48, .04, 0, .88, .07, 1.32]]), 240);
    // 煙(0) 灯(1) 花びら・落ち葉・雪(2)
    const pts = (n, mode, blend) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, () => Math.random()), 4)); const m = new THREE.ShaderMaterial({ vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, depthTest: mode < 1.5, blending: blend || THREE.NormalBlending, uniforms: { uT: { value: 0 }, uPx: { value: 1 }, uV: { value: 1 }, uMode: { value: mode }, uBox: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3() }, uC2: { value: new THREE.Vector3() }, uA: { value: 1 }, uBoxS: { value: 1 } } }), o = new THREE.Points(g, m); o.frustumCulled = false; o.visible = false; this.scene.add(o); return o; };
    this.smoke = pts(60 * 5, 0); this.fires = pts(60, 1, THREE.AdditiveBlending); this.air = pts(this.lite ? 70 : 220, 2); this.airA = 0; this.old = null;
    this.sites = []; this.party = { x: 0, z: 0, boat: false, ang: 0, go: false }; this.foe = null; this.noise = d;
  }
  raw(x, z) { const i = Math.max(0, Math.min(1241, x | 0)), j = Math.max(0, Math.min(904, z | 0)), k = (j * 1242 + i) * 4, p = this.px; return [p[k], (p[k + 1] / 255 - .5) * 16, (p[k + 2] / 255 - .5) * 6]; }
  height(x, z) { // 周囲4点を補間
    x -= .5; z -= .5; const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, f = (a, b) => { const r = this.raw(a, b), s = Math.max(0, Math.min(1, r[1] / .5)); return (r[0] / 255) ** 2 * 2.5 * this.ex * s * s * (3 - 2 * s); };
    return (f(i, j) * (1 - u) + f(i + 1, j) * u) * (1 - v) + (f(i, j + 1) * (1 - u) + f(i + 1, j + 1) * u) * v;
  }
  get ex() { return this.mat ? this.mat.uniforms.uEx.value : 3; }
  resize(w, h) { this.w = w; this.h = h; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  aim() {
    const v = this.v, k = Math.max(0, Math.min(1, (v.d - 60) / 700)), p = (27 + 9 * Math.min(1, Math.max(0, (v.d - 14) / 46)) + 40 * k * (2 - k)) * Math.PI / 180, c = this.cam, y = this.mat ? this.height(v.x, v.z) : 0;
    c.position.set(v.x + Math.sin(v.yaw) * Math.cos(p) * v.d, y + Math.sin(p) * v.d, v.z + Math.cos(v.yaw) * Math.cos(p) * v.d); if (this.mat) c.position.y = Math.max(c.position.y, this.height(c.position.x, c.position.z) + v.d * .12); c.lookAt(v.x, y, v.z); c.near = v.d * .05; c.far = v.d * 9; c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  project(x, z, up = 0) { const p = this._p || (this._p = new THREE.Vector3()); p.set(x, this.height(x, z) + up, z).applyMatrix4(this.cam.matrixWorldInverse); const ok = p.z < -this.cam.near; p.applyMatrix4(this.cam.projectionMatrix); return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, ok }; }
  pick(px, py) { const o = this.cam.position, d = new THREE.Vector3(px / this.w * 2 - 1, 1 - py / this.h * 2, .5).unproject(this.cam).sub(o).normalize(); if (d.y > -.02) return null; let h = 0, x, z; for (let i = 0; i < 6; i++) { const t = (h - o.y) / d.y; x = o.x + d.x * t; z = o.z + d.z * t; h = this.height(x, z); } return { x, z }; }
  setFlags(list) { this.flags.forEach(f => this.scene.remove(f)); this.flags = list.map(p => { const m = new THREE.Mesh(this.flagG, this.lam); m.position.set(p.x, 0, p.z); this.scene.add(m); return m; }); }
  plant() { // 見えている範囲の木を置き直す
    const v = this.v, g = Math.max(.8, v.d / (this.lite ? 20 : 48)), sb = Math.round(this.sunA * 5), k = `${Math.round(v.x / g / 3)},${Math.round(v.z / g / 3)},${g.toFixed(1)},${sb},${this.w4.map(x => Math.round(x * 12))}`; if (k === this.tk) return; this.tk = k;
    const T = this.trees, P = this.pines, H = this.shT, m = new THREE.Matrix4(), c = this._c || (this._c = new THREE.Color()), max = H.instanceMatrix.count, W = this.w4; let n = 0, a_ = 0, b_ = 0;
    const mix = (x, y, z, w) => { const o = [0, 0, 0]; [x, y, z, w].forEach((q, i) => q.forEach((e, j) => o[j] += e * W[i])); return o; };
    if (v.d < 130) { const R = this.lite ? 14 : 33, ci = Math.round(v.x / g / 3) * 3, cj = Math.round(v.z / g / 3) * 3; for (let j = -R; j <= R && n < max; j++) for (let i = -R; i <= R && n < max; i++) { const a = ci + i, b = cj + j, r = Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1, q = Math.abs(Math.sin(a * 39.35 + b * 11.13) * 24634.63) % 1, x = (a + r) * g, z = (b + q) * g, w = this.raw(x, z); if (w[1] < .7 || w[2] > -.35 || w[0] > 190 || r + w[0] / 200 < .42) continue; if (this.sites.some(s => Math.hypot(s.x - x, s.z - z) < v.d * .055)) continue;
      const u = (r * 7 + q * 5) % 1, y = this.height(x, z), pn = u > .86, dc = !pn && u < .42 + w[0] / 500, s = v.d * (this.lite ? .0105 : .0085) * (.6 + q * .8), t = r * 9 % 1;
      const col = pn ? mix([.07, .16, .06], [.06, .15, .05], [.08, .15, .05], [.16, .23, .17]) : dc ? mix(u > .39 ? [.74, .47, .52] : [.24, .38, .08], [.10, .24, .05], t < .4 ? [.62, .10, .03] : t < .75 ? [.72, .28, .04] : [.74, .48, .06], [.30, .25, .20]) : mix([.09, .19, .05], [.07, .18, .04], [.10, .17, .05], [.16, .22, .15]);
      const M = pn ? P : T, o = pn ? b_++ : a_++; m.makeRotationY(q * 6.28).scale(this._v.set(s * (dc ? 1 - W[3] * .25 : 1), s * (pn ? 1.15 : 1), s)).setPosition(x, y - s * .1, z); M.setMatrixAt(o, m); M.setColorAt(o, c.setRGB(...col)); this.cast(H, n++, x, z, s * .5, .9); } }
    T.count = a_; P.count = b_; H.count = n; for (const o of [T, P, H]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
  }
  cast(H, i, x, z, r, tall) { const L = this.mat.uniforms.uSun.value, len = Math.min(3, 1 / Math.max(.3, L.y)) * tall, a = Math.atan2(L.z, -L.x), h = Math.hypot(L.x, L.z) || 1, k = r * len * .8, cx = x - L.x / h * k, cz = z - L.z / h * k, m = this._m; m.makeRotationY(a).scale(this._v.set(r * (1 + len * .5), 1, r)).setPosition(cx, this.height(cx, cz) + r * .06, cz); H.setMatrixAt(i, m); }
  light(t) { // 日と月のめぐり、季節の色
    const u = this.mat.uniforms, f = this.tod, day = f < .655, W = this.w4 = seasonW(this.season), a = Math.PI * (day ? (f + .03) / .685 : (f - .655) / .345), hi = [.82, .95, .78, .62].reduce((s, x, i) => s + x * W[i], 0), [sc, am, hz] = sky(f), st = 1 - u.uStorm.value * .5;
    this.sunA = a + (day ? 0 : 9); u.uSun.value.set(Math.cos(a) * .85, Math.max(.2, Math.sin(a) * hi), .42).normalize(); u.uSe.value.set(...W); u.uSunC.value.set(...sc); u.uAmb.value.set(am[0] + W[3] * .02, am[1] + W[3] * .02, am[2] + W[3] * .03); u.uHaze.value.set(...hz);
    const n = u.uNight.value = Math.max(0, Math.min(1, f < .5 ? 1 - f / .06 : f > .9 ? 1 - Math.max(0, f - .97) * 8 : (f - .58) / .1)); this.scene.background.setRGB(...hz.map(x => x * (1 - u.uStorm.value * .67)), THREE.SRGBColorSpace);
    this.sun.position.copy(u.uSun.value); this.sun.color.setRGB(sc[0] * st, sc[1] * st, sc[2] * st); this.hemi.color.setRGB(am[0], am[1], am[2]); this.hemi.groundColor.setRGB(am[0] * .55, am[1] * .5, am[2] * .35); this.shm.opacity = .36 * (1 - n * .6) * (1 - u.uStorm.value * .7);
  }
  hamlet() { // 里が増えたら、煙・灯・田を置き直す
    if (this.old === this.sites) return; this.old = this.sites; const A = this.smoke.geometry.attributes.position, B = this.fires.geometry.attributes.position, n = Math.min(60, this.sites.length);
    this.sites.forEach((o, i) => { if (i >= 60) return; const y = this.height(o.x, o.z); B.setXYZ(i, o.x, y, o.z); for (let k = 0; k < 5; k++) A.setXYZ(i * 5 + k, o.x, y, o.z); }); A.needsUpdate = B.needsUpdate = true; this.smoke.geometry.setDrawRange(0, n * 5); this.fires.geometry.setDrawRange(0, n); this.fk = '';
  }
  paddy(vs) { const k = vs.toFixed(2) + this.w4.map(x => Math.round(x * 12)); if (k === this.fk) return; this.fk = k; const F = this.field, W = this.w4, C = [[.26, .33, .27], [.20, .42, .07], [.70, .47, .08], [.47, .40, .27]]; let n = 0; const col = [0, 1, 2].map(j => C.reduce((s, c, i) => s + c[j] * W[i], 0));
    this.sites.forEach((o, i) => { for (let j = 0; j < 6 && n < 240; j++) { const a = i * 1.7 + (j % 3) * .42 - .4, d = vs * (4.7 + (j / 3 | 0) * 1.7), x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, w = this.raw(x, z), y = this.height(x, z); if (w[1] < .4 || w[2] > -.2 || Math.abs(this.height(x + vs, z) - this.height(x - vs, z)) > vs * .55) continue; this._m.makeRotationY(-i * 1.7).scale(this._v.set(vs * .95, vs, vs * .95)).setPosition(x, y + vs * .04, z); F.setMatrixAt(n, this._m); const q = .86 + (i * 7 + j * 3) % 5 * .07; F.setColorAt(n++, this._c2.setRGB(col[0] * q, col[1] * q, col[2] * q)); } });
    F.count = n; F.instanceMatrix.needsUpdate = true; if (F.instanceColor) F.instanceColor.needsUpdate = true; }
  drift(px) { // 春は花びら、秋は落ち葉、冬は雪
    const W = this.w4, u = this.air.material.uniforms, w = this.raw(this.v.x, this.v.z)[1], land = Math.max(0, Math.min(1, (w + 2.5) / 2)), k = W[3] > .02 ? 3 : W[2] > .02 ? 2 : 0, want = this.v.d > 260 || this.calm ? 0 : k === 3 ? W[3] * .9 : (k === 2 ? W[2] : W[0]) * land * .9;
    this.airA += (want - this.airA) * .04; this.air.visible = this.airA > .02; if (!this.air.visible) return; const n = 1 - .6 * this.mat.uniforms.uNight.value, C = k === 3 ? [[.96, .98, 1], [.90, .94, 1]] : k === 2 ? [[.80, .26, .08], [.86, .58, .14]] : [[.98, .80, .85], [.95, .70, .78]];
    u.uC.value.set(...C[0]).multiplyScalar(n); u.uC2.value.set(...C[1]).multiplyScalar(n); u.uA.value = this.airA; u.uT.value = this.t; u.uBox.value.set(0, k === 3 ? .085 : .045, this.v.d * .5); u.uV.value = (k === 3 ? .0052 : k === 2 ? .0085 : .0062); u.uPx.value = px; u.uBoxS.value = k === 3 ? 1 : 1.9; this.air.geometry.setDrawRange(0, k === 3 ? 999 : this.lite ? 34 : 90);
  }
  render(dt) {
    this.t += dt; const v = this.v, u = this.mat.uniforms, t = this.t; this._v = this._v || new THREE.Vector3(); this._m = this._m || new THREE.Matrix4(); this._c2 = this._c2 || new THREE.Color(); this.aim(); this.light(); this.hamlet();
    const R = Math.min(1300, v.d * 3.6), st = R / this.N * .9; u.uR.value = R; u.uC.value.set(Math.round(v.x / st) * st, Math.round(v.z / st) * st); u.uT.value = t; u.uD.value = v.d; u.uStorm.value += ((this.storm ? 1 : 0) - u.uStorm.value) * Math.min(1, dt * 2);
    this.plant(); const p = this.party, s = Math.min(v.d * .017, 5), y = this.height(p.x, p.z), rough = 1 + u.uStorm.value * 2.5; let sn = 0; u.uFire.value.set(p.x, p.z, p.hide || p.boat ? 0 : u.uNight.value);
    this.boat.visible = p.boat && !p.hide; if (p.boat) { this.boat.position.set(p.x, y + s * (.05 + .1 * Math.sin(t * 1.7) * rough), p.z); this.boat.rotation.set(Math.sin(t * 1.3) * .05 * rough, p.ang, Math.sin(t * 1.9) * .05 * rough); this.boat.scale.setScalar(s * .85); if (!p.hide) this.cast(this.shP, sn++, p.x, p.z, s * 1.5, .5); }
    this.crew.forEach((m, i) => { m.visible = !p.boat && !p.hide; if (!m.visible) return; const r = i >> 1, a = (i % 2 - .5) * 1.1, b = -r * 1.35 + 1.2, k = Math.cos(p.ang), n = Math.sin(p.ang), x = p.x + (a * k + b * n) * s, z = p.z + (b * k - a * n) * s; m.position.set(x, this.height(x, z) + (p.go ? Math.abs(Math.sin(t * 6 + i)) * .12 * s : 0), z); m.rotation.y = p.ang + (p.go ? Math.sin(t * 6 + i) * .08 : 0); m.scale.setScalar(s); this.cast(this.shP, sn++, x, z, s * .34, 1.7); });
    const F = this.foe, q = F ? Math.min(1, F.t = (F.t || 0) + dt * .8) : 0, hit = F?.mode === 'charge' ? .55 + .45 * Math.cos(t * 3) : 1;
    [...this.fBoats, ...this.fMen].forEach((m, i) => { const bt = i < 2, j = bt ? i : i - 2; m.visible = !!F && F.boat === bt; if (!m.visible) return; const a = bt ? (j ? 1 : -1) * 1.0 + p.ang : j / 6 * 6.28 + .4, d = s * (bt ? 6.5 : 4.2) * (1 + (1 - q) * 2.5) * (.62 + .38 * hit), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; m.position.set(x, this.height(x, z) + (bt ? s * .1 * Math.sin(t * 1.6 + j) : 0), z); m.rotation.y = Math.atan2(p.x - x, p.z - z) + (bt ? .5 * (j ? 1 : -1) : 0); m.scale.setScalar(s * .85); this.cast(this.shP, sn++, x, z, s * (bt ? 1.4 : .3), bt ? .5 : 1.7); });
    this.arrows.forEach((m, i) => { m.visible = F?.mode === 'arrow'; if (!m.visible) return; const a = i * 2.4, f = (t * .9 + i * .137) % 1, d = s * 6 * (1 - f); m.position.set(p.x + Math.sin(a) * d, this.height(p.x, p.z) + s * (.8 + 7 * f * (1 - f)), p.z + Math.cos(a) * d); m.lookAt(p.x + Math.sin(a) * (d - s), this.height(p.x, p.z) + s * (.8 + 7 * (f + .16) * (1 - f - .16)), p.z + Math.cos(a) * (d - s)); m.scale.setScalar(s); });
    const mm = new THREE.Matrix4(), vs = Math.max(.35, Math.min(v.d * .0085, 4)); this.sites.forEach((o, i) => { mm.makeScale(vs, vs, vs).setPosition(o.x, this.height(o.x, o.z) - vs * .05, o.z); this.vil.setMatrixAt(i, mm); if (v.d < 240 && sn < 80) this.cast(this.shP, sn++, o.x, o.z, vs * 2.9, .25); }); this.shP.count = sn; this.shP.instanceMatrix.needsUpdate = true; this.vil.count = v.d > 240 ? 0 : this.sites.length; this.vil.instanceMatrix.needsUpdate = true;
    this.paddy(vs); this.field.visible = v.d < 170; const px = this.h * this.pr / (2 * Math.tan(21 * Math.PI / 180)), nt = u.uNight.value;
    for (const [o, on] of [[this.smoke, v.d < 170], [this.fires, nt > .02]]) { o.visible = on && this.sites.length > 0; if (o.visible) { const q = o.material.uniforms; q.uT.value = t; q.uPx.value = px; q.uV.value = vs; } }
    { const q = .9 - nt * .62; this.smoke.material.uniforms.uC.value.set(q, q, q * 1.02); this.smoke.material.uniforms.uA.value = .42; this.fires.material.uniforms.uC.value.set(1, .56, .18); this.fires.material.uniforms.uA.value = nt * .95; }
    this.drift(px);
    this.flags.forEach(f => { f.position.y = this.height(f.position.x, f.position.z); f.scale.setScalar(Math.min(v.d * .02, 14)); f.rotation.y = v.yaw + Math.sin(t * 1.5) * .15; });
    this.r.render(this.scene, this.cam);
    // 重い端末では解像度を下げる
    if (dt > (this.lite ? .046 : .034) && dt < .5) { if (++this.slow > 40 && this.pr > .7) { this.pr = Math.max(.7, this.pr * .82); this.r.setPixelRatio(this.pr); this.r.setSize(this.w, this.h, false); this.slow = 0; } } else this.slow = Math.max(0, this.slow - 1);
  }
}

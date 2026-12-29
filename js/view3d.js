// 三世紀の推定地形を立体で描く。1単位 = 1km。x は東、z は南。
import * as THREE from './vendor/three.module.min.js';
import { AT, SIZE } from './atlas.js';
import { Fauna } from './fauna.js';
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
 vec3 plain=mix(vec3(.36,.43,.19),vec3(.46,.47,.26),n1)*uSe.x+mix(vec3(.22,.32,.14),vec3(.33,.38,.19),n1)*uSe.y+mix(vec3(.55,.46,.25),vec3(.44,.41,.23),n1)*uSe.z+mix(vec3(.52,.45,.31),vec3(.43,.40,.27),n1)*uSe.w;
 float tf=texture2D(tC,R2*p*cs*2.7).r; plain*=(.80+.40*n3)*mix(1.,.72+.52*tf,mid); float share=.26+.40*smoothstep(150.,800.,m)+(n2-.5)*.5, dec=clamp((cr.g-.5)*2.6*mid+share,0.,1.), q=fract(cr.g*7.+n2);
 vec3 ever=mix(vec3(.085,.17,.075),vec3(.16,.26,.10),n2), fall=mix(vec3(.46,.19,.10),vec3(.58,.41,.15),smoothstep(.2,.8,q));
 vec3 leaf=mix(vec3(.23,.35,.11),vec3(.32,.42,.17),q)*uSe.x+vec3(.13,.25,.08)*uSe.y+fall*uSe.z+mix(vec3(.30,.25,.20),vec3(.38,.32,.25),q)*uSe.w;
 leaf=mix(leaf,vec3(.66,.52,.50),uSe.x*.55*smoothstep(.80,.88,cr.g)*smoothstep(.45,.8,cr.r)*smoothstep(700.,300.,m)*mid);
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
 float w=max(fwidth(rv),.03); float r=smoothstep(-w,w,rv+.06+uD*.0016+(n3-.5)*.10*near); vec3 rc=mix(vec3(.14,.31,.34)*lit,uHaze*.86,pow(1.-V.y,3.))*(.8+.35*n2); g=mix(g,rc,r*step(.05,sd));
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
const box = new THREE.BoxGeometry(1, 1, 1), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n), ball = new THREE.SphereGeometry(1, 10, 8);
// 一枚絵(Blender で描いたもの)を、地面の傾きに合わせた奥行きで立てる
const SV = `uniform vec2 uS; uniform float uTan, uLift; attribute vec4 iUV, iG; attribute vec3 iP, iT; varying vec2 vU; varying vec3 vT; varying float vF;
void main(){ vec4 c=viewMatrix*vec4(iP,1.); vec2 q=vec2((position.x-iG.z)*abs(iG.x)*sign(iG.x),(iG.w-position.y)*iG.y); vec4 a=vec4(c.x+q.x,c.y+q.y,c.z,1.); float dz=max(0.,-q.y)*uTan+uLift*abs(iG.x);
 vec4 b=projectionMatrix*vec4(a.xy,a.z+dz,1.); gl_Position=projectionMatrix*a; gl_Position.z=b.z/b.w*gl_Position.w; vF=-c.z; vT=iT; vU=(iUV.xy+position.xy*iUV.zw)/uS; }`;
const SF = `uniform sampler2D tA; uniform vec3 uLit,uHaze,uFireC; uniform float uD,uStorm,uCut; varying vec2 vU; varying vec3 vT; varying float vF;
void main(){ vec4 t=texture2D(tA,vU,-.8); if(t.a<uCut) discard; vec3 c=t.rgb*vT*uLit; c=mix(c,c*vec3(.45,.52,.60),uStorm*.75); c=mix(c,mix(uHaze,uHaze*vec3(.30,.33,.38),uStorm),smoothstep(1.1,3.8,vF/uD)*.95); gl_FragColor=vec4(c,uCut>.2?1.:t.a); }`;
class Cards {
  constructor(view, n, solid) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); this.a = {}; for (const [k, w] of [['iP', 3], ['iT', 3], ['iUV', 4], ['iG', 4]]) g.setAttribute(k, this.a[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * w), w));
    this.max = n; this.n = 0; const m = this.m = new THREE.ShaderMaterial({ vertexShader: SV, fragmentShader: SF, transparent: !solid, depthWrite: !!solid, side: THREE.DoubleSide, uniforms: { tA: { value: view.atlas }, uS: { value: new THREE.Vector2(...SIZE) }, uTan: { value: 1.4 }, uLift: { value: solid ? .02 : .06 }, uLit: { value: new THREE.Vector3(1, 1, 1) }, uHaze: view.mat.uniforms.uHaze, uD: view.mat.uniforms.uD, uStorm: view.mat.uniforms.uStorm, uCut: { value: solid ? .45 : .01 } } }), o = this.o = new THREE.Mesh(g, m); o.frustumCulled = false; view.scene.add(o); this.reset();
  }
  reset() { this.n = 0; }
  add(k, x, y, z, u, flip, t = 1, t2 = t, t3 = t) { // u: 一メートルの大きさ
    const c = AT[k]; if (!c || this.n >= this.max) return; const i = this.n++, w = c[6] * u, { iP, iT, iUV, iG } = this.a; iP.setXYZ(i, x, y, z); iT.setXYZ(i, t, t2, t3); iUV.setXYZW(i, c[0], c[1], c[2], c[3]); iG.setXYZW(i, flip ? -w : w, w * c[3] / c[2], c[4], c[5]);
  }
  done() { for (const k in this.a) { this.a[k].clearUpdateRanges(); this.a[k].addUpdateRange(0, this.n * this.a[k].itemSize); this.a[k].needsUpdate = true; } this.g.instanceCount = this.n; this.o.visible = this.n > 0; }
}
// 里の絵と大きさ。原文の戸数に合わせ、多い国ほど里を重ねる
const TOWN = { taiho: ['v0', 1.25, 2], mahan: ['v2', 1, 1], naju: ['v1', 1, 1], kuya: ['v2', 1, 1], tsushima: ['v1', .95, 0], iki: ['v2', .95, 1], matsuro: ['v2', 1, 1], ito: ['v2', .9, 0], na: ['v3', 1.25, 5], fumi: ['v1', .95, 0], kunu: ['v3', .95, 2], makimuku: ['v3', 1.2, 3], yoshi: ['v3', 1.05, 2], yamato: ['v2', 1, 2], kibi: ['v2', 1, 2], izumo: ['v2', 1, 1] };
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
    // 樹冠の型。木ごとの丸みに、枝葉のこぶを二段重ねる
    const CN = this.lite ? 512 : 1024, K = 20, cd = new Uint8Array(CN * CN * 4), ch = new Float32Array(CN * CN), lay = k => { const c = Float32Array.from({ length: k * k * 4 }, () => Math.random()); return (x, y) => { const u = x / CN * k, v = y / CN * k, i = u | 0, j = v | 0; let b = 9, d = 0; for (let q = -1; q < 2; q++) for (let e = -1; e < 2; e++) { const o = (((j + q + k) % k) * k + (i + e + k) % k) * 4, l = ((i + e + c[o] - u) ** 2 + (j + q + c[o + 1] - v) ** 2) / (.55 + .75 * c[o + 3]); if (l < b) { b = l; d = c[o + 2]; } } lay.id = d; return Math.max(0, 1 - b * 1.25); }; }, A1 = lay(K), A2 = lay(K * 3), A3 = lay(K * 8);
    for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) { const o = y * CN + x, a = Math.sqrt(A1(x, y)), id = lay.id, b = Math.sqrt(A2(x, y)), id2 = lay.id, c = A3(x, y), h = ch[o] = a * .55 + b * (.12 + .18 * a) + c * .15; cd[o * 4] = 255 * Math.min(1, h * 1.02); cd[o * 4 + 1] = 255 * (id * .8 + id2 * .2); }
    for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) { const o = y * CN + x, k = CN / K * .13, gx = ch[y * CN + (x + CN - 1) % CN] - ch[y * CN + (x + 1) % CN], gy = ch[((y + CN - 1) % CN) * CN + x] - ch[((y + 1) % CN) * CN + x]; cd[o * 4 + 2] = 255 * Math.max(0, Math.min(1, .5 + gx * k)); cd[o * 4 + 3] = 255 * Math.max(0, Math.min(1, .5 + gy * k)); }
    const ct = new THREE.DataTexture(cd, CN, CN); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.magFilter = THREE.LinearFilter; ct.minFilter = THREE.LinearMipmapLinearFilter; ct.generateMipmaps = true; ct.anisotropy = this.lite ? 1 : 4; ct.needsUpdate = true;
    const N = this.lite ? 110 : 260, geo = new THREE.PlaneGeometry(2, 2, N, N);
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, defines: this.lite ? {} : { HQ: 1 }, uniforms: { tD: { value: t }, tN: { value: nt }, tF: { value: this.fogT }, uC: { value: new THREE.Vector2() }, uR: { value: 100 }, uEx: { value: 3 }, uT: { value: 0 }, uD: { value: 100 }, uStorm: { value: 0 }, uCam: { value: this.cam.position }, tC: { value: ct }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector3() }, uFire: { value: new THREE.Vector3() }, uNight: { value: 0 }, uSe: { value: new THREE.Vector4(1, 0, 0, 0) } } });
    const m = new THREE.Mesh(geo, this.mat); m.frustumCulled = false; this.scene.add(m); this.N = N;
    const M = this.lam = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), mesh = g => { const o = new THREE.Mesh(g, M); o.visible = false; o.frustumCulled = false; this.scene.add(o); return o; };
    const ai = new Image(); ai.src = `assets/map-${this.lite ? 's' : 'l'}.webp`; await ai.decode(); const at = this.atlas = new THREE.Texture(ai); at.flipY = false; at.premultiplyAlpha = false; at.minFilter = THREE.LinearMipmapLinearFilter; at.anisotropy = this.lite ? 1 : 4; at.needsUpdate = true;
    this.wood = new Cards(this, this.lite ? 1500 : 9000, true); this.town = new Cards(this, 420); this.folk = new Cards(this, 40); this.wild = new Cards(this, this.lite ? 90 : 220);
    this.fauna = new Fauna(this, (x, z) => [T.lon0 + x / WK * (T.lon1 - T.lon0), T.lat1 - z / HK * (T.lat1 - T.lat0)]);
    const arrow = bake([[cyl(.02, .02, 1, 5), '#e8d7a8', 0, 0, 0, 1, 1, 1, Math.PI / 2]]); this.arrows = Array.from({ length: 14 }, () => mesh(arrow));
    this.flagG = flagGeo(); this.flags = [];
    const inst = (g, n, m = M) => { const o = new THREE.InstancedMesh(g, m, n); o.count = 0; o.frustumCulled = false; this.scene.add(o); return o; }, TN = this.lite ? 400 : 2600;
    const disc = new THREE.CircleGeometry(1, this.lite ? 8 : 14); disc.rotateX(-Math.PI / 2); this.shm = new THREE.MeshBasicMaterial({ color: '#0b1512', transparent: true, opacity: .3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.shT = inst(disc, TN, this.shm); this.shP = inst(disc, 80, this.shm); this.tk = '';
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
  plant() { // 見えている範囲に木を立てる。森は密に、野はまばらに
    const v = this.v, L = this.lite, R = L ? 19 : 48, g = Math.max(.55, v.d / (L ? 27 : 70)), sb = Math.round(this.sunA * 5), fx = v.x - Math.sin(v.yaw) * v.d * .18, fz = v.z - Math.cos(v.yaw) * v.d * .18, ci = Math.round(fx / g / 4) * 4, cj = Math.round(fz / g / 4) * 4, W = this.w4, k = `${ci},${cj},${g.toFixed(1)},${sb},${W.map(x => Math.round(x * 12))},${this.sites.length},${this.fauna.key}`; if (k === this.tk) return; this.tk = k;
    const H = this.shT, C = this.wood; C.reset(); let n = 0; const h1 = (a, b) => Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1, h2 = (a, b) => Math.abs(Math.sin(a * 39.35 + b * 11.13) * 24634.63) % 1, herd = this.fauna.spots(), hr = v.d * .052, near = this.sites.filter(o => Math.hypot(o.x - v.x, o.z - v.z) < v.d * 2);
    if (v.d < 130) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const e = Math.hypot(i, j) / R; if (e > 1) continue; const a = ci + i, b = cj + j, r = h1(a, b), q = h2(a, b), x = (a + r) * g, z = (b + q) * g, w = this.raw(x, z); if (w[1] < .5 || w[2] > -.3) continue;
      const m = w[0] * w[0] / 26, gr = Math.sin(x * .9 + Math.sin(z * .7) * 2) * Math.sin(z * .8 + Math.sin(x * .6) * 2), f = Math.max(0, Math.min(1, (m - 18) / 60)), p = (.03 + .16 * Math.max(0, gr - .3) + .85 * f) * (1 - Math.max(0, e - .6) * 2.4) * (v.d > 90 ? (130 - v.d) / 40 : 1), u = h1(b * 1.7 + 3, a * 1.3); if (u > p) continue; if (near.some(o => Math.abs(o.x - x) < v.d * .13 && Math.abs(o.z - z) < v.d * .10)) continue; if (herd.some(o => Math.abs(o.x + hr * .4 - x) < hr * 1.3 && Math.abs(o.z + hr * .35 - z) < hr)) continue;
      const y = this.height(x, z), y2 = (r * 7 + q * 5) % 1, s8 = (r * 13 + q * 3) % 1; let ss = 0, c = W[0]; while (ss < 3 && s8 > c) c += W[++ss];
      const dec = y2 < .34 + m / 2600, pn = !dec && y2 > .86, cd = !dec && !pn && m > 260 && y2 > .70, kind = dec ? (ss === 0 ? (q > .93 ? 't_sk' : 't_sp') : ss === 1 ? 't_su' : ss === 2 ? (r > .45 ? 't_a1' : 't_a2') : 't_wi') : pn ? (r > .5 ? 't_p0' : 't_p1') : cd ? 't_c' : `t_e${(q * 3) | 0}`, sz = Math.max(v.d, 14) * (L ? .0042 : .0027) * (.75 + q * .55) * (f > .5 ? 1.05 : .95), t = .84 + r * .3;
      const tn = { t_sk: [.74, .72, .74], t_a1: [.70, .82, .90], t_a2: [.74, .80, .85], t_su: [.86, .80, .95], t_sp: [.84, .78, .92] }[kind] || [.94, .92, 1]; C.add(kind, x, y, z, sz, q > .5, t * tn[0], t * tn[1], t * tn[2]); if (f < .55 && n < H.instanceMatrix.count) this.cast(H, n++, x, z, sz * 3, .9);
    }
    C.done(); H.count = n; H.instanceMatrix.needsUpdate = true;
  }
  cast(H, i, x, z, r, tall) { const L = this.mat.uniforms.uSun.value, len = Math.min(3, 1 / Math.max(.3, L.y)) * tall, a = Math.atan2(L.z, -L.x), h = Math.hypot(L.x, L.z) || 1, k = r * len * .8, cx = x - L.x / h * k, cz = z - L.z / h * k, m = this._m; m.makeRotationY(a).scale(this._v.set(r * (1 + len * .5), 1, r)).setPosition(cx, this.height(cx, cz) + r * .06, cz); H.setMatrixAt(i, m); }
  light(t) { // 日と月のめぐり、季節の色
    const u = this.mat.uniforms, f = this.tod, day = f < .655, W = this.w4 = seasonW(this.season), a = Math.PI * (day ? (f + .03) / .685 : (f - .655) / .345), hi = [.82, .95, .78, .62].reduce((s, x, i) => s + x * W[i], 0), [sc, am, hz] = sky(f), st = 1 - u.uStorm.value * .5;
    this.sunA = a + (day ? 0 : 9); u.uSun.value.set(Math.cos(a) * .85, Math.max(.2, Math.sin(a) * hi), .42).normalize(); u.uSe.value.set(...W); u.uSunC.value.set(...sc); u.uAmb.value.set(am[0] + W[3] * .02, am[1] + W[3] * .02, am[2] + W[3] * .03); u.uHaze.value.set(...hz);
    const n = u.uNight.value = Math.max(0, Math.min(1, f < .5 ? 1 - f / .06 : f > .9 ? 1 - Math.max(0, f - .97) * 8 : (f - .58) / .1)); this.scene.background.setRGB(...hz.map(x => x * (1 - u.uStorm.value * .67)), THREE.SRGBColorSpace);
    this.sun.position.copy(u.uSun.value); this.sun.color.setRGB(sc[0] * st, sc[1] * st, sc[2] * st); this.hemi.color.setRGB(am[0], am[1], am[2]); this.hemi.groundColor.setRGB(am[0] * .55, am[1] * .5, am[2] * .35); this.shm.opacity = .36 * (1 - n * .6) * (1 - u.uStorm.value * .7);
  }
  hamlet() { // 里が増えたら、煙・灯・釣り舟を置き直す
    if (this.old === this.sites) return; this.old = this.sites; const A = this.smoke.geometry.attributes.position, B = this.fires.geometry.attributes.position, n = Math.min(60, this.sites.length); this.fk = '';
    this.sites.forEach((o, i) => { if (i >= 60) return; const y = this.height(o.x, o.z); B.setXYZ(i, o.x, y, o.z); for (let k = 0; k < 5; k++) A.setXYZ(i * 5 + k, o.x, y, o.z); }); A.needsUpdate = B.needsUpdate = true; this.smoke.geometry.setDrawRange(0, n * 5); this.fires.geometry.setDrawRange(0, n);
    this.fish = []; this.sites.forEach((o, i) => { let m = 0; for (let k = 0; k < 24 && m < 2; k++) { const a = i * 2.1 + k * 2.4, d = 2.4 + k * .28, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, w = this.raw(x, z)[1]; if (w < -.35 && w > -5) { this.fish.push([x, z, k]); m++; } } });
  }
  towns(vs) { // 里と田畑。奥から順に描く
    const v = this.v, T = this.town, W = this.w4, u = vs * .30, se = W.indexOf(Math.max(...W)), on = v.d < 240, sn = Math.sin(v.yaw), cs = Math.cos(v.yaw), L = []; T.reset(); if (!on) return T.done();
    this.sites.forEach((o, i) => { if (Math.hypot(o.x - v.x, o.z - v.z) > v.d * 4) return; const [k, z, sub] = TOWN[o.id] || ['v1', .8 + (i * 7 % 5) * .07, 0], R = AT[k] ? AT[k][6] * u * z : 1, far = v.d > 95, put = (key, x, y, q, t = 1) => { const w = this.raw(x, y); if (key[0] !== 'v' || q !== z) { if (w[1] < .35 || w[2] > -.12 || Math.abs(this.height(x + vs, y) - this.height(x - vs, y)) > vs * .9) return; } L.push([x * sn + y * cs, key, x, this.height(x, y), y, u * q, t]); };
      put(k, o.x, o.z, z); if (far) return; for (let j = 0; j < 2 + sub; j++) { const a = i * 1.7 + j * 2.25 + .5, d = R * .5 + AT.f0[6] * u * .52; put('f' + se, o.x + Math.cos(a) * d, o.z + Math.sin(a) * d * 1.05, .92, .94 + (j % 3) * .05); }
      for (let j = 0; j < sub; j++) { const a = i + j * 1.26 + 1.5, d = R * (.92 + (j % 2) * .28); put('v1', o.x + Math.cos(a) * d, o.z + Math.sin(a) * d, .62 + (j % 3) * .06); } });
    if (v.d < 110) for (const [x, z, k] of this.fish) if (Math.hypot(x - v.x, z - v.z) < v.d * 2.4) { const a = this.t * .03 + k, X = x + Math.cos(a) * .25, Z = z + Math.sin(a * 1.3) * .25; L.push([X * sn + Z * cs, 'fish', X, vs * .03 * Math.sin(this.t * 1.5 + k), Z, u * 1.5, 1, k % 2]); }
    L.sort((a, b) => a[0] - b[0]); for (const [, k, x, y, z, q, t, f] of L) T.add(k, x, y, z, q, f, t); T.done();
  }
  drift(px) { // 春は花びら、秋は落ち葉、冬は雪
    const W = this.w4, u = this.air.material.uniforms, w = this.raw(this.v.x, this.v.z)[1], land = Math.max(0, Math.min(1, (w + 2.5) / 2)), k = W[3] > .02 ? 3 : W[2] > .02 ? 2 : 0, want = this.v.d > 260 || this.calm ? 0 : k === 3 ? W[3] * .9 : (k === 2 ? W[2] : W[0]) * land * .9;
    this.airA += (want - this.airA) * .04; this.air.visible = this.airA > .02; if (!this.air.visible) return; const n = 1 - .6 * this.mat.uniforms.uNight.value, C = k === 3 ? [[.96, .98, 1], [.90, .94, 1]] : k === 2 ? [[.80, .26, .08], [.86, .58, .14]] : [[.98, .80, .85], [.95, .70, .78]];
    u.uC.value.set(...C[0]).multiplyScalar(n); u.uC2.value.set(...C[1]).multiplyScalar(n); u.uA.value = this.airA; u.uT.value = this.t; u.uBox.value.set(0, k === 3 ? .085 : .045, this.v.d * .5); u.uV.value = (k === 3 ? .0052 : k === 2 ? .0085 : .0062); u.uPx.value = px; u.uBoxS.value = k === 3 ? 1 : 1.9; this.air.geometry.setDrawRange(0, k === 3 ? 999 : this.lite ? 34 : 90);
  }
  render(dt) {
    this.t += dt; const v = this.v, u = this.mat.uniforms, t = this.t; this._v = this._v || new THREE.Vector3(); this._m = this._m || new THREE.Matrix4(); this._c2 = this._c2 || new THREE.Color(); this.aim(); this.light(); this.hamlet();
    const R = Math.min(1300, v.d * 3.6), st = R / this.N * .9; u.uR.value = R; u.uC.value.set(Math.round(v.x / st) * st, Math.round(v.z / st) * st); u.uT.value = t; u.uD.value = v.d; u.uStorm.value += ((this.storm ? 1 : 0) - u.uStorm.value) * Math.min(1, dt * 2);
    this.fauna.scan(); this.plant(); const p = this.party, s = Math.min(v.d * .017, 5), y = this.height(p.x, p.z), rough = 1 + u.uStorm.value * 2.5; let sn = 0; u.uFire.value.set(p.x, p.z, p.hide || p.boat ? 0 : u.uNight.value);
    const C = this.folk, sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), L = [], tw = (dx, dz) => { const r = dx * cy - dz * sy, a = -(dx * sy + dz * cy); return [r, a]; }, face = (k, x, z, ang, q, i) => { const [r, a] = tw(Math.sin(ang), Math.cos(ang)), fl = r < 0, e = Math.max(0, Math.min(4, Math.round(Math.atan2(a, Math.abs(r)) / (Math.PI / 4)) + 2)); L.push([x * sy + z * cy, i ? k + (a > .15 ? '_b' : '_a') : k + e, x, z, q, fl]); }; C.reset();
    const F = this.foe, q = F ? Math.min(1, F.t = (F.t || 0) + dt * .8) : 0, U = s * 1.35; C.o.position.y = 0;
    if (!p.hide) {
      if (p.boat) { face('b', p.x, p.z, p.ang, U * .62); this.cast(this.shP, sn++, p.x, p.z, s * 1.6, .4); }
      else ['p_guard', 'p_wei', 'p_wei_box', 'p_wei_green', 'p_wei_blue', 'p_man'].forEach((k, i) => { const r = i >> 1, a = (i % 2 - .5) * 1.25, b = -r * 1.5 + 1.4, kc = Math.cos(p.ang), n = Math.sin(p.ang); face(k, p.x + (a * kc + b * n) * s, p.z + (b * kc - a * n) * s, p.ang, U, i + 1); });
      if (F) for (let i = 0; i < (F.boat ? 2 : 5); i++) { const a = F.boat ? (i ? 1 : -1) * 1.0 + p.ang : i / 5 * 6.28 + .4, d = s * (F.boat ? 8 : 5) * (1 + (1 - q) * 2.5), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; F.boat ? face('e', x, z, Math.atan2(p.x - x, p.z - z) + .5 * (i ? 1 : -1), U * .62) : face('p_foe', x, z, Math.atan2(p.x - x, p.z - z), U, 1); }
    }
    L.sort((a, b) => a[0] - b[0]).forEach(([, k, x, z, q2, f], i) => C.add(k, x, this.height(x, z) + (k[0] === 'p' ? (p.go ? Math.abs(Math.sin(t * 6 + x * 9)) * .07 * s : 0) : s * .07 * Math.sin(t * 1.7 + x) * rough), z, q2, f)); C.done();
    this.arrows.forEach((m, i) => { m.visible = F?.mode === 'arrow'; if (!m.visible) return; const a = i * 2.4, f = (t * .9 + i * .137) % 1, d = s * 6 * (1 - f); m.position.set(p.x + Math.sin(a) * d, this.height(p.x, p.z) + s * (.8 + 7 * f * (1 - f)), p.z + Math.cos(a) * d); m.lookAt(p.x + Math.sin(a) * (d - s), this.height(p.x, p.z) + s * (.8 + 7 * (f + .16) * (1 - f - .16)), p.z + Math.cos(a) * (d - s)); m.scale.setScalar(s); });
    const vs = Math.max(.32, Math.min(v.d * .0088, 4) / (1 + Math.max(0, v.d - 60) / 110)); this.shP.count = sn; this.shP.instanceMatrix.needsUpdate = true; this.towns(vs); this.fauna.draw(this.wild, dt, Math.min(v.d * (this.lite ? .021 : .0185), 5)); { const S = u.uSunC.value, A = u.uAmb.value, pt = Math.atan2(this.cam.position.y - y, Math.hypot(this.cam.position.x - v.x, this.cam.position.z - v.z)); for (const c of [this.wood, this.town, this.folk, this.wild]) { c.m.uniforms.uLit.value.set(S.x * .60 + A.x, S.y * .60 + A.y, S.z * .60 + A.z).multiplyScalar(c === this.wood ? 1.6 : c === this.wild ? 1.3 : 1.04); c.m.uniforms.uTan.value = 1 / Math.tan(Math.max(.35, pt)); } }
    const px = this.h * this.pr / (2 * Math.tan(21 * Math.PI / 180)), nt = u.uNight.value;
    for (const [o, on] of [[this.smoke, v.d < 170], [this.fires, nt > .02]]) { o.visible = on && this.sites.length > 0; if (o.visible) { const q = o.material.uniforms; q.uT.value = t; q.uPx.value = px; q.uV.value = vs; } }
    { const q = .9 - nt * .62; this.smoke.material.uniforms.uC.value.set(q, q, q * 1.02); this.smoke.material.uniforms.uA.value = .42; this.fires.material.uniforms.uC.value.set(1, .56, .18); this.fires.material.uniforms.uA.value = nt * .95; }
    this.drift(px);
    this.flags.forEach(f => { f.position.y = this.height(f.position.x, f.position.z); f.scale.setScalar(Math.min(v.d * .02, 14)); f.rotation.y = v.yaw + Math.sin(t * 1.5) * .15; });
    this.r.render(this.scene, this.cam);
    // 重い端末では解像度を下げる
    if (dt > (this.lite ? .046 : .034) && dt < .5) { if (++this.slow > 40 && this.pr > .7) { this.pr = Math.max(.7, this.pr * .82); this.r.setPixelRatio(this.pr); this.r.setSize(this.w, this.h, false); this.slow = 0; } } else this.slow = Math.max(0, this.slow - 1);
  }
}

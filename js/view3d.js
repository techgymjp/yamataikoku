// 三世紀の推定地形を立体で描く。1単位 = 1km。x は東、z は南。
import * as THREE from './vendor/three.module.min.js';
const WK = 1242, HK = 905;
const VERT = `
uniform sampler2D tD; uniform vec2 uC; uniform float uR, uEx; varying vec3 vP; varying float vF;
float hgt(vec2 p){ vec3 d=texture2D(tD,p/vec2(${WK}.,${HK}.)).rgb; float s=(d.g-.5)*16.; return d.r*d.r*2.5*uEx*smoothstep(.0,.5,s); }
void main(){ vec2 q=position.xy; q=sign(q)*(.22*abs(q)+.78*abs(q)*abs(q)*abs(q)); vec2 w=uC+q*uR; vP=vec3(w.x,hgt(w),w.y);
 vec4 m=viewMatrix*vec4(vP,1.); vF=-m.z; gl_Position=projectionMatrix*m; }`;
const FRAG = `
uniform sampler2D tD,tN,tF; uniform float uT,uD,uEx,uStorm; uniform vec3 uCam; varying vec3 vP; varying float vF;
const vec3 L=vec3(-.56,.62,-.55); const vec2 S=vec2(${WK}.,${HK}.);
float hh(vec2 p){ vec3 d=texture2D(tD,p/S).rgb; return d.r*d.r*2.5*uEx*smoothstep(.0,.5,(d.g-.5)*16.); }
void main(){
 vec2 p=vP.xz; vec3 d=texture2D(tD,p/S).rgb; float sd=(d.g-.5)*16., rv=(d.b-.5)*6., m=d.r*d.r*2500.;
 float n1=texture2D(tN,p*.021).r, n2=texture2D(tN,p*.13+.3).r, n3=texture2D(tN,p*.71).r; float near=1.-smoothstep(12.,90.,uD);
 sd+=(n2-.5)*.45+(n3-.5)*.16*near; vec3 V=normalize(uCam-vP); vec3 c;
 float e=max(.55,uD*.0035); float h0=hh(p),hx=hh(p+vec2(e,0)),hz=hh(p+vec2(0,e)),hx2=hh(p-vec2(e,0)),hz2=hh(p-vec2(0,e));
 vec3 N=normalize(vec3(hx2-hx,2.*e,hz2-hz)); float slope=1.-N.y;
 // 陸
 vec3 plain=mix(vec3(.47,.49,.24),vec3(.34,.42,.19),n1), forest=mix(vec3(.10,.21,.10),vec3(.19,.30,.13),n2), rock=mix(vec3(.38,.36,.31),vec3(.52,.50,.45),n3);
 float f=smoothstep(12.,90.,m+(n1-.5)*70.+(n2-.5)*50.+slope*260.); vec3 g=mix(plain,forest,f);
 g=mix(g,mix(forest,vec3(.27,.32,.17),.55),smoothstep(700.,1400.,m)); g=mix(g,rock,smoothstep(1500.,2100.,m+(n2-.5)*500.)*.8+smoothstep(.42,.62,slope)*.35);
 g=mix(vec3(.80,.73,.55),g,smoothstep(.10,.55,sd+(n3-.5)*.2));
 vec2 bn=vec2(texture2D(tN,p*1.9).r-texture2D(tN,p*1.9+.012).r,texture2D(tN,p*1.9).r-texture2D(tN,p*1.9+vec2(0,.012)).r)*near*f*2.2;
 vec3 N2=normalize(N+vec3(bn.x,0,bn.y)); float df=max(dot(N2,L),0.);
#ifdef HQ
 float sh=0.; for(int i=1;i<4;i++){ float t=e*float(i)*1.6; sh=max(sh,hh(p+L.xz*t)-h0-L.y*t*1.05); } df*=1.-smoothstep(0.,e*.9,sh)*.75;
#endif
 float ao=clamp(.5+(h0*4.-hx-hz-hx2-hz2)/(e*1.6),.35,1.15);
 g*=vec3(1.22,1.10,.90)*df*1.12+vec3(.30,.39,.50)*ao;
 // 川
 float w=max(fwidth(rv),.03); float r=smoothstep(-w,w,rv+.05+(n3-.5)*.10*near); vec3 rc=mix(vec3(.16,.34,.38),vec3(.52,.66,.68),pow(1.-V.y,3.))*(.8+.35*n2); g=mix(g,rc,r*step(.05,sd));
 // 海
 float dp=clamp(m/2500.,0.,1.), off=clamp(-sd/8.,0.,1.);
 vec3 s=mix(vec3(.20,.52,.52),vec3(.055,.27,.36),smoothstep(0.,.35,off)); s=mix(s,vec3(.02,.13,.24),smoothstep(.02,.45,sqrt(dp)*off+dp)); s=mix(s,vec3(.015,.07,.15),smoothstep(.35,.95,sqrt(dp)));
 float sc=1./max(1.,uD*.05); vec2 a=p*sc*.55; float t=uT*.02;
 vec3 w1=texture2D(tN,a+vec2(t,t*.6)).rgb-.5, w2=texture2D(tN,a*2.3-vec2(t*1.3,-t)).rgb-.5; vec3 WN=normalize(vec3((w1.r+w2.r)*.55,1.,(w1.g+w2.g)*.55));
 float fr=pow(1.-max(dot(V,WN),0.),4.); s=mix(s,vec3(.55,.70,.76),fr*.62); s*=1.08+.5*(w1.r+w2.g)*(1.-.6*smoothstep(80.,400.,uD)); s+=vec3(1.,.93,.75)*pow(max(dot(reflect(-L,WN),V),0.),140.)*.4*(1.-smoothstep(50.,220.,uD));
 float fo=smoothstep(-.9,-.02,sd)*smoothstep(.45,.75,texture2D(tN,vec2(sd*.55+uT*.05,n1*2.)+p*.05).r+smoothstep(-.28,0.,sd)*.35); s=mix(s,vec3(.88,.94,.92),fo*.75*(1.-smoothstep(60.,420.,uD)));
 float aa=max(fwidth(sd),.02); c=mix(s,g,smoothstep(-aa,aa,sd));
 // 未踏の霞と遠景
 float un=texture2D(tF,p/S).a; float ms=texture2D(tN,p*.006+vec2(uT*.0016,0.)).r; float gr=dot(c,vec3(.3,.55,.15)); c=mix(c,mix(vec3(gr),vec3(.80,.83,.79),.50+.22*(ms-.5)),un*1.35*clamp(.45+uD/500.,.0,.82));
 vec3 hz1=mix(vec3(.70,.79,.80),vec3(.20,.25,.29),uStorm); c=mix(c,c*vec3(.45,.52,.60),uStorm*.75);
 c=mix(c,hz1,smoothstep(1.15,3.6,vF/uD)*.93); vec2 ed=min(p,S-p); c=mix(hz1,c,smoothstep(-30.,6.,min(ed.x,ed.y)));
 gl_FragColor=vec4(c,1.); }`;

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
const box = new THREE.BoxGeometry(1, 1, 1), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n), ball = new THREE.SphereGeometry(1, 10, 8), leaf = new THREE.IcosahedronGeometry(1, 1);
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
    const sun = new THREE.DirectionalLight('#ffeccb', 2.5); sun.position.set(-.56, .62, .3); this.scene.add(sun, new THREE.HemisphereLight('#cfe2ee', '#6d6a4c', 1.7));
  }
  async load(blob) {
    const bm = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = this.tex = new THREE.Texture(bm); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const c = document.createElement('canvas'); c.width = 1242; c.height = 905; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0, 1242, 905); this.px = g.getImageData(0, 0, 1242, 905).data;
    const n = 256, d = new Uint8Array(n * n * 4), lat = k => { const a = Array.from({ length: k * k }, () => Math.random()); return (x, y) => { x = x / n * k; y = y / n * k; const i = x | 0, j = y | 0, s = q => q * q * (3 - 2 * q), u = s(x - i), v = s(y - j), f = (a_, b) => a[(b % k) * k + a_ % k]; return (f(i, j) * (1 - u) + f(i + 1, j) * u) * (1 - v) + (f(i, j + 1) * (1 - u) + f(i + 1, j + 1) * u) * v; }; };
    for (let ch = 0; ch < 3; ch++) { const o = [8, 16, 32, 64].map(lat); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d[(y * n + x) * 4 + ch] = 255 * (o[0](x, y) * .45 + o[1](x, y) * .28 + o[2](x, y) * .17 + o[3](x, y) * .1); }
    const nt = new THREE.DataTexture(d, n, n); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.magFilter = THREE.LinearFilter; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.generateMipmaps = true; nt.needsUpdate = true;
    const N = this.lite ? 110 : 260, geo = new THREE.PlaneGeometry(2, 2, N, N);
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, defines: this.lite ? {} : { HQ: 1 }, uniforms: { tD: { value: t }, tN: { value: nt }, tF: { value: this.fogT }, uC: { value: new THREE.Vector2() }, uR: { value: 100 }, uEx: { value: 3 }, uT: { value: 0 }, uD: { value: 100 }, uStorm: { value: 0 }, uCam: { value: this.cam.position } } });
    const m = new THREE.Mesh(geo, this.mat); m.frustumCulled = false; this.scene.add(m); this.N = N;
    const M = this.lam = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), mesh = g => { const o = new THREE.Mesh(g, M); o.visible = false; o.frustumCulled = false; this.scene.add(o); return o; };
    const wei = (c, o) => person(c, { hat: 1, skin: '#d9a67a', ...o });
    this.boat = mesh(bake(boatParts('#ead9ad', [...put(wei('#8f2f2a'), 0, .45, 1.5, .8), ...put(wei('#3a4f7a'), -.3, .45, .9, .75), ...put(wei('#3e6a52'), .3, .45, .8, .75), ...put(person('#e6dcc0'), -.4, .45, -.6, .75, 1.5), ...put(person('#e6dcc0'), .4, .45, -.9, .75, -1.5), ...put(person('#6b5a42', { band: '#2b2320' }), 0, .6, -2.2, .7, 3)])));
    this.crew = [wei('#8f2f2a'), wei('#3a4f7a', { pack: 1 }), wei('#3e6a52'), wei('#7a5a2c', { pack: 1 }), person('#4a5560', { spear: 1, belt: '#a63a2a', band: '#59646e' }), person('#e6dcc0', { pack: 1 })].map(p => mesh(bake(p)));
    const fb = bake(boatParts('#3b2f33', [...put(person('#3b3340', { spear: 1, band: '#a63a2a' }), -.25, .45, 1.4, .85), ...put(person('#4a3b2e', { spear: 1, band: '#a63a2a' }), .3, .45, .7, .85), ...put(person('#3b3340', { band: '#a63a2a' }), 0, .45, -1, .8)])), fp = bake(person('#3b3340', { spear: 1, band: '#a63a2a' }));
    this.fBoats = [mesh(fb), mesh(fb)]; this.fMen = Array.from({ length: 6 }, () => mesh(fp));
    const arrow = bake([[cyl(.02, .02, 1, 5), '#e8d7a8', 0, 0, 0, 1, 1, 1, Math.PI / 2]]); this.arrows = Array.from({ length: 14 }, () => mesh(arrow));
    this.vil = new THREE.InstancedMesh(village(), M, 40); this.vil.count = 0; this.vil.frustumCulled = false; this.scene.add(this.vil);
    this.flagG = flagGeo(); this.flags = [];
    const tree = bake([[cyl(.05, .09, .4, 5), '#4c3324', 0, .2, 0], [leaf, '#2b4a26', 0, .62, 0, .5, .4, .5], [leaf, '#3a5c2e', .28, .8, .16, .32, .3, .34], [leaf, '#24401f', -.3, .72, -.14, .34, .32, .32], [leaf, '#446835', -.04, .98, .04, .3, .26, .3]]);
    this.trees = new THREE.InstancedMesh(tree, M, this.lite ? 420 : 2600); this.trees.count = 0; this.trees.frustumCulled = false; this.scene.add(this.trees); this.tk = '';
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
    const v = this.v, k = Math.max(0, Math.min(1, (v.d - 60) / 700)), p = (36 + 40 * k * (2 - k)) * Math.PI / 180, c = this.cam, y = this.mat ? this.height(v.x, v.z) : 0;
    c.position.set(v.x + Math.sin(v.yaw) * Math.cos(p) * v.d, y + Math.sin(p) * v.d, v.z + Math.cos(v.yaw) * Math.cos(p) * v.d); if (this.mat) c.position.y = Math.max(c.position.y, this.height(c.position.x, c.position.z) + v.d * .12); c.lookAt(v.x, y, v.z); c.near = v.d * .05; c.far = v.d * 9; c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  project(x, z, up = 0) { const p = this._p || (this._p = new THREE.Vector3()); p.set(x, this.height(x, z) + up, z).applyMatrix4(this.cam.matrixWorldInverse); const ok = p.z < -this.cam.near; p.applyMatrix4(this.cam.projectionMatrix); return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, ok }; }
  pick(px, py) { const o = this.cam.position, d = new THREE.Vector3(px / this.w * 2 - 1, 1 - py / this.h * 2, .5).unproject(this.cam).sub(o).normalize(); if (d.y > -.02) return null; let h = 0, x, z; for (let i = 0; i < 6; i++) { const t = (h - o.y) / d.y; x = o.x + d.x * t; z = o.z + d.z * t; h = this.height(x, z); } return { x, z }; }
  setFlags(list) { this.flags.forEach(f => this.scene.remove(f)); this.flags = list.map(p => { const m = new THREE.Mesh(this.flagG, this.lam); m.position.set(p.x, 0, p.z); this.scene.add(m); return m; }); }
  plant() { // 見えている範囲の木を置き直す
    const v = this.v, g = Math.max(.8, v.d / (this.lite ? 20 : 48)), k = `${Math.round(v.x / g / 3)},${Math.round(v.z / g / 3)},${g.toFixed(1)}`; if (k === this.tk) return; this.tk = k; const T = this.trees, m = new THREE.Matrix4(), max = T.instanceMatrix.count; let n = 0;
    if (v.d < 130) { const R = this.lite ? 14 : 33, ci = Math.round(v.x / g / 3) * 3, cj = Math.round(v.z / g / 3) * 3; for (let j = -R; j <= R && n < max; j++) for (let i = -R; i <= R && n < max; i++) { const a = ci + i, b = cj + j, r = Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1, q = Math.abs(Math.sin(a * 39.35 + b * 11.13) * 24634.63) % 1, x = (a + r) * g, z = (b + q) * g, w = this.raw(x, z); if (w[1] < .7 || w[2] > -.35 || w[0] > 190 || r + w[0] / 200 < .42) continue; if (this.sites.some(s => Math.hypot(s.x - x, s.z - z) < v.d * .045)) continue; const s = v.d * (this.lite ? .0105 : .0085) * (.6 + q * .8); m.makeScale(s, s, s).setPosition(x, this.height(x, z) - s * .1, z); T.setMatrixAt(n++, m); } }
    T.count = n; T.instanceMatrix.needsUpdate = true;
  }
  render(dt) {
    this.t += dt; const v = this.v, u = this.mat.uniforms, t = this.t; this.aim();
    const R = Math.min(1300, v.d * 3.6), st = R / this.N * .9; u.uR.value = R; u.uC.value.set(Math.round(v.x / st) * st, Math.round(v.z / st) * st); u.uT.value = t; u.uD.value = v.d; u.uStorm.value += ((this.storm ? 1 : 0) - u.uStorm.value) * Math.min(1, dt * 2);
    this.plant(); const p = this.party, s = Math.min(v.d * .017, 5), y = this.height(p.x, p.z), rough = 1 + u.uStorm.value * 2.5;
    this.boat.visible = p.boat && !p.hide; if (p.boat) { this.boat.position.set(p.x, y + s * (.05 + .1 * Math.sin(t * 1.7) * rough), p.z); this.boat.rotation.set(Math.sin(t * 1.3) * .05 * rough, p.ang, Math.sin(t * 1.9) * .05 * rough); this.boat.scale.setScalar(s * .85); }
    this.crew.forEach((m, i) => { m.visible = !p.boat && !p.hide; if (!m.visible) return; const r = i >> 1, a = (i % 2 - .5) * 1.1, b = -r * 1.35 + 1.2, k = Math.cos(p.ang), n = Math.sin(p.ang), x = p.x + (a * k + b * n) * s, z = p.z + (b * k - a * n) * s; m.position.set(x, this.height(x, z) + (p.go ? Math.abs(Math.sin(t * 6 + i)) * .12 * s : 0), z); m.rotation.y = p.ang + (p.go ? Math.sin(t * 6 + i) * .08 : 0); m.scale.setScalar(s); });
    const F = this.foe, q = F ? Math.min(1, F.t = (F.t || 0) + dt * .8) : 0, hit = F?.mode === 'charge' ? .55 + .45 * Math.cos(t * 3) : 1;
    [...this.fBoats, ...this.fMen].forEach((m, i) => { const bt = i < 2, j = bt ? i : i - 2; m.visible = !!F && F.boat === bt; if (!m.visible) return; const a = bt ? (j ? 1 : -1) * 1.0 + p.ang : j / 6 * 6.28 + .4, d = s * (bt ? 6.5 : 4.2) * (1 + (1 - q) * 2.5) * (.62 + .38 * hit), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; m.position.set(x, this.height(x, z) + (bt ? s * .1 * Math.sin(t * 1.6 + j) : 0), z); m.rotation.y = Math.atan2(p.x - x, p.z - z) + (bt ? .5 * (j ? 1 : -1) : 0); m.scale.setScalar(s * .85); });
    this.arrows.forEach((m, i) => { m.visible = F?.mode === 'arrow'; if (!m.visible) return; const a = i * 2.4, f = (t * .9 + i * .137) % 1, d = s * 6 * (1 - f); m.position.set(p.x + Math.sin(a) * d, this.height(p.x, p.z) + s * (.8 + 7 * f * (1 - f)), p.z + Math.cos(a) * d); m.lookAt(p.x + Math.sin(a) * (d - s), this.height(p.x, p.z) + s * (.8 + 7 * (f + .16) * (1 - f - .16)), p.z + Math.cos(a) * (d - s)); m.scale.setScalar(s); });
    const mm = new THREE.Matrix4(), vs = Math.max(.35, Math.min(v.d * .0085, 4)); this.sites.forEach((o, i) => { mm.makeScale(vs, vs, vs).setPosition(o.x, this.height(o.x, o.z) - vs * .05, o.z); this.vil.setMatrixAt(i, mm); }); this.vil.count = v.d > 240 ? 0 : this.sites.length; this.vil.instanceMatrix.needsUpdate = true;
    this.flags.forEach(f => { f.position.y = this.height(f.position.x, f.position.z); f.scale.setScalar(Math.min(v.d * .02, 14)); f.rotation.y = v.yaw + Math.sin(t * 1.5) * .15; });
    this.r.render(this.scene, this.cam);
    // 重い端末では解像度を下げる
    if (dt > (this.lite ? .046 : .034) && dt < .5) { if (++this.slow > 40 && this.pr > .7) { this.pr = Math.max(.7, this.pr * .82); this.r.setPixelRatio(this.pr); this.r.setSize(this.w, this.h, false); this.slow = 0; } } else this.slow = Math.max(0, this.slow - 1);
  }
}

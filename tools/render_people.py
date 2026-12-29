"""風俗の情景に使う人物を Blender(Cycles) で描き、assets/scene/ と js/scenes.js に書き出す。
準備: python3.13 の環境に  pip install bpy==5.3.1 pillow anny==0.6.2 --no-deps(anny) を入れる。
使い方: python tools/render_people.py [人物名...] [--quick]
人体の形は MakeHuman/MPFB2 の CC0 データ(anny パッケージに同梱)。肌・髪・衣・持ち物はここで作る。"""
import bpy, gzip, json, math, os, sys, importlib.util
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
_s = importlib.util.find_spec('anny')
DATA = os.environ.get('MPFB') or os.path.join(os.path.dirname(_s.origin), 'data/mpfb2')
QUICK = '--quick' in sys.argv
rng = np.random.default_rng(7)
V3 = lambda *a: np.array(a, float)
norm = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---------- 人体 ----------
def load_base():
    v, vt, f, g, cur = [], [], [], {}, None
    for l in open(DATA + '/3dobjs/base.obj'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': cur = p[1]; g.setdefault(cur, [])
        elif p[0] == 'f': g[cur].append([tuple(int(x) - 1 for x in q.split('/')[:2]) for q in p[1:]])
    return np.array(v), np.array(vt), g
BV, BT, BG = load_base()
conv = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1) * .1          # y上・dm → z上・m(顔は -y)
def target(name, w, out):
    if not w: return
    for l in gzip.open(f'{DATA}/targets/{name}.target.gz', 'rt'):
        p = l.split()
        if len(p) == 4 and p[0][0] != '#': out[int(p[0])] += np.array([float(x) for x in p[1:]]) * w
def shape(c):
    v = BV.copy(); s = c.get('sex', 'male'); old = c.get('age', 0.); mus, wt = c.get('muscle', 0.), c.get('weight', 0.)
    for a, wa in (('young', 1 - old), ('old', old)):
        target(f'macrodetails/asian-{s}-{a}', wa, v)
        for m, wm in (('averagemuscle', 1 - abs(mus)), ('maxmuscle' if mus > 0 else 'minmuscle', abs(mus))):
            for k, wk in (('averageweight', 1 - abs(wt)), ('maxweight' if wt > 0 else 'minweight', abs(wt))):
                target(f'macrodetails/universal-{s}-{a}-{m}-{k}', wa * wm * wk, v)
    if s == 'female': target('macrodetails/height/female-young-averagemuscle-averageweight-minheight', .10, v)
    for k, w in c.get('face', {}).items():
        for n in ([k] if not k.startswith('*') else [k[1:].replace('?', 'l'), k[1:].replace('?', 'r')]): target(n, w, v)
    return v
RIG = json.load(open(DATA + '/rigs/standard/rig.default.json')); RIG = RIG.get('bones', RIG)
WGT = json.load(open(DATA + '/rigs/standard/weights.default.json'))['weights']
def rotb(a, b):
    a, b = Vector(a).normalized(), Vector(b).normalized(); return np.array(a.rotation_difference(b).to_matrix())
rot = lambda ax, deg: np.array(Matrix.Rotation(math.radians(deg), 3, Vector(ax)))

class Body:
    def __init__(s, c):
        v = shape(c); s.c = c; s.rest = conv(v); s.rest[:, 2] -= s.rest[:13380, 2].min(); s.n = len(v)
        cube = lambda n: s.rest[sorted({i for f in BG[n] for i, _ in f})].mean(0)
        def pt(d):
            st = d.get('strategy', 'CUBE')
            if st == 'CUBE': return cube(d['cube_name'])
            if st == 'MEAN': return s.rest[d['vertex_indices']].mean(0)
            if st == 'VERTEX': return s.rest[d['vertex_index']]
            return conv(np.array([d['default_position']]) * 10)[0]
        s.h = {b: pt(d['head']) for b, d in RIG.items()}; s.t = {b: pt(d['tail']) for b, d in RIG.items()}
        s.G = {}; s.pose(c.get('pose', {}))
        s.eye = {k: s.rest[sorted({i for f in BG[f'helper-{k}-eye'] for i, _ in f})] for k in 'lr'}
    def xf(s, b, p): R, t = s.G[b]; return p @ R.T + t
    def setb(s, b, Rw=None):
        """親の動きを受けつぎ、世界座標の回転 Rw を重ねる"""
        p = RIG[b]['parent']; R, t = s.G[p] if p else (np.eye(3), np.zeros(3)); H = R @ s.h[b] + t
        if Rw is not None: R = Rw @ R
        s.G[b] = (R, H - R @ s.h[b])
    def pose(s, P):
        order, seen = [], set()
        def add(b):
            if b in seen: return
            if RIG[b]['parent']: add(RIG[b]['parent'])
            seen.add(b); order.append(b)
        for b in RIG: add(b)
        kids = {}
        for b in RIG: kids.setdefault(RIG[b]['parent'], []).append(b)
        eul = P.get('rot', {}); s.wrist = {}
        for b in order:
            if b in s.G: continue
            Rw = None
            if b == 'root' and 'root' in P: Rw = np.array(Euler([math.radians(a) for a in P['root']]).to_matrix())
            if b in eul: Rw = np.array(Euler([math.radians(a) for a in eul[b]]).to_matrix())
            sd = b[-1]; sg = 1 if sd == 'L' else -1; k = b[:-2]
            if k == 'upperarm01' and ('arm' + sd) in P:
                a = P['arm' + sd]; s.setb(b); R, t = s.G[b]; S = R @ s.h[b] + t; E0, W0 = s.h['lowerarm01' + b[-2:]], s.h['wrist' + b[-2:]]
                l1, l2 = np.linalg.norm(E0 - s.h[b]), np.linalg.norm(W0 - E0); W = np.array(a['to'], float); d = W - S; D = min(np.linalg.norm(d), (l1 + l2) * .995); d = norm(d); W = S + d * D
                x = (l1 * l1 - l2 * l2 + D * D) / (2 * D); y = math.sqrt(max(0, l1 * l1 - x * x)); q = np.array(a.get('pole', (sg * .6, .5, -1)), float); q = norm(q - d * (q @ d)); El = S + d * x + q * y
                s.setb(b, rotb(R @ (E0 - s.h[b]), El - S)); s.setb('upperarm02' + b[-2:]); fb = 'lowerarm01' + b[-2:]; s.setb(fb); R, t = s.G[fb]; H = R @ E0 + t
                s.setb(fb, rotb(R @ (W0 - E0), W - H)); ax = norm(W - H)
                # 掌の向き
                f2 = 'lowerarm02' + b[-2:]; s.setb(f2); R, _ = s.G[f2]; wr = 'wrist' + b[-2:]
                kn = lambda f: s.h[f'finger{f}-1' + b[-2:]]; pn = R @ norm(np.cross(kn(2) - W0, kn(5) - W0)) * sg * -1; tw = 0
                if 'palm' in a:
                    want = np.array(a['palm'], float); want = norm(want - ax * (want @ ax)); cur = norm(pn - ax * (pn @ ax)); tw = math.degrees(math.atan2(np.cross(cur, want) @ ax, cur @ want))
                s.setb(f2, rot(ax, tw * .55)); s.setb(wr, rot(ax, tw * .45)); s.wrist[sd] = (W, ax)
                if 'hand' in a: R, _ = s.G[wr]; hd = R @ norm(s.h['finger3-1' + b[-2:]] - W0); s.setb(wr, rotb(hd, a['hand']) @ rot(ax, tw * .45))
                continue
            if k == 'upperleg01' and ('leg' + sd) in P:
                a = P['leg' + sd]; s.setb(b); R, t = s.G[b]; K0, A0 = s.h['lowerleg01' + b[-2:]], s.h['foot' + b[-2:]]
                s.setb(b, rotb(R @ (K0 - s.h[b]), a[0])); s.setb('upperleg02' + b[-2:]); fb = 'lowerleg01' + b[-2:]; s.setb(fb); R, t = s.G[fb]; s.setb(fb, rotb(R @ (A0 - K0), a[1])); s.setb('lowerleg02' + b[-2:]); ft = 'foot' + b[-2:]; s.setb(ft); R, _ = s.G[ft]
                if len(a) > 2: s.setb(ft, rotb(R @ (s.t[ft] - s.h[ft]), a[2]))
                continue
            if k.startswith('finger') and Rw is None:
                cu = P.get('curl' + sd, P.get('curl', .25)); f, j = int(k[6]), int(k[8]); s.setb(b); R, _ = s.G[b]
                if f == 1: Rw = rot(norm(R @ (s.h['finger5-1' + b[-2:]] - s.h['finger2-1' + b[-2:]])), 0) if j == 1 else None; Rw = rot(norm(R @ np.cross(s.t[b] - s.h[b], s.h['finger5-1' + b[-2:]] - s.h[b])), cu * (22 if j > 1 else 14))
                else: Rw = rot(norm(R @ (s.h['finger5-1' + b[-2:]] - s.h['finger2-1' + b[-2:]])) * sg, -cu * (72 if j == 2 else 55) * (.9 + .05 * f))
            s.setb(b, Rw)
        W = np.zeros(s.n); out = np.zeros_like(s.rest); wm = {}
        for b, l in WGT.items():
            if b not in s.G or not l: continue
            a = np.array(l); i = a[:, 0].astype(int); R, t = s.G[b]; out[i] += (s.rest[i] @ R.T + t) * a[:, 1:2]; W[i] += a[:, 1]; wm[b] = a
        z = W < 1e-6; out[~z] /= W[~z, None]; R, t = s.G['head']; out[z] = s.rest[z] @ R.T + t; s.P = out; s.wm = wm
        # 足の裏を地面に合わせる
        dz = out[:13380, 2].min(); s.dz = dz
        if P.get('ground', True): s.P[:, 2] -= dz; s.G = {b: (R, t - V3(0, 0, dz)) for b, (R, t) in s.G.items()}
    def part(s, *pre):
        m = np.zeros(s.n)
        for b, a in s.wm.items():
            if b.startswith(pre): m[a[:, 0].astype(int)] += a[:, 1]
        return m

# ---------- 質感 ----------
def mat(name, col=None, rough=.8, bump=(), sss=0, attr=None, metal=0, spec=.35, var=0, scale=8, sheen=0, stretch=(1, 1, 1), alpha=1, coat=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; I = b.inputs
    I['Roughness'].default_value = rough; I['Metallic'].default_value = metal; I['Specular IOR Level'].default_value = spec; I['Alpha'].default_value = alpha; I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = .08
    if sheen: I['Sheen Weight'].default_value = sheen; I['Sheen Roughness'].default_value = .5
    if sss: I['Subsurface Weight'].default_value = sss; I['Subsurface Radius'].default_value = (1, .32, .16); I['Subsurface Scale'].default_value = .009
    co = N.new('ShaderNodeAttribute'); co.attribute_name = 'rest'
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; L.new(co.outputs['Vector'], mp.inputs['Vector'])
    if attr: a = N.new('ShaderNodeAttribute'); a.attribute_name = attr; src = a.outputs['Color']
    else: a = N.new('ShaderNodeRGB'); a.outputs[0].default_value = (*col, 1); src = a.outputs[0]
    if var:
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 7; n.inputs['Roughness'].default_value = .62; L.new(mp.outputs[0], n.inputs['Vector'])
        r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .7; r.inputs['To Min'].default_value = 1 - var; r.inputs['To Max'].default_value = 1 + var * .55; L.new(n.outputs[0], r.inputs[0])
        x = N.new('ShaderNodeVectorMath'); x.operation = 'SCALE'; L.new(src, x.inputs[0]); L.new(r.outputs[0], x.inputs['Scale']); src = x.outputs[0]
    L.new(src, I['Base Color']); prev = None
    for sc, dist, st in bump:
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = 5; mq = N.new('ShaderNodeMapping'); mq.inputs['Scale'].default_value = st; L.new(co.outputs['Vector'], mq.inputs['Vector']); L.new(mq.outputs[0], n.inputs['Vector'])
        q = N.new('ShaderNodeBump'); q.inputs['Distance'].default_value = dist; q.inputs['Strength'].default_value = 1; L.new(n.outputs[0], q.inputs['Height'])
        if prev: L.new(prev, q.inputs['Normal'])
        prev = q.outputs[0]
    if prev: L.new(prev, I['Normal'])
    return m
hx = lambda h: tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))
cloth_mat = lambda h, silk=False, var=.22: mat('cloth', hx(h), .55 if silk else .92, [(260, .0009, (1, 1, .12)), (260, .0009, (.12, .12, 1)), (28, .003, (1, 1, .35))], var=var, scale=7, sheen=.25 if silk else .15, spec=.35 if silk else .12, stretch=(1, 1, .45))
wood_mat = lambda h='#6b4a2c': mat('wood', hx(h), .7, [(60, .001, (1, 1, .1))], var=.45, scale=40, stretch=(1, 1, .08))

def mesh(name, v, f, m=None, rest=None, smooth=True, coll=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], f); me.validate(); me.update(); o = bpy.data.objects.new(name, me)
    if coll: bpy.context.scene.collection.objects.link(o)
    if smooth: me.shade_smooth()
    if rest is not False: a = me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.asarray(v if rest is None else rest, np.float32).ravel())
    if m: me.materials.append(m)
    return o
def ev(o):
    """修飾を適用した頂点と面"""
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); f = [tuple(p.vertices) for p in me.polygons]
    return v.reshape(-1, 3).astype(float), f, me
def tube(path, r, n=14, caps=True, flat=None):
    """道すじに沿う管。r は半径の列か (rx, ry) の列"""
    p = np.array(path, float); r = np.array([x if np.ndim(x) else (x, x) for x in (r if np.ndim(r) else [r] * len(p))], float); T = norm(np.gradient(p, axis=0)); up = np.array(flat if flat is not None else ((0, 0, 1) if abs(T[0][2]) < .8 else (0, 1, 0)), float); v, f = [], []
    for i in range(len(p)):
        a = norm(np.cross(up, T[i])); b = np.cross(T[i], a); up = b
        for j in range(n): q = 2 * math.pi * j / n; v.append(p[i] + a * r[i][0] * math.cos(q) + b * r[i][1] * math.sin(q))
    for i in range(len(p) - 1):
        for j in range(n): k = (j + 1) % n; f.append((i * n + j, i * n + k, i * n + n + k, i * n + n + j))
    if caps: f += [tuple(range(n))[::-1], tuple(range(len(p) * n - n, len(p) * n))]
    return np.array(v), f
def spline(p, n=40):
    p = np.array(p, float); t = np.linspace(0, len(p) - 1, n); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for x in t: i = min(int(x), len(p) - 2); u = x - i; a, b, c, d = q[i:i + 4]; o.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(o)
def join(parts):
    v, f, n = [], [], 0
    for a, b in parts: v.append(np.asarray(a)); f += [tuple(i + n for i in q) for q in b]; n += len(a)
    return np.vstack(v), f
def lathe(prof, n=48, sq=1.):
    v, f = [], []
    for r, z in prof:
        for j in range(n): q = 2 * math.pi * j / n; v.append((r * math.cos(q), r * math.sin(q) * sq, z))
    for i in range(len(prof) - 1):
        for j in range(n): k = (j + 1) % n; f.append((i * n + j, i * n + k, i * n + n + k, i * n + n + j))
    return np.array(v), f
def box(c, h, bev=0):
    x, y, z = h; v = np.array([(a * x, b * y, d * z) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]) + np.array(c); return v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
def ball(c, r, n=12):
    r = np.broadcast_to(r, 3); return (lambda q: (q[0] * r + np.array(c), q[1]))(lathe([(max(math.sin(math.pi * i / n), .001), -math.cos(math.pi * i / n)) for i in range(n + 1)], n * 2))

# ---------- 肌 ----------
def lipmask(uv, n): im = np.asarray(Image.open(f'{DATA}/textures/mpfb_{n}.jpg').convert('L')) / 255.; h, w = im.shape; return im[np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]
def build_skin(B):
    c = B.c; faces = [f for f in BG['body']]; fi = [tuple(i for i, _ in f) for f in faces]
    def sub(v, uv=False):
        o = mesh('t', v[:13380], fi, rest=False)
        if uv: u = o.data.uv_layers.new(); u.data.foreach_set('uv', BT[[j for f in faces for _, j in f]].ravel())
        m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 2; V, F, me = ev(o); U = None
        if uv:
            k = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', k); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); U = np.zeros((len(V), 2)); U[lv] = k.reshape(-1, 2)
        bpy.data.objects.remove(o); return V, F, U
    R, F, U = sub(B.rest, True); P, _, _ = sub(B.P); B.R, B.SP, B.F = R, P, F
    el, er = B.eye['l'].mean(0), B.eye['r'].mean(0); E = (el + er) / 2; q = R - E; ax = np.abs(q[:, 0]); front = q[:, 1] < .05; B.E = E
    from mathutils import noise
    nz = lambda s, o=0: np.array([noise.noise(Vector((a * s + o, b * s, d * s))) for a, b, d in R])
    n1, n2 = nz(9), nz(38, 5); base = V3(*hx(c.get('skin', '#b98058'))); col = base[None] * (1 + .10 * n1 + .10 * n2)[:, None]
    def mix(m, t): nonlocal col; m = np.clip(m, 0, 1)[:, None]; col = col * (1 - m) + np.asarray(t) * m
    red = base * V3(1.10, .68, .62); hd = (np.abs(q[:, 2]) < .16)
    mix(.42 * np.exp(-((ax - .042) ** 2 + (q[:, 2] + .035) ** 2) / .022 ** 2) * front * hd, red); mix(.40 * np.exp(-(ax ** 2 + (q[:, 2] + .040) ** 2) / .014 ** 2) * front * hd, red); mix(.5 * lipmask(U, 'ears'), red)
    ex = np.sqrt(((ax - abs(el[0] - E[0])) / 1.5) ** 2 + (q[:, 2] - .001) ** 2); mix(.42 * np.exp(-(ex / .013) ** 2) * front * hd, base * V3(.62, .45, .40))
    lip = lipmask(U, 'lips'); mix(lip * .85, base * V3(*c.get('lip', (.80, .42, .40)))); mix(.6 * lipmask(U, 'fingernails') + .6 * lipmask(U, 'toenails'), base * V3(1.25, 1.12, 1.1)); mix(.75 * lipmask(U, 'aureolae'), base * V3(.55, .38, .34))
    # 地肌の髪の生え際、髭の剃りあと
    B.scalp = scalp(q); mix(.93 * B.scalp, (.012, .009, .008))
    if c.get('sex') != 'female' and not c.get('old'): mix(.16 * sm(-.045, -.062, q[:, 2]) * sm(-.125, -.10, q[:, 2]) * front * hd * (lip < .3), (.10, .10, .11))
    ink = V3(.035, .055, .085); arm = np.abs(R[:, 0]) > .19
    if c.get('tattoo'):                                                     # 文身: 腕に鋸歯と条、顔に弧線
        k = c['tattoo']; L = 'L'; d = np.zeros(len(R)); ang = np.zeros(len(R))
        for sd, sg in (('.L', 1), ('.R', -1)):
            S, El, W = B.h['upperarm01' + sd], B.h['lowerarm01' + sd], B.h['wrist' + sd]; side = R[:, 0] * sg > .15
            for a, b, o in ((S, El, 0), (El, W, np.linalg.norm(El - S))):
                u = norm(b - a); t = (R - a) @ u; r = R - a - t[:, None] * u; near = side & (t > -.02) & (t < np.linalg.norm(b - a)) & (np.linalg.norm(r, axis=1) < .085); d[near] = t[near] + o; ang[near] = np.arctan2(r[near][:, 1], r[near][:, 2])
        on = (d > .07) & (d < .46); per = .098; h = (d % per) / per; tri = np.abs(((ang * 2.2) % 1.) - .5) * 2
        pat = ((np.abs(h - .08) < .045) | (np.abs(h - .92) < .045) | ((h > .16) & (h < .16 + .50 * tri)) | (np.abs(h - .80) < .025)); mix(on * pat * .80 * k * (.85 + .3 * n2), ink)
        mix(.72 * k * front * hd * (ax > .026) * (ax < .066) * sm(.0021, .0010, np.abs(((q[:, 2] + .030 + (ax - .02) * .28 + .006 * 50) % .0105) - .00525)) * (q[:, 2] < -.026 + ax * .02) * (q[:, 2] > -.066), ink)
    if c.get('paint'): red2 = V3(*hx('#a8301c')); mix(.72 * front * hd * sm(.017, .012, np.sqrt((ax - .046) ** 2 + (q[:, 2] + .032) ** 2)), red2); mix(.7 * front * hd * (ax < .0045) * (q[:, 2] > .032) * (q[:, 2] < .062), red2)
    if c.get('dirt'): mix(c['dirt'] * sm(-.15, .45, n1 + .5 * n2), (.055, .035, .022))
    if 'below' in c: mix(.5 * sm(.12, 0, B.SP[:, 2] - c['below']), base * .55)
    wet = c.get('wet'); m = mat('skin', None, .34 if wet else .50, [(900, .00035, (1, 1, 1)), (260, .00045, (1, 1, 1))], sss=.35, attr='col', spec=.5, coat=.35 if wet else 0)
    vis = [f for f in F if R[list(f), 2].max() > .10] if c['dress'] in ('robe', 'armor') else F; o = mesh('body', P, vis, m, R); a = o.data.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.hstack([np.clip(col, 0, 1), np.ones((len(R), 1))]).astype(np.float32).ravel()); B.obj = o; B.bvh = BVHTree.FromPolygons([tuple(p) for p in P], F)
    # 目
    for k in 'lr':
        e = B.eye[k]; C = e.mean(0); r = (e.max(0) - e.min(0)).max() / 2 * 1.0; v, f = ball((0, 0, 0), 1, 40); v = v[:, [0, 2, 1]] * V3(1, -1, 1); f = [q[::-1] for q in f]; gz = c.get('gaze', (0, 0)); th = np.arccos(np.clip(-v[:, 1], -1, 1)); d = np.degrees(th)
        cc = np.where(d[:, None] < 10, V3(.002, .002, .002), np.where(d[:, None] < 28, V3(.045, .019, .008) * (1.4 - .5 * np.abs(d - 19)[:, None] / 9), V3(.56, .50, .45) * (1 - .25 * sm(30, 75, d))[:, None])); cc[(d > 25) & (d < 29)] = (.012, .007, .005); v = v * (1 + .05 * np.exp(-(d / 22) ** 2))[:, None]
        v = v @ np.array(Euler((math.radians(gz[1]), 0, math.radians(gz[0]))).to_matrix()).T * r + C; R_, t_ = B.G['head']; eo = mesh('eye', v @ R_.T + t_, f, mat('eye', None, .12, attr='col', spec=.6, coat=1)); a = eo.data.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.hstack([cc, np.ones((len(v), 1))]).astype(np.float32).ravel())
def scalp(q):
    x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]                              # y は奥が正
    line = np.interp(y, [-.03, .0, .025, .045, .065, .085, .105, .135], [.064, .060, .046, .012, -.004, .012, -.036, -.055]); ear = (x > .070) & (z < .024) & (y > .055) & (y < .115)
    return sm(-.004, .007, z - line - .010 * sm(.0, .05, x) * (y < .03)) * (z > -.07) * ~ear * (y > -.05)

# ---------- 髪 ----------
def hair_mat(col=(.010, .008, .007), rough=.32):
    m = bpy.data.materials.new('hair'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); h = N.new('ShaderNodeBsdfHairPrincipled'); h.parametrization = 'COLOR'; h.inputs['Color'].default_value = (*col, 1); h.inputs['Roughness'].default_value = rough; h.inputs['Random Roughness'].default_value = .3; o = N.new('ShaderNodeOutputMaterial'); L.new(h.outputs[0], o.inputs[0]); return m
def strands(S, r, m, tip=.35):
    """S: (本数, 点, 3)"""
    S = np.asarray(S, np.float32); n, k, _ = S.shape; hc = bpy.data.hair_curves.new('hair'); hc.add_curves([k] * n); hc.points.foreach_set('position', S.ravel()); rr = np.linspace(1, tip, k)[None] * r * rng.uniform(.7, 1.2, (n, 1)); hc.points.foreach_set('radius', rr.astype(np.float32).ravel()); o = bpy.data.objects.new('hair', hc); bpy.context.scene.collection.objects.link(o); hc.materials.append(m); return o
def roots(B, mask, n):
    """mask>0 の面から根もとを選ぶ。戻り値: 静止時の位置, 姿勢後の位置, 法線"""
    F = np.array([f for f in B.F if len(f) == 4]); w = mask[F].mean(1); keep = w > .25; F = F[keep]; w = w[keep]; a = B.SP[F]; ar = np.linalg.norm(np.cross(a[:, 2] - a[:, 0], a[:, 3] - a[:, 1]), axis=1) * w; i = rng.choice(len(F), n, p=ar / ar.sum()); u, v = rng.random((2, n, 1)); bl = lambda X: (X[F[i, 0]] * (1 - u) + X[F[i, 1]] * u) * (1 - v) + (X[F[i, 3]] * (1 - u) + X[F[i, 2]] * u) * v
    return bl(B.R), bl(B.SP), norm(np.cross(a[i, 2] - a[i, 0], a[i, 3] - a[i, 1]))
def push(bv, p, off):
    q, n, _, d = bv.find_nearest(p)
    if q is None: return p
    s = (Vector(p) - q).dot(n); return p if s > off else np.array(q + n * off)
HR = lambda B, p: (lambda G: p @ G[0].T + G[1])(B.G['head'])
def hair(B, bvs):
    c = B.c; st = c.get('hair', 'top'); hm = hair_mat(c.get('hcol', (.010, .008, .007))); E = B.E; N = 5000 if QUICK else 13000; R0, P0, N0 = roots(B, B.scalp, N); K = 14; hR = B.G['head'][0]; D = lambda *a: hR @ V3(*a)
    top = B.R[(np.abs(B.R[:, 0]) < .02) & (B.R[:, 1] > E[1] + .04) & (B.R[:, 1] < E[1] + .12)][:, 2].max(); B.top = top
    if st in ('top', 'hat'):
        kn = V3(0, E[1] + .100, top - .004); S = np.empty((N, K, 3))
        for i in range(N):
            jit = rng.normal(0, .006, 3); tg = kn + jit * V3(1, 1, .2); lift = rng.uniform(.0015, .0085)
            for k in range(K): t = k / (K - 1); p = HR(B, R0[i] * (1 - t) + tg * t); S[i, k] = push(B.bvh, p, .0012 + lift * math.sin(math.pi * min(1, t * 1.05)) ** .6 + .010 * t ** 6)
        S += rng.normal(0, .0005, S.shape); strands(S, .00042, hm)
        if st == 'top':                                                      # 髻: 束ねて折り返し、紐で結ぶ
            n = 1800; a = rng.uniform(0, 2 * np.pi, n); w = rng.uniform(.55, 1, n); t = np.linspace(0, 1, 16)[None]; z = .066 * np.sin(t * np.pi * .55) / math.sin(np.pi * .55); rad = (.013 + .019 * np.sin(np.clip(t * 1.25, 0, 1) * np.pi) ** .8) * w[:, None] * (1 - .55 * sm(.75, 1, t)); tw = a[:, None] + t * 1.7
            z = z * np.ones((n, 1)); S = np.stack([rad * np.cos(tw) * 1.12, E[1] + .100 + rad * np.sin(tw) * .9 + z * .22, top - .004 + z], 2) + rng.normal(0, .0006, (n, 16, 3)); strands(HR(B, S.reshape(-1, 3)).reshape(n, 16, 3), .0005, hm, .8)
            v, f = lathe([(.0175 + .003 * math.cos(q), .008 + .006 * math.sin(q)) for q in np.linspace(0, 2 * np.pi, 9)]); mesh('cord', HR(B, v + V3(0, E[1] + .102, top)), f, cloth_mat('#d8cdb2'))
            v, f = ball((0, E[1] + .112, top + .018), (.021, .021, .032)); mesh('core', HR(B, v), f, mat('dk', (.008, .006, .005), .6))
    else:
        # 流す髪: 頭と衣に沿って重力で垂らす
        wild = st == 'wild'; ln = {'long': .62, 'wild': .42, 'mizura': 0, 'queen': .80}[st]; K = 46
        if st == 'mizura':
            S = np.empty((N, 14, 3))
            for i in range(N):
                sg = 1 if R0[i][0] > 0 else -1; tg = V3(sg * .083, E[1] + .083, E[2] + .012) + rng.normal(0, .004, 3)
                for k in range(14): t = k / 13; mid = R0[i] * (1 - t) + tg * t; S[i, k] = push(B.bvh, HR(B, mid), .0015 + .007 * math.sin(math.pi * t) ** .6 + .004 * t)
            strands(S, .00042, hm)
            for sg in (1, -1):
                n = 1500; a = rng.uniform(0, 2 * np.pi, n); rr = .0125 * np.sqrt(rng.random(n)); t = np.linspace(0, 2 * np.pi, 34)[None]; pin = .55 + .45 * np.abs(np.sin(t)) ** .5
                C = np.stack([sg * (.094 + (rr * np.cos(a))[:, None] * pin * 1.2 + .004 * np.sin(t) * 0), E[1] + .083 + (.019 + (rr * np.sin(a))[:, None] * pin) * np.sin(t), E[2] - .040 + (.052 + (rr * np.sin(a))[:, None] * pin) * np.cos(t)], 2); strands(HR(B, C.reshape(-1, 3)).reshape(n, 34, 3), .00045, hm, .9)
                v, f = tube([(sg * .080, E[1] + .083, E[2] - .040), (sg * .110, E[1] + .083, E[2] - .040)], [(.026, .010)] * 2, 20); mesh('cord', HR(B, v), f, cloth_mat('#c9b27a'))
        else:
            S = np.empty((N, K, 3)); part = 0; Hz = HR(B, E)
            for i in range(N):
                r = R0[i] - E; sg = 1 if r[0] > 0 else -1; L = ln * rng.uniform(.82, 1.04); h = L / (K - 1); p = P0[i] + N0[i] * .001; off = rng.uniform(.002, .012 if not wild else .022); S[i, 0] = p
                d = D(sg * .8, .45, .15) if not wild else norm(N0[i] * .5 + rng.normal(0, .3, 3)); fr = r[1] < .10; wob = rng.normal(0, 1, 3); ph = rng.uniform(0, 6)
                for k in range(1, K):
                    s = k * h; bk = D(0, 1, 0); g = V3(0, 0, -1.) + bk * (.55 if s < .16 else .10) + V3(sg, 0, 0) * (.25 if s < .05 else -.10 if s > .14 else 0)
                    if s > .15 and not wild: c0 = HR(B, V3(0, E[1] + .115, 0)); g = g + V3((c0[0] - p[0]) * 5.5, max(0, c0[1] - p[1]) * 6, 0)
                    if wild: g = g + (hR @ V3(sg * 1.5, .5, 0) * (1 if s < .17 else .25) if r[1] < .055 else 0) + wob * .10 + V3(math.sin(s * 60 + ph), math.cos(s * 52 + ph), 0) * .32; 
                    d = norm(d * (.60 if not wild else .74) + g * (.40 if not wild else .26)); p = p + d * h
                    for bv in bvs: p = push(bv, p, off if s > .02 else .002)
                    if p[2] < .004: p[2] = .004
                    S[i, k] = p
            strands(S, .00045 if not wild else .0006, hm)
            if st == 'long':
                q = S[:, int(.30 / ln * (K - 1))]; C = q.mean(0); v, f = lathe([(.030 + .004 * math.cos(a), .007 * math.sin(a)) for a in np.linspace(0, 2 * np.pi, 9)], sq=.7); mesh('tie', v + C, f, cloth_mat('#efe9da'))
    # 眉と睫毛
    n = 420; fem = c.get('sex') == 'female'
    for sg in (1, -1):
        t = rng.random(n); ex = abs(B.eye['l'].mean(0)[0]); x = ex - .019 + .043 * t; z = .0185 + .0060 * np.sin(np.clip(t * 1.15, 0, 1) * np.pi * .8) + rng.normal(0, 1, n) * (.0010 if fem else .0019) * (1.15 - t); Q = np.stack([sg * x, np.full(n, E[1] - .06), E[2] + z], 1); S = np.empty((n, 4, 3)); dr = norm(np.stack([np.full(n, sg * 1.), np.full(n, .25), .35 - .8 * t], 1))
        for i in range(n):
            h = B.bvh.ray_cast(Vector(HR(B, Q[i])), Vector(D(0, 1, 0)), .2); p = np.array(h[0]) if h[0] is not None else HR(B, Q[i])
            for k in range(4): S[i, k] = push(B.bvh, p + (hR @ dr[i]) * .0022 * k, .0003 + .0003 * k)
        strands(S, .00020 if fem else .00026, hm)
    lf = [tuple(i for i, _ in f) for k in ('helper-l-eyelashes-1', 'helper-r-eyelashes-1', 'helper-l-eyelashes-2', 'helper-r-eyelashes-2') for f in BG.get(k, [])]; mesh('lash', B.P, lf, mat('lash', (.008, .006, .005), .7, alpha=.55 if fem else .32))
    b = c.get('beard')
    if b:
        q = B.R - E; x, z = np.abs(q[:, 0]), q[:, 2]; fr = q[:, 1] < .05; lip = z + .066
        mo = np.exp(-((z + .0535 + x * .28) / .0042) ** 2) * (x > .003) * (x < .030) * fr; ch = np.exp(-(x / .020) ** 2) * sm(-.080, -.086, z) * sm(-.125, -.112, z) * fr; jaw = sm(-.062, -.082, z) * sm(-.135, -.115, z) * (q[:, 1] < .055) * (x > .02) * (x < .075)
        for mk, n, L, w in ((mo, 1100, .024 if b < 2 else .05, 1), (ch, 1500, .03 + .055 * b, 2)) + (((jaw, 2600, .10, 3),) if b >= 2 else ()):
            r0, p0, n0 = roots(B, mk, n); S = np.empty((n, 14, 3)); M = HR(B, E + V3(0, -.045, -.2))
            for i in range(n):
                p = p0[i]; sg = np.sign(r0[i][0]) or 1; d = norm(n0[i] * .5 + D(sg * (.9 if w == 1 else .05), -.1, -.6)); l = L * rng.uniform(.55, 1.05) / 13; S[i, 0] = p
                for k in range(1, 14):
                    g = D(sg * .25 if w == 1 else 0, 0, -1) + (V3((M[0] - p[0]) * 14, 0, 0) if w == 2 and b < 2 else rng.normal(0, .5, 3) if b >= 2 else 0); d = norm(d * .72 + g * .28); p = push(B.bvh, p + d * l, .001 + .0005 * k)
                    for bv in bvs[1:]: p = push(bv, p, .004)
                    S[i, k] = p
            strands(S, .00030, hm)

# ---------- 衣 ----------
def slices(B, z0, z1, n, ease, mask):
    """体の輪切りの外形を測り、ゆとりを足した楕円の列"""
    P = B.P[:13380][mask[:13380] > .5]; o = []
    for z in np.linspace(z0, z1, n):
        q = P[np.abs(P[:, 2] - z) < .035]; q = q if len(q) > 8 else P[np.argsort(np.abs(P[:, 2] - z))[:30]]; a, b = q.min(0), q.max(0); o.append([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, (b[0] - a[0]) / 2 + ease, (b[1] - a[1]) / 2 + ease])
    return np.array(o)
def loft(s, n=40, pw=2.4):
    v, f = [], []
    for x, y, z, rx, ry in s:
        for j in range(n): q = 2 * math.pi * j / n; ca, sa = math.cos(q), math.sin(q); v.append((x + rx * abs(ca) ** (2 / pw) * np.sign(ca), y + ry * abs(sa) ** (2 / pw) * np.sign(sa), z))
    for i in range(len(s) - 1):
        for j in range(n): k = (j + 1) % n; f.append((i * n + j, i * n + k, i * n + n + k, i * n + n + j))
    return np.array(v), f + [tuple(range(n))[::-1], tuple(range(len(s) * n - n, len(s) * n))]
def cloth(B, parts, cut, m, belt=None, vox=.012, frames=46, pin=None, stiff=1., thick=.0022, col=(), name='cloth', gather=1.0, neck=None):
    """閉じた形を合わせて格子化し、口を切り開いてから、体に着せて落とす"""
    sc = bpy.context.scene; o = mesh('g', *join(parts), rest=False)
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = vox if not QUICK else vox * 1.35; r.adaptivity = 0; q = o.modifiers.new('s', 'SMOOTH'); q.iterations = 6; q.factor = .5; V, F, _ = ev(o); bpy.data.objects.remove(o)
    kill = cut(V); F = [f for f in F if not kill[list(f)].any()]; used = np.unique([i for f in F for i in f]); mp = -np.ones(len(V), int); mp[used] = np.arange(len(used)); V = V[used]; F = [tuple(int(mp[i]) for i in f) for f in F]
    o = mesh(name, V, F, m); w = np.zeros(len(V)); T = V.copy()
    if belt:                                                                 # 帯の所は体まで絞る
        z, h = belt[0], belt[1]; s = slices(B, z - .02, z + .02, 3, .010, B.part('spine', 'pelvis', 'root'))[1]; b = np.abs(V[:, 2] - z) < h; a = np.arctan2((V[:, 1] - s[1]) / s[4], (V[:, 0] - s[0]) / s[3]); d = np.hypot((V[:, 0] - s[0]) / s[3], (V[:, 1] - s[1]) / s[4]); b &= d < 1.9
        T[b, 0] = s[0] + s[3] * np.cos(a[b]); T[b, 1] = s[1] + s[4] * np.sin(a[b]); w[b] = 1; B.belt = s
    if neck: N_ = V - neck[0]; e = np.zeros(len(V), bool); cnt = {}
    if neck:
        for f in F:
            for a, b in zip(f, f[1:] + f[:1]): k_ = (min(a, b), max(a, b)); cnt[k_] = cnt.get(k_, 0) + 1
        for (a, b), n_ in cnt.items():
            if n_ == 1: e[a] = e[b] = True
        w = np.maximum(w, e & (np.linalg.norm(N_, axis=1) < neck[1]))
    if pin is not None: w = np.maximum(w, pin(V))
    o.shape_key_add(name='a'); k = o.shape_key_add(name='b'); k.data.foreach_set('co', T.astype(np.float32).ravel()); k.value = 0; k.keyframe_insert('value', frame=1); k.value = 1; k.keyframe_insert('value', frame=16)
    vg = o.vertex_groups.new(name='pin')
    for x in np.unique(w[w > 0]): vg.add([int(i) for i in np.nonzero(w == x)[0]], float(x), 'REPLACE')
    for t in [B.sobj, *col]:
        if not any(x.type == 'COLLISION' for x in t.modifiers): t.modifiers.new('c', 'COLLISION'); t.collision.thickness_outer = .004; t.collision.cloth_friction = 12
    c = o.modifiers.new('c', 'CLOTH'); s = c.settings; s.quality = 7; s.mass = .22; s.tension_stiffness = s.compression_stiffness = 14 * stiff; s.shear_stiffness = 6 * stiff; s.bending_stiffness = .35 * stiff; s.air_damping = 2.5; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = 1 - gather if gather != 1 else 0
    c.collision_settings.distance_min = .004; c.collision_settings.collision_quality = 3; c.collision_settings.use_self_collision = True; c.collision_settings.self_distance_min = .003; c.point_cache.frame_start = 1; c.point_cache.frame_end = 80
    for fr in range(1, (frames if not QUICK else 34) + 1): sc.frame_set(fr)
    P, F2, _ = ev(o); bpy.data.objects.remove(o); sc.frame_set(1); o = mesh(name, P, F2, m, V)
    x = o.modifiers.new('sm', 'SMOOTH'); x.factor = .5; x.iterations = 2; x = o.modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 1; P2, F3, _ = ev(o); o['bv'] = 1; g = BVHTree.FromPolygons([tuple(p) for p in P2], F3); x = o.modifiers.new('t', 'SOLIDIFY'); x.thickness = thick; x.offset = 1; x.use_rim = True
    return o, g
def ring(B, z, m, r=.011, off=.012, tilt=0, n=90, twist=True, h=None):
    """帯: 胴の外形に沿う縄か布帯"""
    s = B.belt; a = np.linspace(0, 2 * np.pi, n, endpoint=False); p = np.stack([s[0] + (s[3] + off) * np.cos(a), s[1] + (s[4] + off) * np.sin(a), z + tilt * np.cos(a)], 1); p = np.vstack([p, p[:2]])
    if h: v, f = tube(p, [(h, .005)] * len(p), 12, flat=None); T = norm(np.gradient(p, axis=0)); v = np.array([p[i] + V3(0, 0, 1) * h * math.cos(q) * (1 + .06 * math.sin(i * .9)) + np.cross(T[i], V3(0, 0, 1)) * .006 * math.sin(q) for i in range(len(p)) for q in np.linspace(0, 2 * np.pi, 12, endpoint=False)]); return mesh('belt', v, f, m)
    out = []
    for k in range(3 if twist else 1):
        u = np.linspace(0, 1, 420); q = np.stack([np.interp(u * (len(p) - 1), np.arange(len(p)), p[:, j]) for j in range(3)], 1); N = norm(q - V3(s[0], s[1], 0) * V3(1, 1, 0) - V3(0, 0, 1) * q[:, 2:3]); ph = u * 2 * np.pi * 34 + k * 2.094; c = q + (N * np.cos(ph)[:, None] + V3(0, 0, 1) * np.sin(ph)[:, None]) * r * .55; out.append(tube(c, r * .60, 8))
    return mesh('belt', *join(out), m)
def drape(B, bv, pts, w, m, off=.004, thick=.003, n=60, wav=.0):
    """衣の表面に沿わせた細布(衿・たすき・結び余り)"""
    p = spline(pts, n); c = V3(B.P[:13380][:, 0].mean(), 0, 0); L, N = [], []
    for q in p:
        h = bv.find_nearest(q); k, nn = np.array(h[0]), np.array(h[1]); L.append(k + nn * off); N.append(nn)
    L, N = np.array(L), norm(np.array(N)); 
    for _ in range(3): L[1:-1] = (L[:-2] + 2 * L[1:-1] + L[2:]) / 4; N[1:-1] = norm(N[:-2] + 2 * N[1:-1] + N[2:])
    T = norm(np.gradient(L, axis=0)); S = norm(np.cross(N, T)); M = 7; v, f, r = [], [], []
    for i in range(n):
        ww = w if not np.ndim(w) else np.interp(i / (n - 1), np.linspace(0, 1, len(w)), w)
        for j in range(M):
            u = j / (M - 1) * 2 - 1; q = L[i] + S[i] * u * ww / 2; h = bv.find_nearest(q); e = np.array(h[0]) + np.array(h[1]) * (off + wav * math.sin(u * 5 + i * .15)) if h[3] < .06 else q; v.append(e * .7 + q * .3 if h[3] > .02 else e); r.append((u * ww / 2, 0, i / n * 1.2))
    f = [(i * M + j, i * M + j + 1, i * M + M + j + 1, i * M + M + j) for i in range(n - 1) for j in range(M - 1)]; o = mesh('band', v, f, m, r); x = o.modifiers.new('sm', 'SMOOTH'); x.iterations = 3; x = o.modifiers.new('t', 'SOLIDIFY'); x.thickness = thick; x.offset = 1; x = o.modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 1; return o
def beads(B, bv, z, drop, m, n=30, r=.0075, r2=None, back=.03):
    N = B.G['neck01']; C = B.xf('neck01', B.h['neck01']); a = np.linspace(-np.pi * .80, np.pi * .80, 80); p = np.stack([C[0] + .072 * np.sin(a) * (1 + .35 * np.cos(a / 2)), C[1] + .02 - .075 * np.cos(a) * (1 + drop * .5), np.full(80, z) + .045 * (1 - np.cos(a)) * .9 - drop * .06 * (np.cos(a) + 1)], 1); q = [push(bv, push(B.bvh, x, r + .001), r + .001) for x in p]; q = np.array(q)
    for _ in range(4): q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); n = int(d[-1] / (r * 2.05)); q = np.stack([np.interp(np.linspace(0, d[-1], n), d, q[:, j]) for j in range(3)], 1); mesh('beads', *join([ball(x, r * rng.uniform(.88, 1.06), 7) for x in q]), m); return q[n // 2]
def rod(a, b, r, m, n=12): return mesh('rod', *tube(np.linspace(a, b, 12), r, n), m)

# ---------- 人物 ----------
HANG = lambda s, y=-.02: dict(to=(s * .29, y, .80), pole=(s * .5, 1, 0), palm=(-s, .15, 0))
def P(L=None, R=None, **k): return dict(armL=L or HANG(1), armR=R or HANG(-1, .02), rot={'clavicle.L': (0, 6, 0), 'clavicle.R': (0, -6, 0), 'head': (3, 0, 0), **k.pop('rot', {})}, legL=((.10, -.02, -1), (.03, .03, -1), (.32, -1, -.35)), legR=((-.12, .03, -1), (-.05, .06, -1), (-.42, -1, -.35)), **k)
FOLD = lambda s, z=.97: dict(to=(s * .055, -.205 - (.022 if s < 0 else 0), z + (.012 if s < 0 else 0)), pole=(s * 1, .5, -.6), palm=(0, 1, .1), hand=(-s * .92, -.05, -.30))
BOW = lambda s: dict(to=(s * .045, -.27, 1.10), pole=(s * 1, .5, -.8), palm=(-s, .2, .1), hand=(-s * .75, -.5, .15))
HOLD = lambda s, x=.11, y=-.30, z=1.03: dict(to=(s * x, y, z), pole=(s * 1, .6, -.9), palm=(-s, 0, .5), hand=(-s * .2, -1, .1))
F1 = {'*eyes/?-eye-height2-decr': .35, 'nose/nose-width1-incr': 0}
F1 = {'*eyes/?-eye-height2-decr': .30, 'head/head-rectangular': .25}; F2 = {'head/head-square': .45, '*cheek/?-cheek-bones-incr': .5, '*eyes/?-eye-height2-decr': .4, 'chin/chin-width-incr': .4}; F3 = {'head/head-oval': .5, 'chin/chin-height-incr': .3, '*eyes/?-eye-height2-decr': .2}; F4 = {'head/head-round': .5, '*cheek/?-cheek-volume-incr': .4}
MAN = dict(sex='male', muscle=.25, weight=-.12, skin='#a96f47', tattoo=.9, face=F1, dress='tunic', cloth='#cdbf9b', band=1)
WOM = dict(sex='female', weight=-.05, skin='#c08d66', face=F3, dress='long', hair='long', lip=(.78, .34, .32))
WEI = dict(sex='male', weight=.12, skin='#c1906a', face=F3, dress='robe', hair='hat', cloth='#7d2622', collar='#ddd0b2', pose=P(BOW(1), BOW(-1), curl=.55), gaze=(0, -2))
C = {
 'man': {**MAN, 'pose': P(rot={'head': (2, 0, 8)}), 'yaw': 22},
 'man_beard': {**MAN, 'age': .45, 'beard': 1.1, 'face': F2, 'cloth': '#b5a27b', 'pose': P(R=HOLD(-1, .14, -.24, 1.0)), 'yaw': -20},
 'man_point': {**MAN, 'face': F4, 'pose': P(L=dict(to=(.62, -.30, 1.46), pole=(.5, .3, -1), palm=(0, 0, -1)), curlL=.12, rot={'head': (0, 0, 25)}), 'yaw': 15},
 'man_give': {**MAN, 'age': .3, 'beard': .7, 'face': F2, 'cloth': '#bfae86', 'pose': P(HOLD(1, .06, -.38, 1.08), HOLD(-1, .06, -.38, 1.08), rot={'head': (10, 0, 0), 'spine02': (5, 0, 0)}), 'yaw': 32},
 'man_clap': {**MAN, 'pose': P(dict(to=(.030, -.28, 1.20), pole=(1, .3, -.6), palm=(-1, 0, 0), hand=(-.05, -.6, .8)), dict(to=(-.030, -.28, 1.20), pole=(-1, .3, -.6), palm=(1, 0, 0), hand=(.05, -.6, .8)), curl=.05, rot={'head': (12, 0, 0)}), 'yaw': 25},
 'man_white': {**MAN, 'cloth': '#e9e4d6', 'sash': 0, 'pose': P(FOLD(1, 1.04), FOLD(-1, 1.04), curl=.2, rot={'head': (12, 0, 0)}), 'yaw': 15},
 'man_carry': {**MAN, 'face': F4, 'cloth': '#c3b48d', 'pose': P(dict(to=(.155, -.25, 1.00), pole=(1, .6, -.6), palm=(-1, 0, .3), hand=(-.4, -.8, .1)), dict(to=(-.155, -.25, 1.00), pole=(-1, .6, -.6), palm=(1, 0, .3), hand=(.4, -.8, .1)), curl=.3), 'prop': 'jar', 'yaw': 20},
 'archer': {**MAN, 'muscle': .5, 'face': F2, 'cloth': '#a18d63', 'pose': P(dict(to=(.12, -.20, 1.40), pole=(1, .5, .15), palm=(0, .3, -1), hand=(-.8, -.3, 0)), dict(to=(-.66, -.24, 1.37), pole=(-.2, .3, -1), palm=(0, -1, 0), hand=(-1, -.1, .1)), curl=.95, rot={'head': (0, 0, -38), 'spine02': (0, 0, -8)}), 'prop': 'bow', 'yaw': 8},
 'spear': {**MAN, 'muscle': .5, 'cloth': '#b5a477', 'pose': P(dict(to=(.36, -.20, 1.16), pole=(1, .4, -.7), palm=(-1, -.2, 0), hand=(-.15, -1, .1)), dict(to=(-.20, -.27, .98), pole=(-1, .4, -.6), palm=(1, 0, 0)), curl=1.05), 'prop': 'spear', 'yaw': 8},
 'woman': {**WOM, 'cloth': '#c2a271', 'pose': P(FOLD(1), FOLD(-1), curl=.18), 'yaw': -18},
 'woman_white': {**WOM, 'cloth': '#ece7da', 'belt': '#ece7da', 'face': F4, 'pose': P(FOLD(1, 1.02), FOLD(-1, 1.02), curl=.18, rot={'head': (14, 0, 0)}), 'yaw': -12},
 'woman_red': {**WOM, 'cloth': '#a4442f', 'face': F4, 'pose': P(R=HOLD(-1, .10, -.24, 1.02)), 'yaw': -20},
 'woman_hemp': {**WOM, 'cloth': '#d6caa9', 'pose': P(HOLD(1, .12, -.28, 1.03), HOLD(-1, .12, -.28, 1.03)), 'yaw': 18},
 'chief': {**MAN, 'age': .5, 'beard': 1.3, 'face': F2, 'weight': .25, 'tattoo': .8, 'paint': 1, 'hair': 'mizura', 'band': 2, 'dress': 'coat', 'cloth': '#2b5a60', 'sash': '#b98d3c', 'pose': P(FOLD(1, 1.03), FOLD(-1, 1.03), curl=.25), 'yaw': -20},
 'wei': {**WEI, 'age': .4, 'beard': 1.2, 'yaw': 18}, 'wei_plain': {**WEI, 'yaw': 18},
 'wei_box': {**WEI, 'age': .5, 'beard': 1.3, 'prop': 'box', 'pose': P(HOLD(1, .10, -.31, 1.10), HOLD(-1, .10, -.31, 1.10), curl=.5), 'yaw': 16},
 'wei_scroll': {**WEI, 'prop': 'scroll', 'pose': P(HOLD(1, .15, -.31, 1.10), HOLD(-1, .15, -.31, 1.10), curl=.8, rot={'head': (16, 0, 0)}), 'yaw': 14},
 'wei_blue': {**WEI, 'face': F4, 'cloth': '#2c4166', 'prop': 'scroll', 'pose': P(HOLD(1, .15, -.31, 1.10), HOLD(-1, .15, -.31, 1.10), curl=.8, rot={'head': (12, 0, 0)}), 'yaw': -16},
 'wei_green': {**WEI, 'age': .3, 'beard': .8, 'face': F2, 'cloth': '#345a42', 'yaw': -18}, 'wei_brown': {**WEI, 'age': .6, 'beard': 1, 'cloth': '#6b4a28', 'yaw': -14},
 'guard': {**MAN, 'tattoo': 0, 'skin': '#b3805a', 'muscle': .5, 'beard': .9, 'face': F2, 'dress': 'armor', 'cloth': '#73282a', 'hair': 'hat', 'pose': P(dict(to=(.36, -.22, 1.16), pole=(1, .4, -.7), palm=(-1, -.2, 0), hand=(-.15, -1, .1)), curlL=1.05), 'prop': 'halberd', 'yaw': -12},
 'jisai': {**MAN, 'age': .35, 'weight': -.75, 'muscle': -.3, 'tattoo': .6, 'dirt': .55, 'skin': '#96623f', 'hair': 'wild', 'beard': 2.2, 'dress': 'rag', 'cloth': '#6a5a42', 'pose': dict(armL=dict(to=(.24, -.30, .30), pole=(1, .5, -.2), palm=(0, 0, -1), hand=(.1, -1, -.3)), armR=dict(to=(-.24, -.30, .30), pole=(-1, .5, -.2), palm=(0, 0, -1), hand=(-.1, -1, -.3)), legL=((.85, -1, .02), (-1, -.12, -.10), (-.75, -.6, -.1)), legR=((-.85, -1, .02), (1, -.32, -.10), (.75, -.7, -.1)), rot={'spine03': (6, 0, 0), 'head': (-4, 0, 6)}, curl=.35), 'yaw': 16},
 'kneel': {**MAN, 'age': .2, 'hair': 'top', 'dress': 'kneel', 'pose': dict(root=(62, 0, 0), armL=dict(to=(.16, -.95, .30), pole=(1, .8, 0), palm=(0, 0, -1), hand=(-.1, -1, -.1)), armR=dict(to=(-.16, -.95, .30), pole=(-1, .8, 0), palm=(0, 0, -1), hand=(.1, -1, -.1)), legL=((.14, -.42, -1), (.02, 1, -.02), (0, .9, -.5)), legR=((-.14, -.42, -1), (-.02, 1, -.02), (0, .9, -.5)), rot={'neck01': (-18, 0, 0), 'head': (-22, 0, 0)}, curl=.05), 'yaw': 60},
 'diver': {**MAN, 'muscle': .55, 'wet': 1, 'dress': None, 'below': .98, 'pose': P(dict(to=(.44, -.12, 1.86), pole=(1, .2, -.5), palm=(-1, -.3, 0)), dict(to=(-.34, -.30, 1.16), pole=(-1, .5, -.5), palm=(0, 0, 1), hand=(-.2, -.9, .3)), curl=.95, curlR=.35), 'prop': 'catch', 'yaw': 16},
 'queen': {**WOM, 'age': .30, 'skin': '#d2a582', 'face': F3, 'hair': 'queen', 'dress': 'queen', 'cloth': '#8f2a24', 'collar': '#e8dfca', 'lip': (.80, .20, .18), 'pose': dict(armL=dict(to=(.07, -.31, .47), pole=(1, .5, -.4), palm=(-1, 0, .3), hand=(-.4, -.8, .1)), armR=dict(to=(-.07, -.31, .47), pole=(-1, .5, -.4), palm=(1, 0, .3), hand=(.4, -.8, .1)), legL=((.55, -1, .02), (-.9, .2, -.05), (-.7, .6, -.1)), legR=((-.55, -1, .02), (.9, .1, -.05), (.7, .6, -.1)), rot={'clavicle.L': (0, 6, 0), 'clavicle.R': (0, -6, 0)}, curl=.45), 'prop': 'mirror', 'yaw': 0},
}

# ---------- 戦いの構え。隊長は右向き、賊は左向き ----------
LEG = {'stand': (((.14, -.42, -1), (.02, .16, -1), (.12, -1, -.35)), ((-.14, .28, -1), (-.02, .34, -1), (-.22, -1, -.35))),
       'w1': (((.06, -.62, -1), (.02, -.05, -1), (.05, -1, -.10)), ((-.06, .42, -1), (0, .85, -1), (-.05, -.8, -.8))),
       'w2': (((.06, .10, -1), (.02, .75, -1), (.05, -.9, -.5)), ((-.06, -.05, -1), (0, .06, -1), (-.05, -1, -.35))),
       'lunge': (((.10, -.95, -1), (.02, .10, -1), (.06, -1, -.35)), ((-.14, .62, -1), (-.02, .80, -1), (-.15, -1, -.50))),
       'low': (((.16, -.70, -1), (.02, .42, -1), (.12, -1, -.35)), ((-.16, .30, -1), (-.02, .75, -1), (-.2, -1, -.45)))}
def FI(leg, L, R, lean=6, **k): return dict(armL=L, armR=R, legL=LEG[leg][0], legR=LEG[leg][1], rot={'spine03': (lean, 0, 0), 'spine02': (lean * .6, 0, 0), 'neck01': (-lean * .8, 0, 0), 'head': (-2, 0, 0), **k.pop('rot', {})}, curl=1.05, **k)
SH = lambda y=-.36, z=1.12, x=.10: dict(to=(x, y, z), pole=(1, .3, -.8), palm=(-1, .2, 0), hand=(-.3, -1, 0))
SP = lambda y=-.10, z=1.02: dict(to=(-.22, y, z), pole=(-.7, 1, .1), palm=(1, 0, -.2), hand=(0, -1, 0))
SW = lambda x, y, z: dict(to=(x, y, z), pole=(-1, .4, -.3), palm=(1, .2, 0), hand=(0, -1, .1))
HERO = dict(MAN, tattoo=0, skin='#b3805a', muscle=.5, beard=.9, face=F2, dress='armor', cloth='#73282a', hair='hat', prop='lance', yaw=62)
FOE = dict(MAN, muscle=.55, skin='#8f5b38', tattoo=1, beard=None, band=2, mask='#2a2723', dress='tunic', cloth='#5c4a34', sash=0, prop='sword', yaw=-60)
C.update({
 'p_idle': dict(HERO, pose=FI('stand', SH(), SP())), 'p_w1': dict(HERO, pose=FI('w1', SH(), SP(-.06))), 'p_w2': dict(HERO, pose=FI('w2', SH(), SP(-.12))),
 'p_hit': dict(HERO, pose=FI('lunge', SH(-.24, 1.14, .24), SP(-.62, 1.24), 14)), 'p_def': dict(HERO, pose=FI('low', SH(-.36, 1.24, .02), SP(.02, 1.00), 12)),
 'p_hurt': dict(HERO, pose=FI('stand', SH(-.22, .96, .30), SP(.10, .92), -14, rot={'head': (16, 0, 10)})),
 'b_w1': dict(FOE, pose=FI('w1', HANG(1, .10), SW(-.26, -.26, 1.12), 10)), 'b_w2': dict(FOE, pose=FI('w2', HANG(1, -.12), SW(-.26, -.24, 1.12), 10)),
 'b_up': dict(FOE, pose=FI('stand', dict(to=(.26, -.34, 1.18), pole=(1, .4, -.6), palm=(-1, 0, 0)), SW(-.22, .04, 1.86), -4), sw=(0, .55, 1)),
 'b_hit': dict(FOE, pose=FI('lunge', HANG(1, .22), SW(-.16, -.58, 1.02), 18), sw=(0, -1, -.30)),
 'b_hurt': dict(FOE, pose=FI('stand', HANG(1, -.2), SW(-.42, .10, 1.16), -18, rot={'head': (20, 0, -12)}), sw=(-.3, .2, 1)),
})

def dress(B):
    c = B.c; d = c['dress']; bvs = [B.bvh]
    if not d: return bvs
    g = B.xf; J = lambda b, r=False: B.xf(b, B.h[b]); nk = J('neck01'); trunk = B.part('spine', 'pelvis', 'root', 'upperleg01', 'breast', 'clavicle'); m = cloth_mat(c['cloth'], d in ('robe', 'queen', 'coat')); hemp = cloth_mat('#d8caa4'); hip = J('upperleg01.L')[2]; sh = J('upperarm01.L')[2]; torso = B.part('spine', 'pelvis', 'root', 'breast', 'clavicle', 'shoulder')
    def arms(r0, r1, upto=1., end=None, drop=0.):
        o = []
        for s, sg in (('.L', 1), ('.R', -1)):
            S, E, W = J('upperarm01' + s), J('lowerarm01' + s), J('wrist' + s); p = [S + V3(-sg * .07, 0, -.01), S * .5 + E * .5, E, E * .5 + W * .5, W + norm(W - E) * ((.03 if c.get('prop') else .15) if d == 'robe' else .02)]; k = max(2, int(round(upto * 4)) + 1); p = spline(p[:k], 14); t = np.linspace(0, upto, 14); r = r0 + (r1 - r0) * t; p2 = p.copy(); p2[:, 2] -= drop * t ** 1.4 * .55
            o.append((tube(p2, [(a, a + drop * b ** 1.4 * .5) for a, b in zip(r, t)], 20, flat=(0, 0, 1)), s, p[-1], norm(p[-1] - p[-2]), r[-1] + drop * .6))
        return o
    def collar_up(q, e=0.):                                                  # 胴の筒を、肩の傾きに沿って首まで延ばす
        q = [x for x in q if x[2] < sh - .015]; m_ = q[-1]
        return np.array(q + [[(m_[0] + nk[0]) / 2, (m_[1] + nk[1]) / 2, sh + .022, .150 + e, .098 + e], [nk[0], nk[1] + .006, nk[2] + .000, .098 + e, .086 + e], [nk[0], nk[1] - .002, nk[2] + .030, .070 + e, .070 + e], [nk[0], nk[1] - .008, nk[2] + .065, .064 + e, .066 + e]])
    def sleeves(A, up=.10):
        for a in A:
            c0 = J('upperarm01' + a[1]); sg = 1 if a[1] == '.L' else -1; o_, b_ = cloth(B, [a[0]], lambda V, a=a, c0=c0, sg=sg: ((np.linalg.norm(V - a[2], axis=1) < a[4] + .06) & ((V - a[2]) @ a[3] > -.02)) | ((V[:, 0] - c0[0]) * sg < -.035), m, frames=40, stiff=1.2, pin=lambda V, c0=c0, sg=sg: ((V[:, 0] - c0[0]) * sg < .012) * 1., name='sleeve'); bvs.append(b_)
    TS = slices(B, .1, sh + .10, 40, .085, torso)
    def intorso(V): q = [np.interp(V[:, 2], TS[:, 2], TS[:, k]) for k in range(5)]; return np.hypot((V[:, 0] - q[0]) / q[3], (V[:, 1] - q[1]) / q[4]) < 1
    def cuffs(A):                                                            # 袖口だけを切る。胴には触れない
        def f(V):
            k = np.zeros(len(V), bool)
            for a, sg in zip(A, (1, -1)): h = (V - a[2]) @ a[3]; k |= (np.linalg.norm(V - a[2], axis=1) < a[4] + .05) & (h > -.022) & (h < .10) & ((V[:, 0] - (0 if abs(a[2][0]) < .15 else a[2][0] * .3)) * sg > -.012)
            return k & ~(intorso(V) if d not in ('kneel',) else np.zeros(len(V), bool))
        return f
    def cutter(A, hem, neck, vneck=0):
        cf = cuffs(A)
        def f(V):
            k = V[:, 2] < hem + .014; h = V - nk; k |= h[:, 2] > neck
            if vneck: k |= (h[:, 1] < -.01) & (h[:, 2] > -vneck) & (np.abs(h[:, 0]) < .062 * (1 + np.minimum(h[:, 2], 0) / vneck))
            return k | cf(V)
        return f
    def collars(bv, nk, fy, wz):
        top = nk[2] + .045; cm = cloth_mat(c.get('collar', '#d9c591'), True); wd = .038 if d == 'coat' else .050
        zc = nk[2] - .17 if d != 'coat' else nk[2] - .13; im = cloth_mat('#efe8d8')
        for sg in (1, -1): drape(B, B.bvh, [(0, nk[1] + .070, top - .02), (sg * .050, nk[1] + .03, top - .02), (sg * .055, nk[1] - .03, nk[2] + .005), (sg * .022, fy, nk[2] - .055), (-sg * .02, fy, zc + .02)], .040, im, off=.007 if sg > 0 else .010, thick=.003)
        # 右衽: 向かって右から下りる衿が上に重なる
        drape(B, bv, [(0, nk[1] + .080, top - .012), (-.060, nk[1] + .04, top - .010), (-.070, nk[1] - .02, nk[2] + .010), (-.045, fy - .03, nk[2] - .07), (-.005, fy - .03, zc)], wd, cm, off=.005, thick=.004)
        drape(B, bv, [(0, nk[1] + .080, top - .012), (.060, nk[1] + .04, top - .010), (.070, nk[1] - .02, nk[2] + .010), (.045, fy - .03, nk[2] - .07), (-.005, fy - .03, zc), (-.055, fy - .02, (zc + wz) / 2 + .01), (-.085, fy - .02, wz + .02)], wd, cm, off=.011, thick=.004)
    if d == 'kneel':
        # 伏せた姿: 背に沿って布をかける
        a, b = J('spine05'), J('neck01'); ax = norm(b - a); s = [a - ax * .16 + V3(0, .06, -.05), a, a * .5 + b * .5, b - ax * .05, b - ax * .0]; A = arms(.085, .085, .28)
        k1 = [(tube(spline([J('upperleg01' + q) + V3(0, .09, .02), J('upperleg01' + q) * .4 + J('lowerleg01' + q) * .6], 8), .125, 20)) for q in ('.L', '.R')]
        o, bv = cloth(B, [tube(spline(s, 20), [(.17 + .015 * math.sin(i / 19 * 3), .155 - .03 * i / 19) for i in range(20)], 30, flat=(0, -.4, 1))] + k1 + [x[0] for x in A], lambda V: cuffs(A)(V) | (np.linalg.norm((V - b), axis=1) < .092) | ((V - b) @ ax > .0) | (V[:, 2] < J('lowerleg01.L')[2] * .5 + J('upperleg01.L')[2] * .30), m, frames=40); return bvs + [bv]
    if d == 'queen':
        A = arms(.085, .10, 1., drop=.16); s = slices(B, .16, sh + .015, 12, .045, torso); s = collar_up(s, .004); wq = J('spine04')[2] + .03; skirt = cloth_mat('#e9e1cd', True)
        k = [[0, -.10, z, a, b] for z, a, b in ((.0, .50, .42), (.07, .47, .40), (.15, .36, .32), (wq - .06, .22, .19), (wq + .04, .165, .135))]
        B.sobj.modifiers.new('c', 'COLLISION') if False else None
        o1, b1 = cloth(B, [loft(np.array(k), 48)], lambda V: (V[:, 2] < .012) | (V[:, 2] > wq + .025), skirt, frames=40, name='skirt', pin=lambda V: (V[:, 2] > wq + .003) * 1.)
        ground()
        s = np.array([q for q in s if q[2] > wq - .10]); s = np.vstack([[s[0][0], s[0][1], wq - .15, .25, .20], s]); A0 = arms(.085, .09, .25); o, bv = cloth(B, [loft(s)] + [a[0] for a in A0], cutter(A0, wq - .15, .030, .15), m, belt=(wq, .02), frames=44, neck=(nk, .2)); bvs += [b1, bv]; sleeves(A); collars(bv, nk, B.belt[1] - B.belt[4], wq); ring(B, wq, cloth_mat('#c69a45', True), h=.026, off=.014)
    else:
        long = d in ('long', 'coat', 'robe'); hem = {'tunic': .50, 'long': .27, 'coat': .30, 'robe': .055, 'armor': .55, 'rag': .02}[d]; wz = J('spine04')[2] + (.02 if d != 'rag' else .0); ez = {'robe': .055, 'coat': .050, 'long': .040}.get(d, .035)
        lg = np.maximum(trunk, B.part('upperleg', 'lowerleg')) if d != 'rag' else torso
        s = slices(B, max(hem, .30 if not d == 'rag' else hem), sh + .012, 18, ez, np.maximum(torso, B.part('upperleg')) if d != 'rag' else torso)
        if d == 'robe': s = np.vstack([[s[0][0], s[0][1] - .005, hem - .002, .30, .245], [s[0][0], s[0][1], .20, .27, .215], s[1:]])
        elif d in ('long', 'coat'): s = np.vstack([[s[0][0], s[0][1], hem - .002, .245, .20], s[2:]])
        elif d == 'tunic': s = np.vstack([[s[0][0], s[0][1], hem - .002, .225, .19], s[np.array([q[2] > hem + .08 for q in s])]])
        for q in s:                                                          # 腰から下はすとんと落とす
            if q[2] < hip and d != 'rag': q[3] = max(q[3], .205); q[4] = max(q[4], .160)
        s = collar_up(s, .006 if d in ('robe', 'armor') else 0.)
        spec = {'tunic': (.082, .092, .20), 'rag': (.085, .10, .20), 'long': (.080, .090, .24), 'coat': (.085, .085, 1.), 'robe': (.085, .13, 1.), 'armor': (.075, .060, 1.)}[d]
        A = arms(spec[0], spec[1], spec[2], drop=.24 if d == 'robe' else 0.)
        nkh = {'robe': .032, 'coat': .030, 'armor': .034}.get(d, .012); A1 = A if spec[2] < 1 else arms(spec[0], spec[0] + .01, .25); parts = [loft(s)] + [a[0] for a in A1]
        if d == 'rag': parts += [tube(spline([J('upperleg01' + q), J('lowerleg01' + q) + V3(0, 0, .02)], 8), .115, 20) for q in ('.L', '.R')]
        o, bv = cloth(B, parts, cutter(A1, hem if d != 'rag' else -.1, nkh, {'robe': .15, 'coat': .12, 'long': .07, 'tunic': .06, 'rag': .12}.get(d, 0)), m, belt=(wz, .013), stiff=1.3 if d == 'robe' else 1., vox=.0125 if d == 'robe' else .0115, neck=(nk, .2)); bvs.append(bv)
        if A1 is not A: sleeves(A)
        if d in ('tunic', 'rag'): ring(B, wz, mat('rope', hx('#a68a55'), .9, [(300, .001, (1, 1, .2))], var=.4, scale=60), .010)
        elif d == 'long': ring(B, wz, cloth_mat(c.get('belt', '#a23a28')), h=.021)
        elif d == 'coat': ring(B, wz, cloth_mat('#b98d3c', True), h=.026)
        elif d == 'robe': ring(B, wz, mat('leather', (.018, .013, .011), .45, var=.2), h=.024)
        fr = B.belt; fy = fr[1] - fr[4]
        if d in ('long', 'coat', 'tunic'):                                  # 結び余り
            km = {'long': cloth_mat(c.get('belt', '#a23a28')), 'coat': cloth_mat('#b98d3c', True), 'tunic': mat('rope', hx('#a68a55'), .9, var=.4, scale=60)}[d]; kx = -.03; kw = .030 if d != 'tunic' else .012
            mesh('knot', *ball((kx, fy - .022, wz), (.020, .015, .018), 10), km)
            for a, l in ((-.028, .27), (.022, .22)): drape(B, bv, [(kx, fy - .03, wz), (kx + a, fy - .04, wz - l * .4), (kx + a * 1.7, fy - .05, wz - l)], [kw * .6, kw, kw], km, off=.008)
        if d in ('robe', 'coat'):
            collars(bv, nk, fy, wz)
        if d == 'robe':                                                      # 佩玉と履
            shoes(B, mat('shoe', (.020, .017, .018), .7, var=.2), mat('sole', (.55, .50, .42), .8))
            jd = mat('jade', (.18, .34, .20), .18, sss=.3, var=.3, scale=30, spec=.6); x = -.085; y0 = fy - .012; pp = [push(bv, V3(x, y0 - .02, z), .010) for z in np.linspace(wz - .01, wz - .33, 14)]; mesh('cord', *tube(pp, .0028, 6), cloth_mat('#7a2a20', True)); v, f = [], []; q = pp[8]
            tor = [(.021 + .008 * math.cos(t), .004 * math.sin(t)) for t in np.linspace(0, 2 * np.pi, 11)]; v, f = lathe(tor, 32); mesh('disc', v[:, [0, 2, 1]] * V3(1, -1, 1) + q + V3(0, -.006, 0), f, jd); mesh('jb', *join([ball(pp[4] + V3(0, -.004, 0), (.007, .006, .011)), ball(pp[11], (.006, .006, .014))]), jd)
        if c.get('sash') not in (0, None) or d == 'tunic' and c.get('sash', 1):  # 肩からの横幅
            sm_ = cloth_mat(c['sash'], True) if isinstance(c.get('sash'), str) else cloth_mat(c['cloth'], var=.35); y = nk[1]
            drape(B, bv, [(-.155, fy + .02, wz + .015), (-.07, fy - .05, (wz + sh) / 2), (.055, fy - .03, sh - .07), (.115, y - .02, sh + .04), (.10, y + .09, sh - .02), (.0, y + .13, (wz + sh) / 2 + .02), (-.12, y + .10, wz + .02)], .085 if d == 'tunic' else .070, sm_, off=.007, thick=.004, wav=.004, n=90)
        if d == 'long' or d == 'coat': 
            e = beads(B, bv, nk[2] - .015, 1.0 if d == 'long' else 1.5, mat('jade', (.10, .30, .20), .20, sss=.25, var=.35, scale=60, spec=.6), r=.0068 if d == 'long' else .0082)
            t = np.linspace(0, 1, 14); mg = spline([(0, 0, 0), (.012, -.002, -.008), (.013, -.002, -.024), (-.001, 0, -.034)], 14); mesh('magatama', *tube(mg * 1.15 + e + V3(-.004, -.008, -.004), .010 * (1 - .72 * t) + .001, 14), mat('mj', (.07, .28, .16), .16, sss=.25, spec=.6))
        if d == 'armor': armor(B, bv, wz, hem)
    return bvs
def armor(B, bv, wz, hem):
    iron = mat('iron', (.115, .110, .105), .46, [(180, .0006, (1, 1, 1))], metal=.75, var=.5, scale=25); lace = cloth_mat('#8c2f22'); J = lambda b: B.xf(b, B.h[b]); nk, sh = J('neck01'), J('upperarm01.L')[2]
    s = slices(B, wz - .20, sh - .03, 26, .040, B.part('spine', 'pelvis', 'root', 'breast', 'upperleg01')); pv, lv = [], []
    s[:, 3] = np.convolve(np.pad(s[:, 3], 2, 'edge'), np.ones(5) / 5, 'valid') + .010; s[:, 4] = np.convolve(np.pad(s[:, 4], 2, 'edge'), np.ones(5) / 5, 'valid') + .012
    def plate(o, x, y, n, w, h):
        g = [(a * w / 2, b * h / 2 * (1 if b < 0 or abs(a) < .9 else .8), .003 * (1 - a * a) + .002) for b in (-1, -.3, .4, 1) for a in (-1, -.5, 0, .5, 1)]; v = np.array([o + x * p[0] + y * p[1] + n * p[2] for p in g] + [o + x * p[0] + y * p[1] + n * (p[2] - .0025) for p in g]); f = [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(3) for j in range(4)]; e = [0, 1, 2, 3, 4, 9, 14, 19, 18, 17, 16, 15, 10, 5]; f += [(e[i], e[i - 1], e[i - 1] + 20, e[i] + 20) for i in range(14)]; return v, f
    rows = 11; ph, wd = .045, .030
    for r in range(rows):
        z = wz - .19 + r * (sh - .055 - wz + .19) / (rows - 1); q = [np.interp(z, s[:, 2], s[:, k]) for k in range(5)]; per = 2 * np.pi * math.sqrt((q[3] ** 2 + q[4] ** 2) / 2); n = int(per / wd); fl = .012 * max(0, (wz - z) / .19)
        for i in range(n):
            a = 2 * np.pi * (i + .5 * (r % 2)) / n; ca, sa = math.cos(a), math.sin(a); p = V3(q[0] + (q[3] + fl) * abs(ca) ** .83 * np.sign(ca), q[1] + (q[4] + fl) * abs(sa) ** .83 * np.sign(sa), z)
            if z > sh - .13 and abs(ca) > .88: continue
            nn = norm(V3(ca / q[3], sa / q[4], 0)); x = norm(np.cross(V3(0, 0, 1), nn)); y = norm(V3(0, 0, 1) + nn * -.10); pv.append(plate(p + nn * (.003 + .0012 * (i % 2)), x, y, nn, wd * 1.10, ph * 1.18)); lv.append(box(p + nn * .0075 + y * .013, (.0013, .0013, .006)))
    for sg, sd in ((1, '.L'), (-1, '.R')):                                   # 肩よろい
        S, E = J('upperarm01' + sd), J('lowerarm01' + sd); u = norm(E - S)
        for r in range(5):
            C = S + u * (.012 + r * .036); rr = .082 + .004 * r
            for i in range(9): a = (i - 4 + .5 * (r % 2)) * .33; n0 = norm(V3(sg, 0, .35) - u * (V3(sg, 0, .35) @ u)); b0 = np.cross(u, n0); nn = n0 * math.cos(a) + b0 * math.sin(a); x = norm(np.cross(-u, nn)); pv.append(plate(C + nn * rr, x, -u, nn, .033, .048)); lv.append(box(C + nn * (rr + .006), (.0013, .0013, .005)))
    mesh('plates', *join(pv), iron, smooth=False); mesh('lace', *join(lv), lace); ring(B, wz, mat('leather', (.018, .013, .011), .45), h=.018, off=.058); m = lace
    for sg in (1, -1): mesh('strap', *tube(spline([(sg * .095, nk[1] - .125, sh - .07), (sg * .10, nk[1] - .06, sh + .050), (sg * .10, nk[1] + .05, sh + .066), (sg * .095, nk[1] + .13, sh - .05)], 20), [(.022, .006)] * 20, 10), mat('leather', (.03, .018, .012), .5))
    # 袴と靴
    pant = cloth_mat('#4a3a2c'); boot = mat('boot', (.022, .017, .014), .5, var=.3, scale=14)
    for sd in ('.L', '.R'):
        H, K, A, T = J('upperleg01' + sd), J('lowerleg01' + sd), J('foot' + sd), B.xf('foot' + sd, B.t['foot' + sd]); p = spline([H + V3(0, 0, .02), H * .5 + K * .5, K, K * .6 + A * .4], 24); r = [(.105 - .012 * t + .004 * math.sin(t * 40) + (.012 if t > .85 else 0)) for t in np.linspace(0, 1, 24)]; mesh('pant', *tube(p, r, 28), pant); q = spline([K * .62 + A * .38, K * .3 + A * .7, A + V3(0, .005, .0)], 16); mesh('shaft', *tube(q, np.linspace(.067, .055, 16) + .002 * np.sin(np.linspace(0, 18, 16)), 24), boot)
        pass
    shoes(B, boot)
def shoes(B, m, sole=None):
    J = lambda b: B.xf(b, B.h[b])
    for sd in ('.L', '.R'):
        A, T = J('foot' + sd), B.xf('foot' + sd, B.t['foot' + sd]); dv = norm((T - A) * V3(1, 1, 0)); g = V3(A[0], A[1], max(0, A[2] - .085)); L = np.linspace(-.075, .215, 22); u = np.linspace(0, 1, 22); wd = np.interp(u, [0, .06, .2, .5, .75, .92, 1], [.012, .034, .043, .046, .052, .040, .010]); ht = np.interp(u, [0, .06, .25, .45, .7, .92, 1], [.030, .046, .052, .044, .034, .026, .012]); up = np.interp(u, [0, .85, 1], [0, 0, .016])
        mesh('shoe', *tube([g + dv * l + V3(0, 0, h + q) for l, h, q in zip(L, ht, up)], list(zip(wd, ht)), 24, flat=(0, 0, 1)), m)
        if sole: mesh('sole', *tube([g + dv * l + V3(0, 0, .009 + q) for l, q in zip(L, up)], [(a + .004, .009) for a in wd], 24, flat=(0, 0, 1)), sole)
def head_wear(B):
    c = B.c; E = B.E; hy = E[1] + .072; hd = lambda v: HR(B, v); z0 = E[2] + .052
    def band(m, h, z, wid=1., tilt=.16, th=.004, ends=True):
        v, f = [], []; n = 72
        for i in range(n):
            a = 2 * np.pi * i / n; o = V3(0, hy, z); dr = V3(math.sin(a), -math.cos(a), 0); r = B.bvh_r.ray_cast(Vector(o + dr * .3 + V3(0, 0, tilt * dr[1] * .09)), Vector(-dr), .3); p = np.array(r[0]) if r[0] is not None else o + dr * .09
            for u, e in ((-1, 0), (-1, 1), (-.3, 1.5 + .3 * math.sin(i)), (.4, 1.4 + .3 * math.sin(i * 1.7)), (1, 1), (1, 0)): v.append(p + dr * (.0085 + th * e) + V3(0, 0, u * h / 2 * (1 + .08 * math.sin(i * .7))))
        f = [(i * 6 + j, ((i + 1) % n) * 6 + j, ((i + 1) % n) * 6 + (j + 1) % 6, i * 6 + (j + 1) % 6) for i in range(n) for j in range(6)]; o = mesh('hb', hd(np.array(v)), f, m); x = o.modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 1
        if ends:
            K = np.array(v).reshape(n, 6, 3)[int(n * .36)][2]; mesh('hk', *(lambda q: (hd(q[0]), q[1]))(ball(K, (.011, .009, .012), 9)), m)
            for a in (-.012, .016): mesh('he', *(lambda q: (hd(q[0]), q[1]))(tube(spline([K, K + V3(a, .012, -.03), K + V3(a * 1.6, .010, -.085)], 12), [(.0085, .002)] * 12, 8, flat=(0, 1, 0))), m)
    B.bvh_r = BVHTree.FromPolygons([tuple(p) for p in B.R], B.F)
    if c.get('band') and c['dress'] not in ('armor', 'rag'): band(cloth_mat('#eee8da' if c['band'] == 1 else '#a83524'), .030 if c['band'] == 1 else .022, z0)
    if c['dress'] == 'robe':                                                 # 進賢冠: 額の介幘と、前が高く後ろへ下る梁
        g = mat('gauze', (.014, .012, .012), .55, [(700, .0008, (1, 1, 1))], spec=.4, sheen=.2); band(g, .042, z0 + .004, th=.005, ends=False); T = B.top; v, f = lathe([(r * 1., z) for r, z in ((.088, z0 + .015), (.087, z0 + .035), (.080, T - .020), (.062, T + .006), (.030, T + .016), (.001, T + .017))], 48, 1.14); mesh('cap', hd(v * V3(1, 1, 1) + V3(0, hy + .008, 0)), f, g)
        pr = [(-.070, T - .012), (-.066, T + .066), (-.050, T + .072), (.062, T + .016), (.074, T - .018)]; vv = [(sx * .046, hy + .012 + y, z) for sx in (-1, 1) for y, z in pr]; n = len(pr); ff = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]; o = mesh('crown', hd(np.array(vv)), ff, g, smooth=False); x = o.modifiers.new('b', 'BEVEL'); x.width = .006; x.segments = 3
        for sx in (-.024, 0, .024): mesh('rib', *(lambda q: (hd(q[0]), q[1]))(tube(spline([(sx, hy + .012 + y, z + .002) for y, z in pr], 24), .0028, 8)), mat('rib', (.05, .035, .02), .4))
        mesh('pin', *(lambda q: (hd(q[0]), q[1]))(tube([(-.092, hy + .03, T + .020), (0, hy + .03, T + .020), (.092, hy + .03, T + .020)], .0036, 10)), mat('bone', (.55, .45, .30), .35))
        for sx in (1, -1): mesh('str', *(lambda q: (hd(q[0]), q[1]))(tube(spline([(sx * .083, hy + .0, z0), (sx * .080, hy - .002, E[2] - .03), (sx * .062, hy - .02, E[2] - .085), (0, hy - .058, E[2] - .128)], 24), .0020, 6)), g)
    if c['dress'] == 'armor':
        iron = mat('iron', (.13, .125, .12), .40, [(180, .0006, (1, 1, 1))], metal=.8, var=.45, scale=25); T = B.top; pr = [(.098, z0 - .006), (.0985, z0 + .012), (.093, z0 + .045), (.078, T - .004), (.052, T + .026), (.022, T + .043), (.012, T + .052), (.009, T + .075), (.001, T + .078)]; v, f = lathe(pr, 64, 1.13); r = 1 + .010 * np.abs(np.cos(np.arctan2(v[:, 1], v[:, 0]) * 6)) ** 8; mesh('helm', hd(v * np.stack([r, r, r * 0 + 1], 1) + V3(0, hy + .005, 0)), f, iron)
        lv = [];
        for k in range(4):
            for i in range(19): a = math.radians(-20 + i * 220 / 18); dr = V3(math.cos(a), math.sin(a) * 1.10, 0); lv.append((lambda b: (hd(b[0] @ rot((0, 0, 1), -math.degrees(math.atan2(dr[1], dr[0])) + 90).T * 1 if False else (b[0] - 0) @ np.array(Matrix.Rotation(math.atan2(dr[1], dr[0]) + math.pi / 2, 3, 'Z')).T + V3(0, hy + .005, z0 - .012 - k * .028) + dr * (.094 + .005 * k)), b[1]))(box((0, 0, 0), (.0155, .0016, .018))))
        mesh('neckg', *join(lv), iron, smooth=False); S = []
        for i in range(700): a = rng.uniform(0, 6.28); l = rng.uniform(.10, .15); d = V3(math.cos(a) * .35, math.sin(a) * .35 + .25, 1); p = V3(0, hy + .005, T + .070); q = []; [q.append(p + d * l * t + V3(math.cos(a) * .05, .05 + math.sin(a) * .05, -.085) * t ** 2.4) for t in np.linspace(0, 1, 9)]; S.append(q)
        S = np.array(S); strands(HR(B, S.reshape(-1, 3)).reshape(S.shape), .0009, hair_mat((.42, .035, .02), .4))
    if c['dress'] == 'queen':
        g = mat('gold', (.78, .47, .14), .24, [(120, .0006, (1, 1, 1))], metal=1); band(g, .026, z0 + .008, th=.002, ends=False); q = []
        for i in range(-3, 4): a = i * .36; r = B.bvh_r.ray_cast(Vector((math.sin(a) * .3, hy - math.cos(a) * .3, z0 + .01)), Vector((-math.sin(a), math.cos(a), 0)), .4); p = np.array(r[0]) + V3(math.sin(a), -math.cos(a), 0) * .013; h = .070 - .010 * abs(i); q.append(tube([p, p + V3(0, 0, h * .5), p + V3(0, 0, h)], [(.0075, .002), (.0045, .002), (.0016, .0016)], 10)); q.append(ball(p + V3(0, 0, h + .004), .0058, 8))
        v, f = join(q); mesh('crown', hd(v), f, g); mesh('gem', hd(ball((0, 0, 0), (.008, .005, .009))[0] + V3(0, E[1] - .040, z0 + .010)), ball((0, 0, 0), 1)[1], mat('jade', (.05, .30, .16), .15, spec=.6))
def props(B, bvs):
    k = B.c.get('prop'); J = lambda b: B.xf(b, B.h[b]); w = wood_mat(); steel = mat('steel', (.42, .42, .40), .30, metal=1, var=.3, scale=30); palm = lambda s: (J('finger3-1' + s) * .55 + J('wrist' + s) * .15 + J('finger3-3' + s) * .30)
    blade = lambda c, h, wd, th, m, tail=0: mesh('blade', np.array([c + V3(x, y, z) for x, y, z in ((0, 0, h), (-wd, 0, h * .35), (-wd * .8, 0, -h * .5), (0, 0, -h * .62), (wd * .8, 0, -h * .5), (wd, 0, h * .35), (0, -th, h * .2), (0, th, h * .2))]), [(i, (i + 1) % 6, 6) for i in range(6)] + [((i + 1) % 6, i, 7) for i in range(6)], m, smooth=False)
    if k in ('spear', 'halberd'):
        g = palm('.L'); rod((g[0], g[1], .0), (g[0] + .01, g[1], 2.05 if k == 'spear' else 2.12), .0125, w); blade(V3(g[0] + .01, g[1], 2.13 if k == 'spear' else 2.20), .15, .024, .008, steel); mesh('bind', *tube([(g[0] + .01, g[1], z) for z in np.linspace(1.98, 2.07, 20)], .015 + .0015 * np.sin(np.arange(20) * 2.2), 12), cloth_mat('#7a2a20' if k == 'halberd' else '#b7a57a'))
        if k == 'halberd':
            S = [[V3(g[0] + .01, g[1], 2.03) + V3(math.cos(a) * r * t ** .6, math.sin(a) * r * t ** .6, -.13 * t) for t in np.linspace(0, 1, 8)] for a, r in zip(rng.uniform(0, 6.28, 500), rng.uniform(.01, .035, 500))]; strands(S, .0009, hair_mat((.42, .035, .02), .4)); mesh('ge', np.array([V3(g[0] + .01, g[1], 2.09) + V3(*q) for q in ((0, -.004, .016), (.05, -.003, .020), (.17, 0, -.012), (.05, -.003, -.010), (0, -.004, -.016), (0, .004, .016), (.05, .003, .020), (.05, .003, -.010), (0, .004, -.016))]), [(0, 4, 3, 1), (1, 3, 2), (5, 6, 7, 8), (6, 2, 7), (0, 1, 6, 5), (1, 2, 6), (4, 8, 7, 3), (3, 7, 2)], steel, smooth=False)
        else:                                                                # 木の盾
            c = palm('.R') + V3(-.02, -.045, -.05); n = 9; v, f = [], []; ps = [box((c[0] + (i - 1) * .098, c[1] + .010 * abs(i - 1), c[2]), (.0485, .009, .37)) for i in range(3)]; lac = mat('lac', hx('#7e2a1c'), .5, [(40, .0012, (1, 1, .08))], var=.4, scale=22, stretch=(1, 1, .12)); o = mesh('shield', *join(ps), lac, smooth=False); x = o.modifiers.new('b', 'BEVEL'); x.width = .004; blk = mat('ink', (.02, .016, .014), .6); wh = mat('chalk', (.62, .56, .44), .8, var=.3, scale=40); y = c[1] - .0115
            zz = [[(c[0] + (-.13 if i % 2 else .13), y + (.010), c[2] + zc + (i - 4) * .034) for i in range(9)] for zc in (.18, -.18)]
            for z in zz: mesh('zig', *tube(np.array(z), [(.0085, .0030)] * 9, 8, flat=(0, 1, 0)), wh)
            mesh('rim', *join([box((c[0], y + .006, c[2] + s * .355), (.147, .008, .009)) for s in (1, -1)] + [box((c[0], y + .004, c[2]), (.147, .008, .012))]), blk)
    if k == 'lance':                                                         # 右手の矛と左手の楯
        g = palm('.R'); d = norm(V3(.03, -1, B.c.get('tilt', .06))); rod(g - d * .85, g + d * 1.05, .0125, w); q = g + d * 1.05; M = rotb((0, 0, 1), d)
        v = np.array([(0, 0, .17), (-.026, 0, .05), (-.021, 0, -.05), (0, 0, -.07), (.021, 0, -.05), (.026, 0, .05), (0, -.009, .03), (0, .009, .03)]) @ rot((0, 0, 1), 90).T @ M.T + q; mesh('blade', v, [(i, (i + 1) % 6, 6) for i in range(6)] + [((i + 1) % 6, i, 7) for i in range(6)], steel, smooth=False); mesh('bind', *tube([q - d * t for t in np.linspace(.05, .14, 16)], .016, 12), cloth_mat('#7a2a20'))
        c = palm('.L') + V3(0, -.05, -.06); Q = rot((0, 0, 1), -40 if B.k != 'p_def' else -30); lac = mat('lac', hx('#7e2a1c'), .45, [(40, .0012, (1, 1, .08))], var=.4, scale=22, stretch=(1, 1, .12), coat=.2); T = lambda vf: (vf[0] @ Q.T + c, vf[1])
        o = mesh('shield', *T(join([box(((i - 1.5) * .105, .012 * (i - 1.5) ** 2, 0), (.053, .010, .44)) for i in range(4)])), lac, smooth=False); x = o.modifiers.new('b', 'BEVEL'); x.width = .004
        mesh('rim', *T(join([box((0, .004, s_ * h), (.214, .022, .013)) for s_ in (1, -1) for h in (.42, .15)])), mat('ink', (.02, .016, .014), .6), smooth=False); vb, fb = lathe([(.001, .05), (.03, .046), (.055, .030), (.07, .006), (.085, .004), (.088, 0)], 32); mesh('boss', *T((vb[:, [0, 2, 1]] * V3(1, -1, 1) + V3(0, -.008, 0), fb)), mat('bronze', (.52, .36, .16), .28, metal=1, var=.3))
    if k == 'sword':                                                         # 鉄の刀
        g = palm('.R'); d = norm(B.c.get('sw', (0, -.75, .66))); M = rotb((0, 0, 1), d) @ rot((0, 0, 1), 0); n = 14; zz = np.linspace(.07, .66, n); wd_ = np.r_[np.full(n - 2, .017), .014, .002]; v = []; f = []
        for z, a in zip(zz, wd_): v += [(0, -a, z), (.0032, .011, z), (-.0032, .011, z)]
        for i in range(n - 1):
            for j in range(3): f.append((i * 3 + j, i * 3 + (j + 1) % 3, i * 3 + 3 + (j + 1) % 3, i * 3 + 3 + j))
        mesh('sword', np.array(v) @ M.T + g, f, steel, smooth=False); rod(g - d * .11, g + d * .07, .013, wood_mat('#3a2616')); mesh('ring', *tube([g - d * .14 + M @ V3(0, math.cos(t) * .026, math.sin(t) * .026) for t in np.linspace(0, 6.28, 28)], .0045, 8), steel)
    if B.c.get('mask'):                                                      # 顔を隠す布
        E = B.E; R_ = B.R; vis = (R_[:, 2] < E[2] - .022) & (R_[:, 2] > E[2] - .150) & (R_[:, 1] < E[1] + .085) & (np.abs(R_[:, 0]) < .085); ix = {}; v = []; f = []
        for q in BG['body']:
            q = [a for a, _ in q]
            if all(vis[a] for a in q):
                for a in q:
                    if a not in ix: ix[a] = len(v); v.append(B.P[a])
                f.append(tuple(ix[a] for a in q))
        o = mesh('mask', np.array(v), f, cloth_mat(B.c['mask'])); m_ = o.modifiers.new('sm', 'SMOOTH'); m_.iterations = 14; m_.factor = .5; m_ = o.modifiers.new('s', 'SOLIDIFY'); m_.thickness = .010; m_.offset = 1
    if k == 'bow':                                                           # 下が短く上が長い弓
        g = palm('.R'); h = palm('.L'); p = spline([g + V3(.20, 0, .82), g + V3(.13, 0, .74), g + V3(.02, 0, .40), g, g + V3(.02, 0, -.18), g + V3(.11, 0, -.36), g + V3(.19, 0, -.42)], 60); t = np.linspace(-1, 1, 60); mesh('bow', *tube(p, .012 - .006 * np.abs(t) ** 2, 12), w); q = h + V3(-.02, -.01, .0); st = mat('str', (.6, .55, .42), .7)
        for e in (p[0], p[-1]): mesh('st', *tube([e, (e + q) / 2, q], .0015, 6), st)
        a = g + V3(-.10, -.012, .012); mesh('arrow', *tube(np.linspace(q, a, 8), .0036, 8), wood_mat('#a58a58')); d = norm(a - q); mesh('ah', *tube([a, a + d * .010, a + d * .042], [(.004, .003), (.011, .003), (.0008, .0008)], 8), mat('boneh', (.55, .48, .34), .5)); fm = mat('feather', (.10, .075, .05), .8, var=.5, scale=80)
        for s in (1, -1): mesh('fl', np.array([q + d * .03, q + d * .13, q + d * .125 + V3(0, 0, s * .018), q + d * .03 + V3(0, 0, s * .020)]), [(0, 1, 2, 3)], fm, smooth=False)
    if k == 'jar':
        c = (J('wrist.L') + J('wrist.R')) / 2 + V3(0, -.10, -.02); pr = [(.001, -.125), (.045, -.125), (.052, -.118), (.085, -.075), (.122, -.005), (.128, .035), (.112, .078), (.074, .108), (.064, .122), (.068, .142), (.090, .162), (.093, .164), (.086, .160), (.060, .138), (.055, .118)]; v, f = lathe(pr, 56); v *= (1 + .012 * np.sin(np.arctan2(v[:, 1], v[:, 0]) * 3 + v[:, 2] * 20))[:, None]; mesh('jar', v + c, f, mat('clay', hx('#a8653d'), .85, [(40, .0025, (1, 1, 1)), (120, .0012, (.2, .2, 1))], var=.45, scale=11))
    if k == 'box':
        c = (palm('.L') + palm('.R')) / 2 + V3(0, -.03, .03); lac = mat('lacq', (.10, .014, .010), .18, var=.3, scale=12, spec=.6, coat=.6); g = mat('gold', (.72, .44, .14), .3, metal=1)
        for q, h in ((V3(0, 0, .0), (.105, .070, .045)), (V3(0, 0, .058), (.110, .075, .016))): o = mesh('box', *box(c + q, h), lac, smooth=False); x = o.modifiers.new('b', 'BEVEL'); x.width = .006; x.segments = 3
        mesh('trim', *join([box(c + V3(0, 0, .040), (.107, .072, .002)), box(c + V3(0, -.076, .045), (.012, .002, .016))]), g, smooth=False); cd = cloth_mat('#c9a24a', True); mesh('cord', *tube(spline([c + V3(0, -.0765, -.05), c + V3(0, -.079, .055), c + V3(0, -.055, .076), c + V3(0, .06, .076)], 20), [(.008, .002)] * 20, 8, flat=(1, 0, 0)), cd)
    if k == 'scroll':
        a, b = palm('.L'), palm('.R'); c = (a + b) / 2 + V3(0, -.012, .055); n = 22; W = abs(a[0] - b[0]) + .02; bm = mat('bamboo', hx('#c9ab6c'), .55, [(60, .0008, (1, 1, .1))], var=.3, scale=30, stretch=(1, 1, .1)); sl = []; tx = []; T = rot((1, 0, 0), 22)
        for i in range(n):
            x = (i / (n - 1) - .5) * W; y = .010 * math.cos(x * 24); v, f = box((x, y, 0), (W / n * .46, .0022, .100)); sl.append((v @ T.T + c, f))
            for z in np.arange(-.082, .082, .0125):
                if rng.random() < .88: v, f = box((x + rng.normal(0, .0004), y - .0026, z), (W / n * .24, .0003, rng.uniform(.0028, .0046))); tx.append((v @ T.T + c, f))
        o = mesh('slips', *join(sl), bm, smooth=False); mesh('ink', *join(tx), mat('ink', (.02, .018, .016), .7), smooth=False); cm = cloth_mat('#7a2a20')
        for z in (.055, -.055): mesh('tie', *tube(np.array([(x, .010 * math.cos(x * 24) - .0035, z) for x in np.linspace(-W / 2, W / 2, 40)]) @ T.T + c, .0016, 6), cm)
        for sg in (1, -1): mesh('roll', *(lambda q: (q[0] @ T.T + c, q[1]))(join([box((sg * (W / 2 + .012) + .014 * math.cos(t), .004 + .014 * math.sin(t), 0), (.0042, .0030, .100)) for t in np.linspace(0, 6.28, 10)[:-1]])), bm, smooth=False)
    if k == 'mirror':                                                        # 銅鏡
        c = (palm('.L') + palm('.R')) / 2 + V3(0, -.055, .055); br = mat('bronze', (.52, .36, .16), .22, metal=1, var=.35, scale=30); pr = [(.001, .008), (.014, .008), (.016, .002), (.030, .002), (.032, .005), (.036, .002), (.052, .002), (.055, .005), (.060, .002), (.068, .003), (.071, .009), (.080, .010), (.082, .006), (.082, -.003), (.001, -.003)]; v, f = lathe(pr, 72); a = np.arctan2(v[:, 1], v[:, 0]); r = np.hypot(v[:, 0], v[:, 1]); v[:, 2] += .0022 * (np.sin(a * 8) > 0) * (r > .035) * (r < .053) + .0016 * (np.sin(a * 36) > 0) * (r > .059) * (r < .07); mesh('mirror', v[:, [0, 2, 1]] * V3(1, -1, 1) @ rot((1, 0, 0), -12).T + c, f, br)
    if k == 'catch':
        g = palm('.L'); d = norm(V3(.20, .06, 1)); rod(g - d * .62, g + d * .60, .0085, wood_mat('#80603a')); s2 = g + d * .60; mesh('tip', *tube([s2 - d * .03, s2 + d * .02, s2 + d * .13], [.008, .009, .0008], 10), steel); h = palm('.R') + V3(0, -.02, .035); sh_ = mat('abalone', (.16, .10, .075), .6, [(60, .004, (1, 1, 1))], var=.6, scale=30, coat=.4)
        for q, a in ((V3(0, 0, 0), 20), (V3(.05, -.02, .02), -35)): v, f = lathe([(.001, .024), (.020, .022), (.038, .013), (.048, .002), (.050, -.002), (.044, .000), (.001, .010)], 32); v = v * V3(1.25, .9, 1) * (1 + .03 * np.sin(np.arctan2(v[:, 1], v[:, 0]) * 9))[:, None]; mesh('ab', v @ rot((0, 0, 1), a).T @ rot((1, 0, 0), 35).T + h + q, f, sh_)
def ground(): pass

# ---------- 描画 ----------
def render(k):
    global rng; rng = np.random.default_rng(sum(map(ord, k))); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; c = C[k]; B = Body(c); B.k = k
    build_skin(B); fi = [tuple(i for i, _ in f) for f in BG['body']]; B.sobj = mesh('col', B.P[:13380], fi, rest=False); B.sobj.hide_render = True
    if c['dress'] in ('rag', 'queen', 'kneel'): g = mesh('gr', [(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], [(0, 1, 2, 3)], rest=False); g.hide_render = True; g.modifiers.new('c', 'COLLISION')
    bvs = dress(B); 
    if c['dress'] == 'armor': B.scalp = B.scalp * (B.R[:, 2] < B.E[2] + .05)
    hair(B, bvs); head_wear(B); props(B, bvs)
    if c['dress'] == 'queen':
        o = mesh('dais', *box((0, -.06, -.045), (.62, .50, .04)), mat('lac', (.10, .035, .018), .3, [(30, .001, (.1, 1, 1))], var=.4, scale=18, stretch=(.1, 1, 1), coat=.3), smooth=False); x = o.modifiers.new('b', 'BEVEL'); x.width = .008; mesh('mat', *box((0, -.06, .0), (.56, .45, .007)), mat('mat', hx('#b9a566'), .85, [(200, .002, (1, .05, 1))], var=.3, scale=60, stretch=(.05, 1, 1)), smooth=False)
    # カメラは正面固定、人を回す
    em = bpy.data.objects.new('turn', None); sc.collection.objects.link(em); em.rotation_euler = (0, 0, math.radians(c.get('yaw', 0)))
    for o in list(sc.collection.objects):
        if o is not em: o.parent = em
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; W0, W1, Z0, Z1 = (-1.0, 1.0, -.15, 2.5) if c['dress'] not in ('rag', 'queen') else (-.85, .85, -.15, 1.35)
    if k[1] == '_': W0, W1 = -1.7, 1.7
    cam.type = 'ORTHO'; PX = 340 if k[1] != '_' else 230; w, h = round((W1 - W0) * PX), round((Z1 - Z0) * PX); cam.ortho_scale = max(W1 - W0, Z1 - Z0); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); pt = math.radians(5); cz = (Z0 + Z1) / 2; co.location = (0, -8 * math.cos(pt), cz + 8 * math.sin(pt)); co.rotation_euler = (math.pi / 2 - pt, 0, 0); sc.camera = co
    def area(loc, size, e, col):
        l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = e; l.color = col; o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (Vector((0, 0, 1.)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.3; s.angle = .05; s.color = (1, .93, .82); so = bpy.data.objects.new('s', s); so.rotation_euler = (Vector((.62, .80, -.92))).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(so); area((3, 1.6, 2.4), 1.5, 55, (.85, .92, 1)); 
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.60, .72, .90, 1); bg.inputs[1].default_value = .62
    fl = mesh('floor', [(-4, -4, -.001), (4, -4, -.001), (4, 4, -.001), (-4, 4, -.001)], [(0, 1, 2, 3)], mat('fl', (.20, .17, .11), 1)); fl.visible_camera = False
    if c['dress'] == 'queen': fl.location.z = -.085
    if 'below' in c: fl.hide_render = True
    r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24 if QUICK else 110; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.cycles.use_adaptive_sampling = True; r.film_transparent = True; r.resolution_x, r.resolution_y = w, h; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .45; sc.cycles_curves.shape = 'RIBBONS'; r.use_persistent_data = False
    if os.environ.get('ZOOM'): r.use_border = r.use_crop_to_border = True; a = [float(x) for x in os.environ['ZOOM'].split(',')]; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = a[:4]; r.resolution_percentage = int(a[4] * 100)
    tmp = os.environ.get('OUT', '/tmp') + f'/{k}.png'; r.filepath = tmp; bpy.ops.render.render(write_still=True)
    if os.environ.get('ZOOM') or QUICK: return
    im = Image.open(tmp); ybase = Z1
    if 'below' in c: ybase = c['below']; im = im.crop((0, 0, w, round((Z1 - ybase) * PX)))
    x0, y0, x1, y1 = im.getchannel('A').point(lambda a: 255 * (a > 8)).getbbox(); im.crop((x0, y0, x1, y1)).save(f'{ROOT}/assets/scene/{k}.webp', quality=84, method=6)
    zb = c.get('below', 0); return [round(q * 62, 1) for q in (W0 + x0 / PX, -(Z1 - zb - y0 / PX), (x1 - x0) / PX, (y1 - y0) / PX)]
if __name__ == '__main__':
    import time, fcntl
    for k in [a for a in sys.argv[1:] if a[0] != '-'] or list(C):
        t = time.time(); b = render(k); print('DONE', k, b, round(time.time() - t), 's', flush=True)
        if b:
            p = f'{ROOT}/js/scenes.js'
            with open(p, 'r+') as f:                                         # 並べて実行しても索引が欠けないよう錠をかける
                fcntl.flock(f, fcntl.LOCK_EX); s = f.read(); i, j = s.index('{'), s.rindex('}') + 1; d = json.loads(s[i:j]); d[k] = b; f.seek(0); f.write(s[:i] + json.dumps(d, separators=(',', ':')) + s[j:]); f.truncate()

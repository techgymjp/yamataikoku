"""立体地図に置く木・里・田畑・一行・舟を Blender(Cycles) で斜め上から描き、assets/map/ に書き出す。
使い方: python tools/render_map.py [名前...]  そのあと --pack で一枚(assets/map-l.webp, map-s.webp)にまとめ、js/atlas.js を作る。"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_people import *
import render_people as RP
PITCH = 34; DEN = 1; TMP = os.environ.get('OUT', '/tmp') + '/map'; os.makedirs(TMP, exist_ok=True)
def scene(): 
    bpy.ops.wm.read_factory_settings(use_empty=True); return bpy.context.scene
def shoot(name, W0, W1, Z0, Z1, px, smp=48, shadow=True):
    """斜め上から写す。W は横、Z は画面の縦(地面の原点が 0)。単位 m"""
    sc = bpy.context.scene; cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; w, h = round((W1 - W0) * px), round((Z1 - Z0) * px); cam.ortho_scale = max(W1 - W0, Z1 - Z0); cam.clip_end = 2000; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); p = math.radians(PITCH); f = V3(0, math.cos(p), -math.sin(p)); u = V3(0, math.sin(p), math.cos(p)); c = V3((W0 + W1) / 2, 0, 0) + u * (Z0 + Z1) / 2 - f * 500; co.location = c; co.rotation_euler = (math.pi / 2 - p, 0, 0); sc.camera = co
    s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.6; s.angle = .06; s.color = (1, .94, .84); so = bpy.data.objects.new('s', s); so.rotation_euler = Vector((.62, .45, -.95)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(so)
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.60, .74, .92, 1); bg.inputs[1].default_value = .75
    if shadow: g = mesh('catch', [(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [(0, 1, 2, 3)]); g.is_shadow_catcher = True
    r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = smp; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; r.film_transparent = True; r.resolution_x, r.resolution_y = w, h; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .55; sc.cycles_curves.shape = 'RIBBONS'
    r.filepath = f'{TMP}/{name}.png'; bpy.ops.render.render(write_still=True); json.dump([W0, W1, Z0, Z1, px], open(f'{TMP}/{name}.json', 'w'))
def quads(P, N, a, b, m, name='q', jit=.6):
    """葉などの小さな四角をまとめて一つに"""
    n = len(P); N = norm(N + rng.normal(0, jit, (n, 3))); T = norm(np.cross(N, rng.normal(0, 1, (n, 3)))); B_ = np.cross(N, T); a = np.broadcast_to(a, n)[:, None] * rng.uniform(.7, 1.3, (n, 1)); b = np.broadcast_to(b, n)[:, None]; v = np.stack([P - T * a, P + B_ * b, P + T * a, P - B_ * b], 1).reshape(-1, 3); me = bpy.data.meshes.new(name); me.vertices.add(n * 4); me.vertices.foreach_set('co', v.astype(np.float32).ravel()); me.loops.add(n * 4); me.loops.foreach_set('vertex_index', np.arange(n * 4)); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(n) * 4); me.update(); at = me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', np.repeat(P, 4, 0).astype(np.float32).ravel()); me.materials.append(m); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def leaf(c, var=.45, sc=1.6, tr=.35):
    m = mat('leaf', c, .55, var=var, scale=sc); N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; t = N.new('ShaderNodeBsdfTranslucent'); x = N.new('ShaderNodeMixShader'); x.inputs[0].default_value = tr; src = b.inputs['Base Color'].links[0].from_socket; L.new(src, t.inputs[0]); L.new(b.outputs[0], x.inputs[1]); L.new(t.outputs[0], x.inputs[2]); L.new(x.outputs[0], N['Material Output'].inputs[0]); return m
bark = lambda h='#5a4634': mat('bark', hx(h), .9, [(22, .02, (1, 1, .2))], var=.4, scale=9)
def crown(c, r, n, k, m, size=.13, low=-.35):
    """こぶの集まりでできた樹冠"""
    d = norm(rng.normal(0, 1, (k * 3, 3))); d = d[d[:, 2] > low][:k]; q = np.array(c) + d * np.array(r) * rng.uniform(.55, .95, (len(d), 1)); rr = np.mean(r) * rng.uniform(.30, .48, len(d)); q[: max(2, len(d) // 6)] = np.array(c) + rng.normal(0, .25, (max(2, len(d) // 6), 3)) * np.array(r); rr[: max(2, len(d) // 6)] = np.mean(r) * .62; i = rng.integers(0, len(d), n); e = norm(rng.normal(0, 1, (n, 3)) + V3(0, 0, .35)); P_ = q[i] + e * rr[i, None] * rng.uniform(.72, 1.05, (n, 1)); quads(P_, e, size, size * .55, m, jit=.55); return q
def limbs(q, base, top, m, r=.22):
    mesh('trunk', *tube(spline([base, (V3(*base) + V3(*top)) / 2 + rng.normal(0, .15, 3) * V3(1, 1, 0), top], 14), np.linspace(r, r * .45, 14), 10), m)
    for p in q: s = V3(*base) + (V3(*top) - V3(*base)) * rng.uniform(.45, .95); mesh('br', *tube(spline([s, (s + p) / 2 + V3(0, 0, -.15), p], 8), np.linspace(r * .36, .02, 8), 6), m)
GREEN = dict(e=(.070, .130, .032), e2=(.095, .155, .040), sp=(.150, .235, .045), su=(.062, .135, .024), a1=(.42, .060, .016), a2=(.50, .22, .028), sk=(.72, .46, .50))
def tree(kind, c, seed, **k):
    rng_(seed); scene(); m = leaf(c)
    if kind == 'pine':
        b = bark('#6d4836'); lean = rng.normal(0, .5); pts = spline([(0, 0, 0), (lean * .5, .1, 3), (lean, 0, 5.5), (lean * 1.2, 0, 8)], 24); mesh('t', *tube(pts, np.linspace(.26, .07, 24), 10), b)
        for i in range(17): z = rng.uniform(3.2, 8.2); s = np.array([np.interp(z, pts[:, 2], pts[:, j]) for j in range(3)]); a = rng.uniform(0, 6.28); l = (9.6 - z) * .46 * rng.uniform(.6, 1.1); e = s + V3(math.cos(a) * l, math.sin(a) * l, .25); mesh('b', *tube(spline([s, (s + e) / 2, e], 8), np.linspace(.07, .02, 8), 6), b); n = 900; d = rng.normal(0, 1, (n, 3)) * V3(.52, .52, .16); quads(e + d, d + V3(0, 0, .8), .16, .012, m, jit=.9)
    elif kind == 'cedar':
        mesh('t', *tube([(0, 0, 0), (0, 0, 11)], [.24, .04], 10), bark('#6a4a36')); n = 15000; h = rng.random(n) ** .75; a = rng.uniform(0, 6.28, n); r = (1 - h) * 2.05 * (.72 + .28 * np.sin(h * 46 + a * 2)) * rng.uniform(.55, 1.05, n) + .05; P_ = np.stack([np.cos(a) * r, np.sin(a) * r, 1.6 + h * 9.6 - r * .18], 1); quads(P_, np.stack([np.cos(a), np.sin(a), np.full(n, .7)], 1), .15, .045, m)
    elif kind == 'bare':
        b = bark('#6b5d50'); q = crown((0, 0, 5.2), (2.4, 2.4, 2.1), 1, 26, m); limbs(q, (0, 0, 0), (0, 0, 5.6), b)
        S = []
        for p in q:
            for _ in range(26): d = norm(rng.normal(0, 1, 3) + norm(p - V3(0, 0, 3.6)) * 1.2); S.append([p + d * t * 1.05 + V3(0, 0, .1 * t * t) + rng.normal(0, .03, 3) for t in np.linspace(0, 1, 5)])
        strands(S, .016, mat('tw', (.17, .13, .10), .9), .3)
    else: q = crown((0, 0, k.get('h', 3.9)), k.get('r', (3.1, 3.1, 2.4)), k.get('n', 21000), k.get('k', 24), m, k.get('s', .13)); limbs(q, (0, 0, 0), (0, 0, k.get('h', 3.9) + .6), bark())
    return -4, 4, -1.6, 10.6
def rng_(s): RP.rng = np.random.default_rng(s); globals()['rng'] = RP.rng

# ---------- 建物 ----------
def thatch(c, R, H, n, m, ridge=0, eave=.0, r0=.02):
    """茅葺き。ridge は棟の長さの半分"""
    n *= DEN; r0 /= DEN ** .5; a = rng.uniform(0, 6.28, n); t0 = rng.random(n) ** (.6 if DEN == 1 else .8) * (1 if DEN == 1 else rng.choice([1, .9, .8, .7, .6, .5, .4, .3, .2], n)); S = []; L_ = .26
    for A, T in zip(a, t0):
        o = []
        for q in np.linspace(0, 1, 4): t = min(1.04, T + q * L_); rr = R * t * (1 + .02 * math.sin(A * 9)); x = math.cos(A) * rr; y = math.sin(A) * rr; x += ridge * math.copysign(min(1, abs(math.cos(A)) * 2.5), math.cos(A)) * (1 - t * .25); o.append((c[0] + x, c[1] + y, c[2] + H * (1 - t) ** 1.0 + .05 + .06 * (1 - q) - (.10 * max(0, t - .9) * 5)))
        S.append(o)
    strands(S, r0, m, .7)
ST = lambda h='#a98c58': mat('straw', hx(h), .9, var=.45, scale=2.2, spec=.1)
def hut(x, y, s=1., a=0., seed=0):
    R, H = 2.9 * s, 3.1 * s; th = ST(['#9c8152', '#8b7550', '#a88d5c', '#7f6d4c'][seed % 4]); q = V3(x, y, .28); v, f = lathe([(R * 1.0, .0), (R * .55, H * .45), (.25, H * .94), (.02, H * .97)], 30); mesh('cone', v + q, f, mat('under', hx('#5f4c2e'), 1)); thatch(q, R, H * .97, int(5200 * s), th, .35 * s)
    mesh('bank', *(lambda w: (w[0] + V3(x, y, 0), w[1]))(lathe([(R * 1.16, 0), (R * 1.08, .22), (R * .9, .34)], 36)), mat('earth', hx('#7a6242'), 1, [(6, .05, (1, 1, 1))], var=.3, scale=3))
    d = V3(math.cos(a), math.sin(a), 0); e = np.cross(V3(0, 0, 1), d); p = V3(x, y, .1) + d * R * .92; M = np.stack([d, e, V3(0, 0, 1)], 1); T = lambda b: (((b[0]) @ M.T) + p, b[1])
    mesh('door', *T(box((0.02, 0, .62), (.55, .48, .62))), mat('dark', (.012, .009, .007), 1), smooth=False); 
    for sg in (1, -1): mesh('jamb', *T(box((.58, sg * .52, .68), (.07, .07, .72))), wood_mat(), smooth=False)
    S = [[p + d * (.62 - .9 * abs(w)) * 1 + e * (w * .95) + V3(0, 0, 1.75 - abs(w) * 1.0 - q_ * .05) + d * (q_ * -.9) for q_ in np.linspace(0, 1, 3)] for w in rng.uniform(-1, 1, 700 * DEN)]; strands(S, .022 / DEN ** .5, th, .7)
    for z in (.93, .99): mesh('cap', *tube(spline([(x - .75 * s, y, .28 + H * z), (x, y, .34 + H * z), (x + .75 * s, y, .28 + H * z)], 12), .14 * s, 8), ST('#6d5a3a'))
def posts(x, y, xs, ys, h, r, m): 
    for i in xs:
        for j in ys: mesh('post', *tube([(x + i, y + j, 0), (x + i, y + j, h)], r, 10), m)
def gable(x, y, z, L_, W_, H_, th, a=0):
    """切妻の屋根。棟の端に千木"""
    c, s = math.cos(a), math.sin(a); R_ = np.array([(c, -s, 0), (s, c, 0), (0, 0, 1)]); q = V3(x, y, z); S = []
    for sg in (1, -1):
        for _ in range(int(900 * L_) * DEN): u = rng.uniform(-1, 1); t = rng.random() ** .7; ex = 1 + .10 * (1 - t); S.append([R_ @ V3(u * L_ * ex, sg * W_ * min(1.05, t + k * .3), H_ * (1 - min(1.05, t + k * .3)) + .05) + q for k in (0, .5, 1)])
    strands(S, .024 / DEN ** .5, th, .7); v = np.array([(sx * L_, sy * W_, 0) for sx in (-1, 1) for sy in (-1, 1)] + [(-L_ * 1.06, 0, H_), (L_ * 1.06, 0, H_)], float) @ R_.T + q; mesh('roof', v, [(0, 4, 5, 2), (1, 3, 5, 4), (0, 1, 4), (2, 5, 3)], mat('u', hx('#5f4c2e'), 1), smooth=False); w = wood_mat('#7a5a38')
    for sx in (-1, 1):
        for sy in (-1, 1): mesh('chigi', *tube([R_ @ V3(sx * L_ * 1.04, sy * W_ * .3, H_ * .72) + q, R_ @ V3(sx * L_ * 1.10, -sy * W_ * .20, H_ * 1.25) + q], .06, 6), w)
    mesh('ridge', *tube([R_ @ V3(-L_ * 1.08, 0, H_ + .08) + q, R_ @ V3(L_ * 1.08, 0, H_ + .08) + q], .13, 8), ST('#6d5a3a'))
def store(x, y, a=0, s=1., hall=0):
    L_, W_, z = (3.3 if not hall else 5.6) * s, (2.1 if not hall else 3.2) * s, (1.9 if not hall else 1.5) * s; w = wood_mat('#8a6a44'); wl = wood_mat('#a07e52'); c, sn = math.cos(a), math.sin(a); R_ = np.array([(c, -sn, 0), (sn, c, 0), (0, 0, 1)]); q = V3(x, y, 0); T = lambda b: (b[0] @ R_.T + q, b[1])
    for i in np.linspace(-.85, .85, 3 if not hall else 5):
        for j in (-.85, .85): mesh('p', *T(tube([(i * L_ * .8, j * W_ * .75, 0), (i * L_ * .8, j * W_ * .75, z)], .13 * s, 10)), w); mesh('nezumi', *T(lathe([(.30 * s, z - .10), (.30 * s, z - .04), (.01, z - .03)], 16)[:1] + lathe([(.30 * s, z - .10), (.30 * s, z - .04), (.01, z - .03)], 16)[1:]) if False else T(box((i * L_ * .8, j * W_ * .75, z - .08), (.28 * s, .28 * s, .04))), w, smooth=False)
    mesh('fl', *T(box((0, 0, z), (L_ * .86, W_ * .84, .08))), w, smooth=False); n = 9
    for i in range(n): mesh('wall', *T(box((0, 0, z + .16 + i * .17 * s), (L_ * .78, W_ * .72, .080 * s))), wl, smooth=False)
    mesh('dr', *T(box((0, -W_ * .73, z + .75 * s), (.42 * s, .03, .55 * s))), mat('dark', (.02, .014, .01), 1), smooth=False); gable(x, y, z + 1.55 * s, L_ * 1.02, W_ * 1.12, 1.9 * s, ST('#8f774b'), a)
    if not hall: 
        for sg in (-.2, .2): mesh('lad', *T(tube([(sg, -W_ * 1.55, 0), (sg, -W_ * .80, z)], .05, 6)), w)
        for k in np.linspace(.12, .9, 6): mesh('rung', *T(box((0, -W_ * 1.55 + W_ * .75 * k, z * k), (.26, .05, .03))), w, smooth=False)
def tower(x, y, s=1.):
    w = wood_mat('#80613c'); h = 6.2 * s; posts(x, y, (-1.2 * s, 1.2 * s), (-1.2 * s, 1.2 * s), h + 1.6 * s, .14 * s, w)
    for z in (.30, .62): 
        for a, b in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((-1, 1), (1, 1)), ((-1, -1), (-1, 1))): mesh('br', *tube([(x + a[0] * 1.2 * s, y + a[1] * 1.2 * s, h * z), (x + b[0] * 1.2 * s, y + b[1] * 1.2 * s, h * z + .9 * s)], .07 * s, 6), w)
    mesh('f', *box((x, y, h), (1.65 * s, 1.65 * s, .09)), w, smooth=False)
    for sx, sy, lx, ly in ((0, 1, 1.6, .05), (0, -1, 1.6, .05), (1, 0, .05, 1.6), (-1, 0, .05, 1.6)): mesh('rail', *box((x + sx * 1.6 * s, y + sy * 1.6 * s, h + .5 * s), (lx * s, ly * s, .36 * s)), wood_mat('#a07e52'), smooth=False)
    gable(x, y, h + 1.7 * s, 1.9 * s, 1.7 * s, 1.4 * s, ST('#8f774b'))
def soil(rx, ry, h='#8a7350'):
    """踏み固めた土。縁は草へとけこむ"""
    n, k = 72, 14; v = [(0, 0, .02)]; f = []
    for i in range(1, k + 1):
        for j in range(n): a = j / n * 6.2832; q = i / k * (1 + .05 * math.sin(a * 5 + 1) + .035 * math.sin(a * 11)); v.append((math.cos(a) * rx * q, math.sin(a) * ry * q, .02))
    f += [(0, 1 + j, 1 + (j + 1) % n) for j in range(n)] + [(1 + i * n + j, 1 + i * n + n + j, 1 + i * n + n + (j + 1) % n, 1 + i * n + (j + 1) % n) for i in range(k - 1) for j in range(n)]; m = mat('soil', hx(h), 1, [(1.2, .12, (1, 1, 1)), (9, .03, (1, 1, 1))], var=.38, scale=.5)
    N, L = m.node_tree.nodes, m.node_tree.links; a = N.new('ShaderNodeAttribute'); a.attribute_name = 'rest'; l = N.new('ShaderNodeVectorMath'); l.operation = 'LENGTH'; d = N.new('ShaderNodeVectorMath'); d.operation = 'DIVIDE'; d.inputs[1].default_value = (rx, ry, 1); L.new(a.outputs['Vector'], d.inputs[0]); L.new(d.outputs[0], l.inputs[0]); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = .55; nz.inputs['Detail'].default_value = 6; L.new(a.outputs['Vector'], nz.inputs['Vector']); ad = N.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = .5; L.new(nz.outputs[0], ad.inputs[0]); L.new(l.outputs['Value'], ad.inputs[2]); mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 1.18; mr.inputs['From Max'].default_value = .86; L.new(ad.outputs[0], mr.inputs[0]); L.new(mr.outputs[0], N['Principled BSDF'].inputs['Alpha']); mesh('soil', v, f, m)
def fence(rx, ry, moat=0, wall=0):
    w = wood_mat('#6d5234'); n = int((rx + ry) * 3.14 / (.62)); g = -math.pi / 2; P_ = []
    for i in range(n):
        a = i / n * 6.2832; 
        if abs((a - g + math.pi) % (2 * math.pi) - math.pi) < 2.2 / rx: continue
        P_.append(tube([(math.cos(a) * rx, math.sin(a) * ry, 0), (math.cos(a) * rx + rng.normal(0, .05), math.sin(a) * ry, 2.0 + rng.normal(0, .12))], [.10, .07], 6))
    mesh('fence', *join(P_), w)
    for z in (.7, 1.5): t = np.linspace(g + 2.3 / rx, g + 2 * math.pi - 2.3 / rx, 160); mesh('rail', *tube(np.stack([np.cos(t) * (rx + .1), np.sin(t) * (ry + .1), np.full(160, z)], 1), .05, 5), w)
    if moat: 
        for r, zz, c in ((1.115, .035, '#33443f'),): t = np.linspace(g + 2.6 / rx, g + 2 * math.pi - 2.6 / rx, 160); C_ = np.stack([np.cos(t) * rx * r, np.sin(t) * ry * r, np.full(160, zz)], 1); mesh('bk', *tube(C_ + V3(0, 0, -.05), [(1.5, .13)] * 160, 12, flat=(0, 0, 1)), mat('bk', hx('#6d5a3c'), 1, var=.3, scale=2)); mesh('moat', *tube(C_ + V3(0, 0, .06), [(.85, .05)] * 160, 8, flat=(0, 0, 1)), mat('w', hx('#2f4038'), .12, var=.3, scale=3))
def folk(n, rx, ry):
    """点景の里人"""
    for _ in range(n):
        a = rng.uniform(0, 6.28); r = rng.uniform(.1, .8); x, y = math.cos(a) * rx * r, math.sin(a) * ry * r - 1; c = rng.choice(['#d9cba6', '#cdbf9b', '#b5a27b', '#a4442f', '#ece7da']); m = cloth_mat(str(c)); sk = mat('sk', hx('#a5693f'), .6); mesh('b', *(lambda q: (q[0] + V3(x, y, 0), q[1]))(lathe([(.24, .45), (.22, .9), (.17, 1.0), (.23, 1.3), (.08, 1.45)], 14)), m); mesh('h', *ball((x, y, 1.58), .115), sk); mesh('hr', *ball((x, y + .02, 1.64), .115), mat('hr', (.01, .008, .007), .5))
        for s in (-.09, .09): mesh('l', *tube([(x + s, y, 0), (x + s, y, .5)], .06, 8), sk)
        for s in (-1, 1): mesh('a', *tube([(x + s * .22, y, 1.3), (x + s * .33, y - .08, 1.05), (x + s * .26, y - .25, .88)], .045, 8), sk)
def village(size, seed):
    rng_(seed); scene(); n, rx, ry, st, tw, hall = {1: (5, 13, 11, 1, 1, 0), 2: (11, 19, 15.5, 3, 1, 0), 3: (21, 27, 21, 5, 2, 1)}[size]; soil(rx * 1.22, ry * 1.25); fence(rx, ry, size > 1); K_ = []
    if hall: store(0, ry * .30, 0, 1.25, 1); K_.append((0, ry * .30, 9))
    for i in range(tw): x, y = ((-1) ** i) * rx * .52, ry * (.52 if size < 3 else .60); tower(x, y); K_.append((x, y, 3))
    def spot(r, t=400):
        for _ in range(t):
            a = rng.uniform(0, 6.28); q = math.sqrt(rng.random()) * .84; x, y = math.cos(a) * (rx - 1.5) * q, math.sin(a) * (ry - 1.5) * q
            if (abs(x) > 2.2 or y > -ry * .3) and all(math.hypot(x - u, y - v) > r + w for u, v, w in K_): K_.append((x, y, r)); return x, y
    for i in range(st):
        p = spot(3.4)
        if p: store(*p, rng.choice([0, .25, -.3]), .9)
    for i in range(n):
        p = spot(3.0)
        if p: hut(*p, rng.uniform(.8, 1.05), rng.uniform(-2.3, -.8), i)
    folk(3 + n, rx, ry); return -rx * 1.28, rx * 1.28, -ry * .82, ry * .82 + 5
def castle():
    """郡の役所。版築の城壁と瓦葺きの殿舎"""
    rng_(5); scene(); soil(30, 24, '#94805c'); e = mat('hang', hx('#a88a5e'), .95, [(1.5, .10, (.2, .2, 3)), (12, .03, (1, 1, 1))], var=.25, scale=2, stretch=(.15, .15, 3)); W, D_ = 22, 17
    for (x, y, a, b) in ((0, D_, W, 1.3), (-W, 0, 1.3, D_), (W, 0, 1.3, D_), (-W * .57, -D_, W * .43, 1.3), (W * .57, -D_, W * .43, 1.3)): v, f = box((x, y, 2.1), (a, b, 2.1)); v = np.array(v); u = v[:, 2] > 2; v[u, 0] = x + (v[u, 0] - x) * (.6 if a < 2 else 1); v[u, 1] = y + (v[u, 1] - y) * (.6 if b < 2 else 1); mesh('wall', v, f, e, smooth=False)
    for sx in (1, -1):
        for sy in (1, -1): mesh('kado', *box((sx * W, sy * D_, 2.5), (1.7, 1.7, 2.5)), e, smooth=False)
    red = mat('red', hx('#7c2f20'), .5, var=.2); wh = mat('white', hx('#d8cdb4'), .9, var=.12); tile = mat('tile', hx('#4b4f50'), .7, var=.3, scale=6)
    def hall(x, y, L_, W_, z0, h, up=0):
        mesh('base', *box((x, y, z0 / 2), (L_ * 1.08, W_ * 1.12, z0 / 2)), e if up else mat('st', hx('#8d8676'), .9, var=.2), smooth=False); mesh('body', *box((x, y, z0 + h / 2), (L_ * .88, W_ * .8, h / 2)), wh, smooth=False)
        for i in np.linspace(-1, 1, max(4, int(L_ * .9))): mesh('col', *tube([(x + i * L_ * .95, y - W_ * .95, z0), (x + i * L_ * .95, y - W_ * .95, z0 + h)], .16, 10), red)
        mesh('door', *box((x, y - W_ * .81, z0 + h * .42), (L_ * .30, .05, h * .42)), red, smooth=False); H_ = W_ * .62; Z = z0 + h; ex = L_ * 1.14; ey = W_ * 1.35; rl = L_ * .72; n = 9; v = []; f = []
        for sy in (1, -1):
            P_ = []
            for i in np.linspace(-1, 1, int(ex * 5.5)):
                pts = [(x + i * (rl + (ex - rl) * t), y + sy * ey * t, Z + H_ * (1 - t) ** 1.35 + .30 * abs(i) ** 6 * t) for t in np.linspace(0, 1, 9)]; P_.append(tube(pts, .115, 6))
            mesh('t', *join(P_), tile)
        for sx in (1, -1): P_ = [tube([(x + sx * (rl + (ex - rl) * t), y + j * ey * t, Z + H_ * (1 - t) ** 1.35) for t in np.linspace(0, 1, 9)], .115, 6) for j in np.linspace(-1, 1, int(ey * 5.5))]; mesh('t', *join(P_), tile)
        mesh('rg', *tube([(x - rl * 1.03, y, Z + H_ + .15), (x + rl * 1.03, y, Z + H_ + .15)], .26, 8), tile)
    hall(0, 7, 7.5, 3.4, 1.3, 3.2); hall(-12, 3, 3.6, 2.4, .5, 2.5); hall(12, 3, 3.6, 2.4, .5, 2.5); hall(-10, -7, 4.2, 2.3, .4, 2.3); hall(10, -7, 4.2, 2.3, .4, 2.3); hall(0, -D_, 4.4, 1.7, 4.3, 2.4, 1); folk(16, 16, 12)
    mesh('pole', *tube([(3.6, -11, 0), (3.6, -11, 7)], .08, 6), wood_mat()); mesh('flag', *(lambda P_: (P_, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(11)]))(np.array([(3.7 + t * 2.4, -11 + .18 * math.sin(t * 7), 6.9 - z) for t in np.linspace(0, 1, 12) for z in (0, 1.4)])), cloth_mat('#b03a26')); return -29, 29, -19, 21
def field(s):
    """水田と、麻・桑の畑。s = 0春 1夏 2秋 3冬"""
    rng_(40); scene(); soil(20, 14, ['#7d7a4a', '#66733a', '#8d7c46', '#86744f'][s]); wt = mat('water', hx('#4d5f5a'), .06, var=.2, scale=.6); mud = mat('mud', hx('#6b5638'), 1, [(5, .04, (1, 1, 1))], var=.3, scale=3); az = mat('aze', hx(['#6f7a3c', '#5d7430', '#8a7a40', '#7d6c46'][s]), 1, [(7, .06, (1, 1, 1))], var=.35, scale=4)
    for j in range(3):
        for i in range(4):
            x = -14 + i * 6.1 + j * .8; y = 6.4 - j * 5.0 + .35 * math.sin(i * 2); w, h = 2.8, 2.2; mesh('p', *box((x, y, .05), (w, h, .03)), wt if s == 0 else mud, smooth=False)
            for a, b, c, d in ((0, 1, w + .25, .2), (0, -1, w + .25, .2), (1, 0, .2, h + .25), (-1, 0, .2, h + .25)): mesh('az', *box((x + a * (w + .1), y + b * (h + .1), .14), (c, d, .16)), az, smooth=False)
            n = [900, 5200, 5200, 520][s]; gx = x + (rng.integers(0, 22, n) / 21 - .5) * 2 * (w - .2) + rng.normal(0, .06, n); gy = y + (rng.integers(0, 16, n) / 15 - .5) * 2 * (h - .2) + rng.normal(0, .06, n); hh = [.35, .85, .95, .18][s]; an = rng.uniform(0, 6.28, n); le = rng.uniform(.05, .22, n) * (1.6 if s == 2 else 1); S = np.stack([np.stack([gx + np.cos(an) * le * t, gy + np.sin(an) * le * t, .08 + hh * (t - .28 * t ** 3 * (1.5 if s == 2 else .8)) * np.ones(n)], 1) for t in (0, .35, .7, 1)], 1); strands(S, .028, mat('rice', [(.16, .30, .05), (.10, .24, .03), (.52, .34, .07), (.40, .31, .16)][s], .8, var=.2), .6)
    m = leaf([(.13, .22, .05), (.06, .15, .025), (.36, .27, .06), (.2, .16, .1)][s])
    for r in range(9):                                                       # 麻の畝
        y = 7.6 - r * .95; mesh('une', *tube([(10.6, y, .02), (17.0, y, .02)], .24, 8), mud); n = [500, 1500, 1200, 60][s]; P_ = np.stack([rng.uniform(10.6, 17, n), y + rng.normal(0, .14, n), rng.uniform(.15, [.6, 1.9, 2.0, .3][s], n)], 1); quads(P_, rng.normal(0, 1, (n, 3)) + V3(0, 0, 1), .16, .05, m)
    for r in range(3):                                                       # 桑
        for i in range(5): c = (10.9 + i * 1.5, -3.0 - r * 1.7, .9); mesh('st', *tube([(c[0], c[1], 0), c], .07, 6), bark()); s < 3 and quads(np.array(c) + rng.normal(0, .33, (420, 3)), rng.normal(0, 1, (420, 3)) + V3(0, 0, 1), .13, .08, m)
    folk([5, 3, 5, 0][s], 14, 7); return -21, 21, -9.5, 10
# ---------- 一行と舟 ----------
def person(k, x=0, y=0, z=0, yaw=0, s=1.):
    """render_people の人物を今の場面に置く"""
    sc = bpy.context.scene; old = set(sc.collection.objects); hid = bpy.data.collections.new('hold'); [(hid.objects.link(o), sc.collection.objects.unlink(o)) for o in old]; RP.rng = np.random.default_rng(3); c = C[k]; B = Body(c); B.k = k; build_skin(B); fi = [tuple(i for i, _ in f) for f in BG['body']]; B.sobj = mesh('col', B.P[:13380], fi, rest=False); B.sobj.hide_render = True; bvs = dress(B)
    if c['dress'] == 'armor': B.scalp = B.scalp * (B.R[:, 2] < B.E[2] + .05)
    hair(B, bvs); head_wear(B); props(B, bvs); B.sobj.modifiers.clear(); em = bpy.data.objects.new('e', None); sc.collection.objects.link(em); em.location = (x, y, z); em.scale = (s, s, s); em.rotation_euler = (0, 0, math.radians(yaw))
    for o in list(sc.collection.objects):
        if o not in old and o is not em:
            o.parent = em
            if o.type == 'MESH' and o.name != 'col':                         # 後から置く人の衣とぶつからないよう、布の計算を済ませて固める
                try: me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
                except Exception: pass
    [sc.collection.objects.link(o) for o in old]; bpy.data.collections.remove(hid)
    return em
def walk(k, yaw): scene(); person(k, yaw=yaw); return -1.1, 1.1, -.35, 2.5 if C[k].get('prop') != 'halberd' else 2.6
def hull(L_=5.2, w=1.05, h='#6b4c2e'):
    n = 40; P_ = []; f = []; m = 13
    for i in range(n):
        t = i / (n - 1) * 2 - 1; ww = w * (1 - abs(t) ** 3.2) ** .7 + .05; up = .85 * abs(t) ** 3.0; 
        for j in range(m): a = math.pi * j / (m - 1); P_.append((t * L_, -math.cos(a) * ww, .75 + up - math.sin(a) ** .8 * (.72 + up * .55)))
    f = [(i * m + j, i * m + m + j, i * m + m + j + 1, i * m + j + 1) for i in range(n - 1) for j in range(m - 1)]; w_ = wood_mat(h); o = mesh('hull', P_, f, w_); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .09
    for sd in (0, m - 1): mesh('gun', *tube([P_[i * m + sd] for i in range(n)], .085, 8), w_)
    for t in (-.62, -.3, 0, .3, .62): mesh('seat', *box((t * L_, 0, .62), (.14, w * .95, .05)), w_, smooth=False)
    mesh('deck', *box((0, 0, .30), (L_ * .8, w * .62, .03)), wood_mat('#8a6842'), smooth=False)
def boat(kind, yaw, k0=None, px=0):
    """yaw 0 = 右向き。90 = 奥向き"""
    scene(); sc = bpy.context.scene; RP.rng = np.random.default_rng(4); globals()['rng'] = RP.rng; foe = kind == 'foe'; small = kind == 'fish'; hull(5.4 if not small else 3.0, 1.15 if not small else .62, '#5a4636' if foe else '#7a5836')
    wd = wood_mat('#8a6842')
    if small: person('spear' if False else 'man_point', .4, 0, .33, 90 - 20); person('man_carry', -1.5, 0, .33, 60); P_ = [(0, 0, 0)]
    else:
        for i, k in enumerate(['b_w1', 'b_up', 'b_w2', 'b_w1'] if foe else ['wei', 'wei_blue', 'guard', 'man', 'man_beard', 'wei_green']): person(k, (3.1, 1.2, -1.6, -3.2)[i] if foe else (3.0, 1.9, 3.8, -1.2, -2.4, .9)[i], (.25, -.3, .3, -.2)[i] if foe else (.0, .45, -.2, .5, -.5, -.42)[i], .33, 90)
        for i in np.linspace(-3.4, 1.0, 5):
            for s in (1, -1): mesh('oar', *tube([(i, s * .5, 1.2), (i - .5, s * 3.0, -.05)], .045, 6), wd); mesh('bl', *box((i - .52, s * 3.0, -.02), (.16, .4, .03)), wd, smooth=False)
        if not foe:                                                          # 莚の帆
            mesh('mast', *tube([(0, 0, .3), (0, 0, 6.4)], .10, 10), wd); g = [(.10 + .75 * math.sin(math.pi * v) * (1 - .3 * abs(u)), u * 2.1, 2.2 + 3.9 * v) for v in np.linspace(0, 1, 14) for u in np.linspace(-1, 1, 12)]; mesh('sail', g, [(i * 12 + j, i * 12 + j + 1, i * 12 + j + 13, i * 12 + j + 12) for i in range(13) for j in range(11)], mat('sail', hx('#cdb98a'), .9, [(60, .004, (1, .1, 1)), (60, .004, (1, 1, .1))], var=.25, scale=3))
            for z in (2.2, 6.1): mesh('yard', *tube([(.12, -2.3, z), (.12, 2.3, z)], .06, 8), wd)
    em = bpy.data.objects.new('turn', None); sc.collection.objects.link(em)
    for o in list(sc.collection.objects):
        if o is not em and o.parent is None: o.parent = em
    em.location.z = -.22
    w = mesh('sea', [(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [(0, 1, 2, 3)]); w.is_holdout = True; B = (-6, 6, -3.6, 8.2) if not small else (-3.6, 3.6, -1.6, 3)
    for i, a in enumerate(yaw):                                              # 組み立ては一度だけ。向きを変えて写す
        em.rotation_euler = (0, 0, math.radians(a)); shoot(k0 + (str(i) if not small else ''), *B, px, smp=20 if QUICK else 64, shadow=False); old = [o for o in sc.collection.objects if o.type in ('CAMERA', 'LIGHT')]; [bpy.data.objects.remove(o) for o in old]
G = GREEN; JOB = {}
for i, (c, q) in enumerate((('e', {}), ('e2', dict(r=(3.2, 3.2, 1.9), h=3.4)), ('e', dict(r=(2.3, 2.3, 2.6), h=4.3)))): JOB[f't_e{i}'] = (lambda c=c, q=q, i=i: tree('leaf', G[c], 11 + i, **q), 15)
for n, c in (('sp', 'sp'), ('su', 'su'), ('a1', 'a1'), ('a2', 'a2'), ('sk', 'sk')): JOB['t_' + n] = (lambda c=c: tree('leaf', G[c], 21, n=17000), 15)
JOB['t_wi'] = (lambda: tree('bare', G['su'], 21), 15); JOB['t_p0'] = (lambda: tree('pine', (.035, .080, .026), 31), 15); JOB['t_p1'] = (lambda: tree('pine', (.040, .085, .024), 33), 15); JOB['t_c'] = (lambda: tree('cedar', (.030, .068, .022), 35), 15)
for i in (1, 2, 3): JOB[f'v{i}'] = (lambda i=i: village(i, 50 + i), [0, 15, 11, 8.2][i])
JOB['v0'] = (castle, 8.6)
for s in range(4): JOB[f'f{s}'] = (lambda s=s: field(s), 8)
for k in ('wei', 'wei_blue', 'wei_box', 'wei_green', 'guard', 'man'):
    for d, a in (('a', 40), ('b', 140)): JOB[f'p_{k}_{d}'] = (lambda k=k, a=a: walk(k, a), 44)
for d, a in (('a', 40), ('b', 140)): JOB[f'p_foe_{d}'] = (lambda a=a: walk('b_up', a), 44)
for k, q in (('b', 'wei'), ('e', 'foe'), ('fish', 'fish')): JOB[k] = (lambda k=k, q=q: boat(q, (-90, -45, 0, 45, 90) if k != 'fish' else (12,), k, 22 if k == 'fish' else 19 if k == 'b' else 16), 0)
def forest(s):
    """賊と戦う林の中。人の目の高さから写し、奥へ行くほど霞ませる"""
    PR = []; kinds = [('e', GREEN['e'], 11), ('e', GREEN['e2'], 12), ('x', [GREEN['sp'], GREEN['su'], GREEN['a1'], GREEN['e']][s], 13), ('x', [GREEN['sk'], GREEN['su'], GREEN['a2'], GREEN['e']][s], 14), ('cedar', (.050, .100, .035), 15)]; scene(); sc = bpy.context.scene
    for kd, c, sd in kinds:
        rng_(sd); old = set(sc.collection.objects); m = leaf(c); bk = bark(['#5a4634', '#66584a', '#4e4034'][sd % 3])
        if kd == 'cedar': mesh('t', *tube([(0, 0, 0), (0, 0, 19)], [.36, .1], 14), bk); n = 26000; h = rng.random(n); a = rng.uniform(0, 6.28, n); r = (1.05 - h) * 3.4 * (.7 + .3 * np.sin(h * 40 + a * 2)) * rng.uniform(.3, 1.05, n); quads(np.stack([np.cos(a) * r, np.sin(a) * r, 5 + h * 14 - r * .2], 1), np.stack([np.cos(a), np.sin(a), np.full(n, .7)], 1), .17, .05, m)
        else: q = crown((0, 0, 9.5), (4.6, 4.6, 3.6), 52000, 34, m, .13); limbs(q, (0, 0, 0), (rng.normal(0, .5), 0, 10), bk, .40)
        g = [o for o in sc.collection.objects if o not in old]
        for o in g: o.location.z = -500
        PR.append(g)
    rng_(40 + s); g0 = lambda x, y: .10 * np.sin(x * .7 + y * .3) + .07 * np.sin(x * 1.7 - y * .9) + .012 * np.maximum(0, y - 8) ** 1.25
    P_ = [(-6.5, 10, 0), (7.4, 11.5, 3), (-11, 16, 2), (2.2, 19, 1), (12.5, 18, 2), (-3.6, 24, 3)] + [(rng.uniform(-1, 1) * y * .95, y, int(rng.integers(0, 5))) for y in np.linspace(27, 100, 95)]
    for x, y, k in P_:
        a = rng.uniform(0, 6.28); z = rng.uniform(.85, 1.2)
        for o in PR[k]: d = bpy.data.objects.new('i', o.data); d.location = (x, y, float(g0(x, y)) - .1); d.rotation_euler = (0, 0, a); d.scale = (z, z, z); d.hide_render = False; sc.collection.objects.link(d)
    X, Y = np.meshgrid(np.linspace(-90, 90, 360), np.linspace(-1, 110, 260)); v = np.stack([X, Y, g0(X, Y) + rng.normal(0, .012, X.shape)], -1).reshape(-1, 3); W = 360; i = (np.arange(259)[:, None] * W + np.arange(359)[None]).ravel(); mesh('g', v, np.stack([i, i + 1, i + W + 1, i + W], 1), mat('soil', hx(['#57452f', '#4c3f2a', '#6b4a2c', '#5d5140'][s]), 1, [(3, .12, (1, 1, 1)), (30, .03, (1, 1, 1))], var=.5, scale=.6, spec=.08))
    n = 60000; y = 2.5 + rng.random(n) ** 1.6 * 45; x = rng.uniform(-1.05, 1.05, n) * (y + 4); quads(np.stack([x, y, g0(x, y) + .02], 1), np.tile(V3(0, 0, 1), (n, 1)), .045, .026, leaf([(.17, .10, .045), (.12, .09, .04), (.40, .13, .03), (.20, .13, .07)][s], .7, 9, .1), jit=.35)     # 落ち葉
    S = []; n = [42000, 60000, 26000, 9000][s]; y = 2.2 + rng.random(n) ** 1.4 * 34; x = rng.uniform(-1.05, 1.05, n) * (y + 4); q = np.sin(x * .8 + 1) * np.sin(y * .55 + x * .2) + rng.normal(0, .25, n) + np.abs(x) / (y + 4) * .9
    for a, b, c in zip(x, y, q):
        if c < .05: continue
        z = float(g0(a, b)); h = rng.uniform(.10, .34) * min(1.3, .5 + c); dx, dy = rng.normal(0, .12, 2); S.append([(a + dx * t * t, b + dy * t * t, z + h * (t - .25 * t * t)) for t in (0, .35, .7, 1)])
    strands(S, .0055, leaf([(.13, .21, .04), (.08, .17, .03), (.26, .20, .07), (.24, .20, .11)][s], .5, 1.2, .3), .1)
    fern = leaf([(.09, .17, .04), (.06, .13, .03), (.20, .14, .04), (.10, .11, .05)][s], .5, 2, .3)
    for _ in range(70):
        y = rng.uniform(9, 42); x = rng.choice((-1, 1)) * rng.uniform(.22, 1) * y; k = 500; d = norm(rng.normal(0, 1, (k, 3)) * V3(1, 1, .7)); d[:, 2] = np.abs(d[:, 2]); r = rng.uniform(.4, 1.1); quads(V3(x, y, float(g0(x, y))) + d * r * rng.uniform(.5, 1, (k, 1)), d, .11, .045, fern, jit=.5)
    hz = [(.80, .86, .84), (.72, .84, .74), (.92, .82, .66), (.86, .88, .92)][s]
    for y in (22, 30, 39, 50, 63, 80): m = mat('haze', hz, 1); N, L = m.node_tree.nodes, m.node_tree.links; e = N.new('ShaderNodeEmission'); e.inputs[0].default_value = (*hz, 1); e.inputs[1].default_value = .85; t = N.new('ShaderNodeBsdfTransparent'); x = N.new('ShaderNodeMixShader'); x.inputs[0].default_value = .085; L.new(t.outputs[0], x.inputs[1]); L.new(e.outputs[0], x.inputs[2]); L.new(x.outputs[0], N['Material Output'].inputs[0]); o = mesh('hz', [(-150, y, -5), (150, y, -5), (150, y, 60), (-150, y, 60)], [(0, 1, 2, 3)], m); o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
    cam = bpy.data.cameras.new('c'); cam.lens = 30; cam.shift_y = -.02; co = bpy.data.objects.new('c', cam); co.location = (0, -2, 2.3); co.rotation_euler = (math.radians(90), 0, 0); sc.collection.objects.link(co); sc.camera = co
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 7; l.angle = .03; l.color = (1, .92, .78); so = bpy.data.objects.new('s', l); so.rotation_euler = Vector((.5, .55, -1)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(so)
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; b = wd.node_tree.nodes['Background']; b.inputs[0].default_value = (.78, .88, .95, 1); b.inputs[1].default_value = 1.1
    r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 12 if QUICK else 40; sc.cycles.use_denoising = True; sc.cycles.transparent_max_bounces = 16; r.resolution_x, r.resolution_y = (600, 300) if QUICK else (1200, 600); r.image_settings.file_format = 'PNG'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .75; sc.cycles_curves.shape = 'RIBBONS'
    r.filepath = f'{TMP}/bg_forest{s}.png'; bpy.ops.render.render(write_still=True); Image.open(r.filepath).convert('RGB').save(f'{TMP}/bg_forest{s}.webp' if QUICK else f'{ROOT}/assets/scene/bg_forest{s}.webp', quality=74, method=6)
def prop(k):
    """情景に並べる家・倉・楼・松・塚を、低い目の高さから写す。大きさは js/scenes.js の今の幅に合わせる"""
    global PITCH, DEN; PITCH = 9; DEN = 7; rng_(77)
    if k == 'pine': tree('pine', (.040, .085, .026), 33); B = (-4.6, 4.6, -.8, 10.8)
    else:
        scene()
        if k == 'hut': hut(0, 0, 1., -1.25, 2); B = (-4, 4, -1, 5.2)
        if k == 'store': store(0, 0, .28, 1.); B = (-4.5, 4.5, -1.2, 7.5)
        if k == 'tower': tower(0, 0, 1.); B = (-3.5, 3.5, -1, 11)
        if k == 'mound':
            R, H = 4.6, 2.5; X, Y = np.meshgrid(np.linspace(-1, 1, 120), np.linspace(-1, 1, 120)); q = np.clip(np.sqrt(X * X + Y * Y), 0, 1); z = H * (1 - q ** 2.6) + .05 * np.sin(X * 9 + Y * 4) * (1 - q); W = 120; i = (np.arange(119)[:, None] * W + np.arange(119)[None]).ravel(); mesh('m', np.stack([X * R, Y * R, z - .03], -1).reshape(-1, 3), np.stack([i, i + 1, i + W + 1, i + W], 1), mat('soil', hx('#5c4a30'), 1, [(4, .08, (1, 1, 1))], var=.4, scale=1.5))
            S = []; n = 60000; a = rng.uniform(0, 6.28, n); r = np.sqrt(rng.random(n)) * .985
            for A, r_ in zip(a, r): x, y = math.cos(A) * r_, math.sin(A) * r_; h = rng.uniform(.10, .26); dx, dy = rng.normal(0, .07, 2); z = H * (1 - r_ ** 2.6) + .05 * math.sin(x * 9 + y * 4) * (1 - r_) - .04; S.append([(x * R + dx * t * t, y * R + dy * t * t, z + h * t) for t in (0, .5, 1)])
            strands(S, .009, leaf((.115, .165, .040), .6, 1.1, .3), .1); B = (-5.4, 5.4, -1.2, 3.6)
    shoot('prop_' + k, *B, 46 if k in ('pine', 'tower') else 62, smp=20 if QUICK else 90, shadow=False)
    im = Image.open(f'{TMP}/prop_{k}.png'); x0, y0, x1, y1 = im.getchannel('A').point(lambda a: 255 * (a > 8)).getbbox(); im = im.crop((x0, y0, x1, y1))
    if QUICK: return
    p = f'{ROOT}/js/scenes.js'; t = open(p).read(); i = t.index('{'); j = t.rindex('}') + 1; d = json.loads(t[i:j]); w = dict(hut=95.4, store=105, tower=62, pine=78, mound=128)[k]; h = w * im.height / im.width
    d[k] = [round(-w / 2, 1), round(-h * .965, 1), round(w, 1), round(h, 1)]; open(p, 'w').write(t[:i] + json.dumps(d, separators=(',', ':')) + t[j:]); im.save(f'{ROOT}/assets/scene/{k}.webp', quality=84, method=6)
for k in ('hut', 'store', 'tower', 'pine', 'mound'): JOB['prop_' + k] = (lambda k=k: prop(k), 0)
for i in range(4): JOB[f'bg_forest{i}'] = (lambda i=i: forest(i), 0)
def pack():
    """透明な縁を落とし、棚に並べて一枚にする"""
    I = []
    for k in [x for x in JOB if x not in 'be' and x[:3] != 'bg_' and x[:5] != 'prop_'] + [f'{x}{i}' for x in 'be' for i in range(5)] + sorted(os.path.basename(f)[:-4] for f in __import__('glob').glob(f'{TMP}/a_*.png')):   # a_ は render_fauna.py の動物
        p = f'{TMP}/{k}.png'; 
        if not os.path.exists(p): print('なし', k); continue
        W0, W1, Z0, Z1, px = json.load(open(p[:-3] + 'json')); im = Image.open(p); b = im.getchannel('A').point(lambda a: 255 * (a > 6)).getbbox(); im = im.crop(b); I.append((k, im, -W0 * px - b[0], Z1 * px - b[1], px))
    I.sort(key=lambda q: -q[1].height); W = 2048; x = y = h = 0; o = Image.new('RGBA', (W, 4096)); A = {}
    for k, im, ax, ay, px in I:
        if x + im.width + 8 > W: x = 0; y += h + 8; h = 0
        o.paste(im, (x, y)); h = max(h, im.height); A[k] = [x, y, im.width, im.height, round(ax / im.width, 4), round(ay / im.height, 4), round(im.width / px, 3)]; x += im.width + 8
    H = y + h + 4; H += -H % 8; o = o.crop((0, 0, W, H))
    a = np.array(o).astype(float); al = a[..., 3:] / 255; from PIL import ImageFilter; gf = lambda x, r: np.asarray(Image.fromarray(np.clip(x * (255 if x.max() <= 1 else 1), 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float) / (255 if x.max() <= 1 else 1)    # 縁の外側へ色をのばす
    c = a[..., :3]; w = np.maximum(al, 1e-4); bl = np.stack([gf(c[..., i] * al[..., 0], 3) for i in range(3)], 2) / np.maximum(gf(al[..., 0], 3), .01)[..., None]; c = np.where(al > .5, c, bl * (1 - al) + c * al); a[..., :3] = np.clip(c, 0, 255); o = Image.fromarray(a.astype(np.uint8), 'RGBA')
    o.save(f'{ROOT}/assets/map-l.webp', quality=86, method=6, exact=True); o.resize((W // 2, H // 2), Image.LANCZOS).save(f'{ROOT}/assets/map-s.webp', quality=82, method=6, exact=True)
    open(f'{ROOT}/js/atlas.js', 'w').write('// tools/render_map.py が書き出す。名: [x, y, 幅, 高さ, 足もとの横, 足もとの縦, 幅(m)]\nexport const SIZE = ' + json.dumps([W, H]) + ';\nexport const AT = ' + json.dumps(A, separators=(',', ':')) + ';\n'); print('atlas', W, H, os.path.getsize(f'{ROOT}/assets/map-l.webp'), os.path.getsize(f'{ROOT}/assets/map-s.webp'))
if __name__ == '__main__':
    import time
    a = [x for x in sys.argv[1:] if x[0] != '-']
    if '--pack' in sys.argv: pack(); sys.exit()
    for k in a or list(JOB): t = time.time(); f, px = JOB[k]; b = f(); b and shoot(k, *b, px, smp=20 if QUICK else 64, shadow=k[0] not in 'bet' and k != 'fish'); print('DONE', k, round(time.time() - t), 's', flush=True)

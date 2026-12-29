"""立体地図に置く動物を Blender で一から形づくり、render_map.py と同じ斜め上の目で描く。
使い方: python tools/render_fauna.py [名前...]  そのあと render_map.py --pack で map-l/s.webp にまとめる。
原文は倭の地に「牛馬虎豹羊鵲なし」、猿と黒雉はありとする。牛・馬・虎・鵲は韓の側にだけ置く(js/fauna.js)。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_map import *
import render_map as RM, render_people as RP
noise = lambda p, s: np.sin(p[:, 0] * s + 1.3 * np.sin(p[:, 2] * s * .8)) * np.sin(p[:, 1] * s * 1.1 + 2 + np.sin(p[:, 0] * s * .7)) * .5 + np.sin(p[:, 2] * s * 1.7 + p[:, 0] * s * .6) * .5
T_ = lambda pts, r, n=22, k=14: tube(spline(pts, n), [(np.interp(t, np.linspace(0, 1, len(r)), [q[0] for q in r]), np.interp(t, np.linspace(0, 1, len(r)), [q[1] for q in r])) for t in np.linspace(0, 1, n)], k)
R2 = lambda *a: [x if np.ndim(x) else (x, x) for x in a]
def paint(o, col, name='col'):
    me = o.data; v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); c = np.clip(col(v), 0, 1); a = me.attributes.new(name, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[c, np.ones(len(c))].astype(np.float32).ravel()); return v
def flesh(parts, vox, col, fur=0, ln=.03, r=.002, n=0, rough=.75, soft=6):
    """部品を一つの肌にまとめ、色を塗り、毛を植える"""
    o = mesh('raw', *join(parts), rest=False); q = o.modifiers.new('r', 'REMESH'); q.mode = 'VOXEL'; q.voxel_size = vox; q = o.modifiers.new('s', 'SMOOTH'); q.iterations = soft; q.factor = .5
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); o = bpy.data.objects.new('body', me); bpy.context.scene.collection.objects.link(o); me.shade_smooth(); v = paint(o, col); a = me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', v.ravel()); me.materials.clear(); me.materials.append(mat('skin', attr='col', rough=rough, var=.22, scale=9, bump=[(60, .004, (1, 1, 1))]))
    if n:
        no = np.empty(len(v) * 3, np.float32); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); i = rng.integers(0, len(v), n); p = v[i] + rng.normal(0, vox * .5, (n, 3)); d = norm(no[i] * .55 + V3(-.8, 0, -.35) + rng.normal(0, .18, (n, 3))); L_ = (ln(v[i]) if callable(ln) else ln) * rng.uniform(.6, 1.3, n); S = np.stack([p + d * (L_ * t)[:, None] + V3(0, 0, -1) * (L_ * t * t * .25)[:, None] for t in (0, .5, 1)], 1); h = strands(S, r, mat('fur', attr='col', rough=.6), .3)
        c = np.clip(col(v[i]) * rng.uniform(.75, 1.25, (n, 1)), 0, 1); a = h.data.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.repeat(np.c_[c, np.ones(n)], 3, 0).astype(np.float32).ravel())
    return o
def tuft(P, D, ln, n, c, r=.004, sp=.02, drop=.6):
    """たてがみ・尾・あごひげ。P に沿って D の向きへ"""
    P = spline(P, 40); i = rng.integers(0, 40, n); p = P[i] + rng.normal(0, sp, (n, 3)); d = norm(np.array(D, float) + rng.normal(0, .16, (n, 3))); L_ = ln * rng.uniform(.6, 1.15, n)[:, None]; strands(np.stack([p + d * L_ * t + V3(0, 0, -drop) * L_ * t * t for t in (0, .33, .66, 1)], 1), r, mat('hair', c, .55, var=.3), .3)
def eyes(p, y, r=.018):
    for s in (1, -1): mesh('eye', *ball((p[0], s * y, p[1]), r), mat('eye', (.008, .005, .004), .15, coat=1))
def ear(p, y, ln, w, out=.5, back=.2):
    a = []
    for s in (1, -1): b = V3(p[0], s * y, p[1]); a.append(T_([b, b + V3(-back * .5, s * out * .5, .5) * ln, b + V3(-back, s * out, .9) * ln], R2((w * .55, w * .35), (w, w * .35), (w * .15, w * .1)), 8, 8))
    return a
# ---------- 四つ足 ----------
def legs(q, ph):
    """ph: 歩みの相。None は立ち止まり"""
    out = []; xf, xh, zt, w, t = q['xf'], q['xh'], q['zt'], q['w'], q['t']
    for i, (x, s) in enumerate(((xf, 1), (xf, -1), (xh, 1), (xh, -1))):
        hind = i > 1; a = 0 if ph is None else math.sin(ph + (0, math.pi, math.pi * 1.25, math.pi * .25)[i]) * q.get('sw', .42); lift = 0 if ph is None else max(0, math.cos(ph + (0, math.pi, math.pi * 1.25, math.pi * .25)[i])) * .5
        if ph is None: a = (.06, -.05, -.04, .10)[i]
        y = s * w; H = zt; f = V3(x + math.sin(a) * H * .92, y * .85, .0 + lift * H * .16)
        if hind: P_ = [(x, y * .8, H * 1.12), (x + .13 * H + math.sin(a) * H * .25, y, H * .72), (x - .12 * H + math.sin(a) * H * .55 - lift * .1 * H, y * .92, H * .42 + lift * .1 * H), (f[0] - .01 * H, f[1], f[2] + H * .12), f + V3(.03 * H, 0, .02 * H)]; R_ = (t * 2.6, t * 2.0, t * .95, t * .72, t * .95)
        else: P_ = [(x, y * .8, H * 1.12), (x - .05 * H + math.sin(a) * H * .2, y, H * .78), (x + .03 * H + math.sin(a) * H * .55 + lift * .12 * H, y * .92, H * .42 + lift * .08 * H), (f[0] - .01 * H, f[1], f[2] + H * .12), f + V3(.03 * H, 0, .02 * H)]; R_ = (t * 2.1, t * 1.6, t * .95, t * .72, t * .95)
        out.append(T_(P_, [(r * .8, r) for r in R_], 20, 10))
    return out
def torso(q): L_, z, w, h = q['L'], q['z'], q['wb'], q['hb']; k = q.get('form', ((-.52, .02, .35, .45), (-.40, .04, .85, .88), (-.15, -.01, 1, .98), (.12, -.03, 1, 1.02), (.36, .02, .86, 1.0), (.52, .06, .45, .62))); return T_([(a * L_, 0, z + b * h) for a, b, _, _ in k], [(c * w, d * h) for _, _, c, d in k], 30, 22)
def beast(k, pose):
    """k: 種 / pose: g 草をはむ, a b 歩み, s 立って見る"""
    rng_(5); scene(); ph = {'a': .9, 'b': 4.04}.get(pose); eat = pose == 'g'; sm_ = lambda a, b, x: sm(a, b, x)
    Q = dict(
        horse=dict(L=1.30, z=1.00, wb=.235, hb=.275, xf=.42, xh=-.50, zt=.80, w=.15, t=.052, nk=(.62, 1.10), hd=(1.00, 1.50), mz=(1.36, 1.22), geat=((.95, .62), (1.10, .10)), nr=(.20, .11), hr=(.105, .075, .062)),
        cow=dict(L=1.45, z=.92, wb=.31, hb=.33, xf=.46, xh=-.55, zt=.68, w=.19, t=.060, nk=(.70, 1.02), hd=(1.02, 1.20), mz=(1.38, .94), geat=((1.05, .55), (1.18, .10)), nr=(.24, .16), hr=(.135, .11, .095)),
        deer=dict(L=.92, z=.74, wb=.145, hb=.175, xf=.31, xh=-.36, zt=.60, w=.09, t=.031, nk=(.42, .84), hd=(.62, 1.20), mz=(.86, 1.10), geat=((.74, .42), (.84, .08)), nr=(.105, .060), hr=(.066, .050, .032)),
        boar=dict(L=1.02, z=.50, wb=.175, hb=.225, xf=.31, xh=-.40, zt=.36, w=.11, t=.036, nk=(.42, .54), hd=(.62, .50), mz=(.98, .32), geat=((.62, .40), (.92, .06)), nr=(.19, .14), hr=(.135, .085, .048), form=((-.52, .0, .35, .45), (-.40, .0, .80, .82), (-.15, .02, .95, .95), (.12, .08, 1, 1.06), (.34, .10, .92, 1.04), (.52, .06, .70, .80))),
        tiger=dict(L=1.30, z=.70, wb=.185, hb=.215, xf=.44, xh=-.50, zt=.55, w=.13, t=.058, nk=(.66, .80), hd=(.88, .90), mz=(1.13, .82), geat=((.9, .6), (1.1, .4)), nr=(.17, .125), hr=(.14, .115, .075), sw=.5),
        dog=dict(L=.56, z=.38, wb=.095, hb=.115, xf=.19, xh=-.22, zt=.30, w=.06, t=.021, nk=(.27, .46), hd=(.38, .60), mz=(.55, .55), geat=((.42, .30), (.55, .08)), nr=(.075, .058), hr=(.064, .044, .024)),
        ape=dict(L=.46, z=.34, wb=.10, hb=.115, xf=.15, xh=-.17, zt=.28, w=.07, t=.026, nk=(.24, .42), hd=(.33, .48), mz=(.43, .44), geat=((.36, .34), (.42, .2)), nr=(.075, .06), hr=(.080, .068, .036)))
    fem = k in ('doe', 'cow2', 'bay'); base = {'doe': 'deer', 'bay': 'horse', 'cow2': 'cow'}.get(k, k); q = Q[base]; hd, mz = q['geat'] if eat else (q['hd'], q['mz'])
    if base == 'horse' and pose in 'ab': hd, mz = (1.08, 1.42), (1.40, 1.10)
    n0 = (q['L'] * .34, 0, q['z'] + q['hb'] * .15); mid = V3(q['nk'][0], 0, q['nk'][1]) if not eat else V3((n0[0] + hd[0]) / 2 + .06, 0, (n0[2] + hd[1]) / 2 + q['hb'] * .18); h0 = V3(hd[0], 0, hd[1]); m0 = V3(mz[0], 0, mz[1]); f = norm(m0 - h0); hl = np.linalg.norm(m0 - h0); up = V3(-f[2], 0, f[0]); a, b = q['nr']; r0, r1, r2 = q['hr']
    P_ = [torso(q), T_([n0, mid, h0], R2((a * .85, a * 1.15), ((a + b) * .45, (a + b) * .62), (b * .9, b * 1.1)), 20, 16), T_([h0 - f * r0 * .5, h0 + f * hl * .28, h0 + f * hl * .68, m0], R2((r0 * .6, r0 * .7), (r0 * .84, r0), (r1 * .78, r1), (r2, r2 * .85)), 18, 16)] + legs(q, ph)
    at = lambda u, v: (h0 + f * hl * u + up * v)[[0, 2]]
    er = dict(horse=(.02, .055, .17, .035, .15, .1), cow=(.02, .115, .19, .045, 1.3, .1), deer=(.0, .045, .17, .040, .8, .4), boar=(.10, .08, .13, .045, .5, .3), tiger=(.12, .085, .075, .045, .4, .1), dog=(.10, .035, .09, .028, .25, .1), ape=(.3, .07, .035, .022, .6, .2))[base]; P_ += ear(at(er[0], r0 * .75), er[1], *er[2:])
    if base == 'tiger': tx = -.5 * q['L']; P_ += [T_([(tx + .05, 0, .78), (tx - .22, .02, .62), (tx - .42, .05, .36), (tx - .62, .08, .38), (tx - .74, .10, .52)], R2(.052, .040, .036, .036, .030), 26, 10)]
    if base == 'dog': P_ += [T_([(-.27, 0, .44), (-.36, .0, .55), (-.32, .03, .65), (-.22, .05, .62)], R2(.028, .036, .034, .016), 16, 8)]
    if base in ('boar', 'cow', 'ape'): P_ += [T_([(-.49 * q['L'], 0, q['z'] + q['hb'] * .55), (-.56 * q['L'], .02, q['z'] + q['hb'] * .1), (-.57 * q['L'], .03, q['z'] - q['hb'] * (1.4 if base == 'cow' else .4))], R2(.022, .016, .012) if base != 'ape' else R2(.02, .015, .01), 14, 8)]
    if base == 'deer': P_ += [T_([(-.47, 0, .84), (-.54, 0, .78), (-.56, 0, .70)], R2(.035, .035, .012), 8, 8)]
    hx3 = lambda h: np.array(hx(h)); up_ = lambda p: sm_(q['z'] - q['hb'], q['z'] + q['hb'] * .4, p[:, 2])[:, None]; mzl = lambda p, d: 1 - sm_(d * .5, d, np.linalg.norm(p - m0, axis=1))[:, None]; mix = lambda a, b, w: a * (1 - w) + b * w
    def col(p):
        u = up_(p); lo = (1 - sm_(q['zt'] * .35, q['zt'] * .75, p[:, 2]))[:, None]; N = noise(p, 14)[:, None]
        if base == 'horse': c = hx3('#6e4a30' if not fem else '#9c8058') * (.75 + .35 * u); return mix(mix(c, hx3('#1f1712'), lo), hx3('#2a1d17'), mzl(p, .22))
        if base == 'cow': c = hx3('#8c5f3c' if not fem else '#5f4230') * (.8 + .3 * u); return mix(c, hx3('#d9b893'), mzl(p, .16) * .8)
        if base == 'deer':
            c = mix(hx3('#c9ad84'), hx3('#866040' if fem else '#73503a'), u); sp = ((np.sin(p[:, 0] * 46 + np.sin(p[:, 2] * 40)) * np.sin(p[:, 2] * 52)) > .62)[:, None] * (u > .75) * (abs(p[:, :1]) < .40); c = mix(c, hx3('#e6d6b8'), sp * .75); r = (sm_(.40, .47, -p[:, 0]) * sm_(.62, .70, p[:, 2]))[:, None]; return mix(mix(c, hx3('#f4efe2'), r), hx3('#2a1d16'), mzl(p, .055))
        if base == 'boar': return mix(hx3('#4a3a2c') * (.8 + .35 * N) + hx3('#8a7050') * .18 * u, hx3('#5e4a40'), mzl(p, .07))
        if base == 'tiger':
            c = mix(hx3('#f0e6d2'), hx3('#bd7a3c'), sm_(q['z'] - .20, q['z'] - .02, p[:, 2])[:, None]); c = mix(c, hx3('#bd7a3c'), lo * .6); w = np.sin(p[:, 0] * 44 + 2.2 * np.sin(p[:, 2] * 13 + p[:, 1] * 5) + 1.2 * np.sin(p[:, 0] * 9)); leg = np.sin(p[:, 2] * 52); s = np.where(p[:, 2] < .46, leg, w); s = (sm_(.45, .7, s) * (1 - mzl(p, .20)[:, 0]))[:, None]; c = mix(c, hx3('#120d0a'), s); return mix(c, hx3('#f4eee0'), mzl(p, .13) * .85)
        if base == 'dog': c = mix(hx3('#e9d7b4'), hx3('#a5784e'), sm_(q['z'] - .10, q['z'] - .02, p[:, 2])[:, None]); return mix(c, hx3('#3a2820'), mzl(p, .04))
        c = mix(hx3('#a89a80'), hx3('#7d6c50'), u); return mix(c, hx3('#a8695a'), mzl(p, .085))
    V_ = dict(horse=.022, cow=.024, deer=.013, boar=.016, tiger=.016, dog=.010, ape=.009)[base]; F_ = dict(horse=(9000, .022, .0025), cow=(14000, .030, .003), deer=(16000, .026, .002), boar=(26000, lambda p: .05 + .07 * sm(.1, .25, p[:, 2] - q['z']), .003), tiger=(26000, .035, .0022), dog=(14000, .028, .0016), ape=(22000, .045, .0018))[base]
    flesh(P_, V_, col, n=F_[0], ln=F_[1], r=F_[2])
    ey = dict(horse=(.33, .07, .020), cow=(.33, .118, .022), deer=(.32, .050, .016), boar=(.34, .085, .013), tiger=(.50, .075, .015), dog=(.42, .042, .010), ape=(.62, .034, .010))[base]; eyes(at(ey[0], r0 * .45), ey[1], ey[2])
    if base == 'horse': K = hx('#17100c'); tuft([h0 + up * .1, mid + V3(-.03, 0, .16) if not eat else mid + V3(.0, 0, .17), V3(n0[0], 0, n0[2] + .20)], (-.2, .5, .2), .20, 1500, K, .004, .012, 1.0); tuft([(-.66, 0, 1.12), (-.70, 0, 1.02)], (-.6, 0, -.5), .50, 420, K, .004, .012, 1.3)
    if base == 'cow':
        tuft([(-.82, .03, .46), (-.82, .03, .42)], (0, 0, -1), .18, 300, hx('#2a1a12'), .004, .015, .2)
        for s in (1, -1): b = np.r_[at(0, r0 * .85)[0], s * .07, at(0, r0 * .85)[1]]; mesh('horn', *T_([b, b + V3(.02, s * .12, .06), b + V3(.08, s * .17, .17)], R2(.026, .020, .005), 12, 10), mat('horn', hx('#cdbf9c'), .4))
    if k == 'deer':
        for s in (1, -1):
            b = np.r_[at(.05, r0 * .8)[0], s * .032, at(.05, r0 * .8)[1]]; m = mat('antler', hx('#a58a62'), .6); mn = [b, b + V3(-.10, s * .10, .14), b + V3(-.10, s * .18, .30), b + V3(.0, s * .20, .46)]; S = spline(mn, 20); mesh('an', *T_(mn, R2(.016, .013, .010, .004), 20, 8), m)
            for i, d in ((3, V3(.13, s * .01, .08)), (10, V3(.10, s * .02, .13)), (15, V3(-.07, s * .05, .10))): mesh('ti', *T_([S[i], S[i] + d * .6, S[i] + d], R2(.010, .008, .003), 8, 6), m)
    if base == 'boar':
        tuft([(.45, 0, .72), (.2, 0, .78), (-.1, 0, .72)], (-.5, 0, .8), .11, 1300, hx('#241a13'), .003, .02, .1); mesh('sn', *ball(m0 + f * .015, (.020, .042, .042)), mat('n', hx('#6b4a42'), .4))
        for s in (1, -1): b = m0 - f * .09 + V3(0, s * .045, -.015); mesh('tk', *T_([b, b + V3(.02, s * .025, .02), b + V3(.0, s * .035, .06)], R2(.010, .008, .003), 8, 6), mat('t', hx('#efe6cf'), .3))
    turn(-22); r = q['L'] * .5; H = max(q['z'] + q['hb'], q['hd'][1]) + (.62 if k == 'deer' else .2); return -r - (.9 if base == 'tiger' else .5), max(q['mz'][0], .5) + .35, -.55, H
def turn(yaw, em=None):
    sc = bpy.context.scene; em = bpy.data.objects.new('turn', None); sc.collection.objects.link(em)
    for o in list(sc.collection.objects):
        if o is not em and o.parent is None: o.parent = em
    em.rotation_euler = (0, 0, math.radians(yaw)); return em
def sit():
    """座る猿。子を連れる"""
    rng_(8); scene()
    def one(s, ox, oy):
        o3 = V3(ox, oy, 0); S = lambda *a: V3(*a) * s + o3; h0 = S(.05, 0, .50); m0 = S(.15, 0, .46); P_ = [T_([S(-.08, 0, .05), S(-.06, 0, .18), S(.0, 0, .34), S(.04, 0, .46)], R2(.115 * s, .125 * s, .105 * s, .06 * s), 20, 16), (ball(S(.06, 0, .52), .082 * s)), ball(S(.12, 0, .485), .046 * s)]
        for y in (1, -1): P_ += [T_([S(-.05, y * .08, .10), S(.12, y * .12, .20), S(.13, y * .10, .03), S(.21, y * .10, .015)], R2(.055 * s, .042 * s, .026 * s, .022 * s), 16, 10), T_([S(.02, y * .09, .37), S(.08, y * .13, .27), S(.15, y * .10, .20), S(.17, y * .04, .22)], R2(.040 * s, .034 * s, .026 * s, .022 * s), 16, 10), ball(S(.045, y * .08, .53), .022 * s)]
        def col(p): w = (1 - sm(.045 * s, .066 * s, np.linalg.norm(p - S(.145, 0, .50), axis=1)))[:, None]; c = np.array(hx('#8a7858')) * (1 + .2 * noise(p, 20)[:, None]); return c * (1 - w) + np.array(hx('#a5604f')) * w
        flesh(P_, .009 * s, col, n=int(24000 * s), ln=.05 * s, r=.0018); [mesh('e', *ball(S(.150, y * .022, .515), .009 * s), mat('e', (.01, .006, .004), .2)) for y in (1, -1)]
    one(1, 0, 0); one(.52, .26, -.16); turn(-50); return -.5, .6, -.3, .95
# ---------- 鳥 ----------
def feather_wing(root, span, chord, up, col, s, tip=.35, sweep=.25, fingers=0):
    """つばさ。up: 上げ下げの角"""
    n, m = 46, 10; P_ = []; 
    for i in range(n):
        t = i / (n - 1); a = up * (1 - .45 * t); y = span * (t * math.cos(a)); z = span * (math.sin(up) * t - .10 * t * t * (1 if up > 0 else -1.6)); c = chord * (1 - (1 - tip) * t ** 2.2) * (1 + (.16 * fingers * (abs((t * 9) % 1 - .5) * 2 - .5) * max(0, t - .45) * 2)); x0 = chord * (.32 + .35 * math.sin(t * 2.2) * sweep - sweep * 1.7 * t ** 2.4)
        for j in range(m): u = j / (m - 1); P_.append((root[0] + x0 - c * u, root[1] + s * y, root[2] + z + .05 * chord * math.sin(math.pi * u) - .04 * chord * u))
    o = mesh('wing', P_, [(i * m + j, i * m + j + 1, i * m + m + j + 1, i * m + m + j) for i in range(n - 1) for j in range(m - 1)], mat('fe', attr='col', rough=.7, var=.12, scale=30, stretch=(.3, 3, 1))); T = np.repeat(np.linspace(0, 1, n), m); U = np.tile(np.linspace(0, 1, m), n); c = np.array([col(t, u) for t, u in zip(T, U)]); a = o.data.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[c, np.ones(len(c))].astype(np.float32).ravel()); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .012 * chord * 4; return o
def fly(k, up):
    rng_(3); scene(); W = hx('#f2f0e8'); K = hx('#1a1a1c'); G_ = hx('#9aa2a8'); B_ = hx('#5a3f28'); B2 = hx('#8a6a45')
    if k == 'crane': body = [((-.42, .03), .02), ((-.25, .02), .09), ((0, 0), .13), ((.22, .02), .09), ((.45, .06), .036), ((.75, .09), .030), ((.92, .10), .042), ((1.0, .10), .02)]; sp, ch = 1.12, .42; wc = lambda t, u: K if u > .62 and t < .75 else W; bc = lambda p: np.where((p[:, :1] > .40) & (p[:, :1] < .86), K, W)
    if k == 'gull': body = [((-.24, .0), .02), ((-.14, .0), .05), ((0, 0), .075), ((.13, .01), .055), ((.20, .02), .045), ((.26, .01), .02)]; sp, ch = .62, .20; wc = lambda t, u: K if t > .84 else G_; bc = lambda p: np.where(p[:, :1] > -9, W, W)
    if k == 'hawk': body = [((-.34, .0), .03), ((-.16, .0), .06), ((0, 0), .085), ((.14, .01), .062), ((.21, .02), .05), ((.27, .0), .02)]; sp, ch = .78, .32; wc = lambda t, u: hx('#d8c6a2') if .62 < t < .80 and .2 < u < .7 else K if t > .84 else B_ if u < .55 else B2; bc = lambda p: np.where(p[:, :1] > .12, B2, B_)
    if k == 'duck': body = [((-.26, .0), .02), ((-.14, .0), .07), ((0, 0), .09), ((.14, .01), .06), ((.24, .04), .036), ((.32, .06), .048), ((.38, .055), .022)]; sp, ch = .42, .17; wc = lambda t, u: hx('#2c5a8a') if u > .5 and t < .5 else hx('#7a6a55'); bc = lambda p: np.where(p[:, :1] > .22, hx('#1c4a30'), np.where(p[:, :1] > .10, hx('#5a3020'), hx('#a8a093')))
    flesh([T_([(a[0], 0, a[1]) for a, _ in body], [(r, r * .9) for _, r in body], 34, 14)] + ([tube([(-.36, y, .02), (-.95, y, .0)], .014, 6) for y in (.03, -.03)] if k == 'crane' else []), .009 if k != 'crane' else .012, bc, soft=3)
    e = body[-1][0]; mesh('bk', *tube([(e[0] - .01, 0, e[1]), (e[0] + (.17 if k == 'crane' else .05), 0, e[1] - .012)], [.018, .004], 8), mat('bk', hx('#5a5a40' if k == 'crane' else '#d8a83a'), .4))
    if k == 'crane': mesh('rd', *ball((.93, 0, .135), (.035, .025, .018)), mat('r', hx('#c02a20'), .6))
    if k in ('hawk', 'gull', 'crane', 'duck'):
        t0 = body[0][0][0]; tl = dict(hawk=.26, gull=.13, crane=.14, duck=.08)[k]; tw = dict(hawk=.13, gull=.07, crane=.09, duck=.05)[k]; mesh('tail', [(t0 + .10, -tw * .3, 0), (t0 + .10, tw * .3, 0), (t0 - tl, tw, 0), (t0 - tl * (.75 if k == 'hawk' else 1.05), 0, .01), (t0 - tl, -tw, 0)], [(0, 1, 2, 3), (0, 3, 4)], mat('tl', K if k == 'crane' and 0 else dict(hawk=B_, gull=W, crane=W, duck=K)[k], .7))
    for s in (1, -1): feather_wing((.02, s * body[2][1] * .5, body[2][1] * .45), sp, ch, math.radians(up), wc, s, .4 if k != 'gull' else .22, .25 if k != 'gull' else .55, 1 if k in ('hawk', 'crane') else 0)
    turn(-28); r = sp * 1.25; return -r - .1, r + .2, -r * .9, r * .95
def stand(k, eat=0):
    """地に立つ鳥"""
    rng_(4); scene(); W = hx('#f2f0e8'); K = hx('#17181c')
    A = lambda c: np.array(c)
    if k == 'crane':
        nk = [(.18, 0, .82), (.34, 0, .98), (.30, 0, 1.18), (.36, 0, 1.34), (.44, 0, 1.36)] if not eat else [(.18, 0, .80), (.42, 0, .74), (.52, 0, .46), (.60, 0, .22), (.66, 0, .16)]; e = V3(*nk[-1]); d = norm(e - V3(*nk[-2])); P_ = [T_([(-.36, 0, .70), (-.18, 0, .76), (.04, 0, .80), (.22, 0, .84)], R2((.04, .05), (.12, .14), (.14, .16), (.06, .07)), 24, 16), T_(nk, R2(.065, .036, .032, .034, .042), 26, 10)]; flesh(P_, .012, lambda p: np.where((p[:, :1] < -.24) & (p[:, 2:] < .80), K, np.where((np.linalg.norm(p - V3(*nk[2]), axis=1)[:, None] < .24) & (p[:, :1] > .22), K, W)), soft=4); mesh('bk', *tube([e, e + d * .22], [.022, .004], 8), mat('b', hx('#6a6a4a'), .5)); mesh('rd', *ball(e + V3(-.02, 0, .035), (.035, .03, .016)), mat('r', hx('#c02a20'), .6)); tuft([(-.30, .06, .80), (-.30, -.06, .80)], (-.8, 0, -.35), .24, 700, K, .006, .05, .6)
        for y, x in ((.05, .05), (-.05, -.10)): mesh('lg', *tube([(0, y, .70), (x * .3 - .03, y, .36), (x, y, .01)], .014, 8), mat('l', hx('#2a2a2c'), .6)); mesh('ft', *tube([(x - .04, y, .01), (x + .10, y, .01)], .010, 6), mat('l', hx('#2a2a2c'), .6))
        turn(-20); return -.8, 1.1, -.35, 1.65
    if k == 'pheasant':
        hp = V3(.24, 0, .36) if not eat else V3(.30, 0, .10); P_ = [T_([(-.18, 0, .20), (-.05, 0, .22), (.10, 0, .23), (.17, 0, .26)], R2(.035, .085, .085, .05), 20, 14), T_([(.13, 0, .25), (.20, 0, .29) if not eat else (.24, 0, .20), hp], R2(.052, .034, .036), 14, 10)]
        def col(p): h = np.linalg.norm(p - hp, axis=1)[:, None]; g = A(hx('#1e4a38')) * (1 + .3 * noise(p, 60)[:, None]); g = np.where(p[:, :1] < -.02, A(hx('#6a5a3c')) * (1 + .5 * noise(p, 90)[:, None]), g); g = np.where(h < .10, A(hx('#1c2a5a')), g); return np.where((h < .034) & (p[:, 2:] > hp[2] - .018), A(hx('#c0281c')), g)
        flesh(P_, .007, col, soft=3); mesh('bk', *tube([hp + V3(.025, 0, .0), hp + V3(.065, 0, -.012)], [.012, .003], 8), mat('b', hx('#c9bc98'), .5))
        for i, y in enumerate((-.03, -.012, .012, .03)): mesh('tl', *tube([(-.14, y, .21), (-.40, y * 1.2, .24), (-.72 + abs(y) * 5, y * 1.4, .20)], [(.020, .008), (.014, .006), (.004, .003)], 8), mat('t', hx('#8a7a5a'), .7, [(120, .004, (1, .1, .1))], var=.6, scale=30, stretch=(3, .2, .2)))
        for y, x in ((.03, .03), (-.03, -.03)): mesh('lg', *tube([(0.02, y, .16), (x, y, .0)], .008, 6), mat('l', hx('#7a6a50'), .6))
        turn(-15); return -.85, .5, -.2, .55
    if k == 'magpie':
        hp = V3(.13, 0, .22); flesh([T_([(-.10, 0, .13), (0, 0, .14), (.08, 0, .17), hp], R2(.02, .055, .05, .036), 20, 12)], .006, lambda p: np.where((p[:, 2:] < .145) & (p[:, :1] < .09), W, K), soft=3); mesh('bk', *tube([hp + V3(.02, 0, 0), hp + V3(.065, 0, -.006)], [.011, .003], 8), mat('b', K, .4)); mesh('tl', *tube([(-.06, 0, .13), (-.32, 0, .16)], [(.024, .008), (.020, .005)], 8), mat('t', hx('#12304a'), .35))
        for s in (1, -1): mesh('w', *ball((-.02, s * .05, .15), (.085, .012, .034)), mat('w', hx('#142a44'), .4)); mesh('ws', *ball((.03, s * .056, .165), (.036, .010, .020)), mat('w', W, .6)); mesh('lg', *tube([(.0, s * .02, .10), (.0, s * .02, 0)], .005, 6), mat('l', K, .6))
        turn(-15); return -.42, .3, -.12, .36
def swim():
    """水に浮く鴨。水より下は隠す"""
    scene(); rng_(6)
    for x, y, f in ((0, 0, 0), (-.62, .45, 1), (-.75, -.42, 0), (.1, -.75, 1)):
        o = V3(x, y, 0); hp = o + V3(.21, 0, .20); flesh([T_([o + V3(-.26, 0, .10), o + V3(-.12, 0, .06), o + V3(.05, 0, .05), o + V3(.17, 0, .08)], R2(.02, .085, .095, .055), 20, 14), T_([o + V3(.13, 0, .08), o + V3(.18, 0, .15), hp], R2(.045, .030, .042), 12, 10)], .009, (lambda p: np.array(hx('#7a5f42')) * (1 + .4 * noise(p, 60)[:, None])) if f else (lambda p, hp=hp, o=o: np.where(p[:, 2:] > .125, np.array(hx('#1c5236')), np.where(p[:, :1] - o[0] > .08, np.array(hx('#5a3020')), np.where(p[:, :1] - o[0] < -.2, np.array(hx('#17181c')), np.array(hx('#b0a898')))))), soft=3); mesh('bk', *tube([hp + V3(.03, 0, -.005), hp + V3(.095, 0, -.018)], [(.018, .010), (.020, .005)], 8), mat('b', hx('#cfa33c'), .4))
    sea(); turn(-15); return -1.2, .6, -.7, .75
def sea(): w = mesh('sea', [(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [(0, 1, 2, 3)]); w.is_holdout = True
def dolphin(i):
    """波間に跳ねるいるか。0 出る 1 跳ぶ 2 入る"""
    rng_(7); scene(); pit, z = ((52, .10), (4, .95), (-48, .25))[i]; g = lambda x: -.16 * x * x; c = [(-1.0, .035, .05), (-.8, .07, .09), (-.4, .17, .20), (.1, .22, .25), (.5, .19, .22), (.78, .13, .14), (.90, .06, .055), (1.06, .028, .025)]; ca, sa = math.cos(math.radians(pit)), math.sin(math.radians(pit))
    P_ = [T_([(x, 0, g(x)) for x, _, _ in c], [(a, b) for _, a, b in c], 40, 18), T_([(.05, 0, .16), (-.10, 0, .36), (-.22, 0, .44)], R2((.03, .13), (.02, .08), (.01, .02)), 12, 10)]
    for s in (1, -1): P_ += [T_([(.45, s * .15, -.12), (.33, s * .32, -.24), (.20, s * .42, -.30)], R2((.03, .08), (.02, .06), (.01, .02)), 10, 8), T_([(-.98, 0, g(-1)), (-1.12, s * .16, g(-1.1)), (-1.24, s * .30, g(-1.2))], R2((.07, .03), (.06, .018), (.02, .008)), 10, 8)]
    o = flesh(P_, .02, lambda p: (lambda w: np.array(hx('#4a5a66')) * w + np.array(hx('#dfe3e2')) * (1 - w))(sm(-.17, .02, p[:, 2] + .16 * p[:, 0] ** 2)[:, None]), rough=.18); o.rotation_euler = (0, -math.radians(pit), 0); o.location.z = z; bpy.context.view_layer.update()
    x = (1.0 if i == 0 else -1.0) * .1
    if i != 1:
        n = 260; a = rng.uniform(0, 6.28, n); r = rng.uniform(.2, .5, n); h = np.abs(rng.normal(0, .13, n)); S = np.stack([V3(x, 0, 0) + np.c_[np.cos(a) * r, np.sin(a) * r, h * 0 + .0], V3(x, 0, 0) + np.c_[np.cos(a) * r * 1.4, np.sin(a) * r * 1.4, h], V3(x, 0, 0) + np.c_[np.cos(a) * r * 1.7, np.sin(a) * r * 1.7, h * .7]], 1); strands(S, .008, mat('sp', (.92, .96, 1), .3), .6)
    turn(-14); w = sea(); return -1.6, 1.6, -.8, 2.3
def mk(f, px, sh=True): return f, px, sh
A = {}
for k, px in (('horse', 42), ('bay', 42), ('cow', 42), ('cow2', 42), ('deer', 54), ('doe', 54), ('boar', 54), ('tiger', 46), ('dog', 72), ('ape', 84)):
    for p in ('ab' if k in ('tiger', 'ape') else 'gab'): A[f'a_{k}_{p}'] = mk(lambda k=k, p=p: beast(k, p), px)
A['a_ape_s'] = mk(sit, 84)
for k, px in (('crane', 40), ('gull', 54), ('hawk', 50), ('duck', 64)):
    for p, u in (('u', 38), ('m', 6), ('d', -28)): A[f'a_{k}f_{p}'] = mk(lambda k=k, u=u: fly(k, u), px, False)
A['a_crane_s'] = mk(lambda: stand('crane'), 50); A['a_crane_g'] = mk(lambda: stand('crane', 1), 50); A['a_pheasant_s'] = mk(lambda: stand('pheasant'), 88); A['a_pheasant_g'] = mk(lambda: stand('pheasant', 1), 88); A['a_magpie_s'] = mk(lambda: stand('magpie'), 110); A['a_duck_s'] = mk(swim, 56, False)
for i in range(3): A[f'a_dolphin_{i}'] = mk(lambda i=i: dolphin(i), 36, False)
if __name__ == '__main__':
    import time, traceback
    for k in [x for x in sys.argv[1:] if x[0] != '-'] or list(A):
        t = time.time()
        try: f, px, sh = A[k]; shoot(k, *f(), px, smp=24 if QUICK else 96, shadow=sh); print('DONE', k, round(time.time() - t, 1), flush=True)
        except Exception: traceback.print_exc(); print('FAIL', k, flush=True)

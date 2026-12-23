"""Собирает маску Sleep-Shift и запекает свет в текстуры → models/mask.glb.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/build-mask.py -- draft    # быстрые рендеры, без запекания
  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/build-mask.py -- bake     # модель models/mask.glb
  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/build-mask.py -- refs     # картинки-референсы для роликов

Система координат как в mask.js: y вверх, лицо смотрит в +z, θ = 0 — лицо, ±π/2 — уши, π — затылок.
Папка для рендеров: переменная OUT, по умолчанию models/ref.
"""
import bpy, math, os, sys
import numpy as np
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODE = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'draft'
OUT = os.environ.get('OUT', os.path.join(ROOT, 'models', 'ref'))
os.makedirs(OUT, exist_ok=True)
PI, TAU = math.pi, math.tau
RX, RZ = 0.95, 1.08
rng = np.random.default_rng(7)

gauss = lambda x, c, w: np.exp(-(((x - c) / w) ** 2))
def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
wrap = lambda th: np.abs((np.asarray(th, float) + PI) % TAU - PI)

# ---------- Крой: силуэт ленты ----------
def shape(th):
    t = wrap(th); st = sstep(1.98, 2.62, t)
    H = 0.96 - 0.12 * gauss(t, 0.98, 0.26) + 0.17 * gauss(t, 1.62, 0.40)
    H = H * (1 - st) + 0.44 * st
    yc = 0.05 * np.maximum(0, np.cos(t)) ** 2 - 0.10 * gauss(t, 1.62, 0.46) * (1 - st)
    notch = 0.36 * gauss(t, 0, 0.19)
    dip = 0.05 * gauss(t, 0, 0.30)
    T = 0.125 * (1 - st) + 0.03 * st
    return yc - H / 2 + notch, yc + H / 2 - dip, T, st

EYE = (0.44, 0.075, 0.33, 0.265)   # центр θ, y, полуоси
EAR = (1.62, -0.085, 0.40, 0.40)
def ell(t, y, e):                  # приблизительное расстояние до эллипса, внутри < 0
    k = np.sqrt(((t - e[0]) / e[2]) ** 2 + ((y - e[1]) / e[3]) ** 2)
    return (k - 1) * min(e[2], e[3])
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
groove = lambda d, w: np.exp(-(d / w) ** 2)

def fields(th, v):
    t = wrap(th); yb, yt, T, st = shape(th)
    y = yb + (yt - yb) * v
    de, da = ell(t, y, EYE), ell(t, y, EAR)
    return t, y, T, st, de, da, smin(de, da, 0.22)

SIG_T, SIG_Y = 1.04, 0.13          # сигнальная точка у виска
def outer_disp(th, v):
    t, y, T, st, de, da, dm = fields(th, v)
    edge = np.clip(1 - np.abs(2 * v - 1) ** 2.7, 0, 1) ** 0.5
    d = T * edge
    d += 0.085 * (1 - sstep(-0.24, 0.03, de)) * edge                 # чашки
    d += 0.075 * (1 - sstep(-0.16, 0.02, da)) * edge                 # подушка у уха
    d -= 0.030 * (1 - sstep(-0.30, -0.10, da)) * edge                # мягкая впадина в центре
    d -= 0.017 * groove(de - 0.012, 0.012) + 0.022 * groove(da - 0.010, 0.013)   # плоские швы
    soft = (1 - st) * edge
    for i, o in enumerate((0.075, 0.115, 0.155)):                    # тиснёные линии повторяют чашку и ухо
        d -= 0.0065 * groove(dm - o, 0.0065) * soft * sstep(0.02, 0.10, de) * sstep(0.02, 0.08, da)
    # складки у швов
    ang = np.arctan2(y - EAR[1], t - EAR[0])
    d += 0.0030 * np.sin(ang * 34 + 2 * np.sin(ang * 5)) * groove(da + 0.045, 0.035) * soft
    ang = np.arctan2(y - EYE[1], t - EYE[0])
    d += 0.0012 * np.sin(ang * 26 + 2 * np.sin(ang * 3)) * groove(de + 0.045, 0.035) * soft
    # сигнал утоплен в ткань
    r = np.hypot(t - SIG_T, y - SIG_Y)
    d += (0.010 * groove(r - 0.062, 0.014) - 0.016 * (1 - sstep(0.03, 0.055, r))) * (1 - st)
    # гладкая зона под нашивку
    q = np.maximum(np.abs(t - 2.27) - 0.10, np.abs(y - 0.0) - 0.085)
    d -= 0.006 * groove(q, 0.007)
    return d

def base(th, v):
    yb, yt, T, st = shape(th)
    cur = 1 - 0.06 * (2 * v - 1) ** 2 * (1 - 0.7 * st)
    return np.sin(th) * RX * cur, yb + (yt - yb) * v, np.cos(th) * RZ * cur

def surf(th, v, off=0.0, inner=False):
    th, v = np.broadcast_arrays(np.asarray(th, float), np.asarray(v, float))
    x, y, z = base(th, v)
    nx, nz = np.sin(th), np.cos(th)
    if inner:
        t, yy, T, st, de, da, dm = fields(th, v)
        edge = np.clip(1 - np.abs(2 * v - 1) ** 2.4, 0, 1) ** 0.5
        d = -0.055 * edge * (1 - st) - 0.008 * edge * st
        d += 0.085 * (1 - sstep(-0.20, 0.0, de)) * edge + 0.06 * (1 - sstep(-0.22, -0.02, da)) * edge
        d += 0.012 * groove(de - 0.01, 0.014) + 0.012 * groove(da - 0.01, 0.014)
        d += 0.006 * groove((yy * 7.0) % 1 - 0.5, 0.10) * sstep(0.05, 0.1, np.minimum(de, da)) * edge
    else:
        d = outer_disp(th, v)
    d = d + off
    return x + nx * d, y, z + nz * d

# ---------- Сцена ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = True
    sc.cycles.device = 'GPU'
except Exception as e: print('GPU нет, считаю на процессоре', e)
sc.view_settings.view_transform = 'Standard'
sc.cycles.use_denoising = True

def mesh(name, X, Y, Z, uv=None, closed_u=False):
    n, m = X.shape
    co = np.stack([X, -Z, Y], -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij')
    a = (i * m + j).ravel(); b = a + m
    f = np.stack([a, b, b + 1, a + 1], -1)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel())
    me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4))
    me.update(calc_edges=True)
    if uv is not None:
        U = np.stack(uv, -1).reshape(-1, 2)[f.ravel()]
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', U.ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.validate(); me.update()
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    return ob

def band(name, U, V, inner):
    u, v = np.meshgrid(np.linspace(0, 1, U + 1), np.linspace(0, 1, V + 1), indexing='ij')
    X, Y, Z = surf((u - 0.5) * TAU, v, inner=inner)
    ob = mesh(name, X, Y, Z, (u, v))
    if inner: ob.data.flip_normals()   # подкладка смотрит на лицо, иначе запечётся чёрной
    return ob

# ---------- Ткань: цвет и рельеф нитей считаются прямо в пикселях развёртки ----------
def image(name, arr, colorspace):
    h, w = arr.shape[:2]
    if arr.ndim == 2: arr = np.repeat(arr[..., None], 3, -1)
    im = bpy.data.images.new(name, w, h, alpha=False, float_buffer=colorspace == 'Non-Color')
    im.colorspace_settings.name = colorspace
    im.pixels.foreach_set(np.concatenate([arr, np.ones((h, w, 1))], -1).astype(np.float32).ravel()); im.pack()
    return im

def knit(a, y, p):                 # трикотажная петля «V»
    s, r = a / p, y / (p * 0.8)
    k = np.abs((s % 1) - 0.5) * 2
    return np.clip(np.sin((r + k * 0.55) * TAU) * 0.5 + 0.5, 0, 1) * (1 - 0.75 * np.abs(k - 0.5) * 2 * 0.6)

def cloth(W, Hh, inner):
    u, v = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(Hh) + 0.5) / Hh)
    th = (u - 0.5) * TAU
    t, y, T, st, de, da, dm = fields(th, v)
    a = th * 1.08
    fine = knit(a, y, 0.0125)
    rib = np.clip(np.sin(a / 0.034 * TAU) * 0.5 + 0.5, 0, 1) ** 0.7 * (0.75 + 0.25 * np.sin(y / 0.011 * TAU))
    mesh3d = np.clip(np.sin((a + y) / 0.034 * TAU) * np.sin((a - y) / 0.034 * TAU) * 1.6 + 0.35, 0, 1)
    ear = 1 - sstep(-0.035, -0.02, da); eye = 1 - sstep(-0.01, 0.004, de)
    q = np.maximum(np.abs(t - 2.27) - 0.10, np.abs(y) - 0.085); patch = 1 - sstep(-0.006, 0.0, q)
    strap = st * (1 - patch)
    h = fine * 0.8
    h = h * (1 - ear) + mesh3d * 1.9 * ear
    h = h * (1 - strap) + rib * 2.0 * strap
    h = h * (1 - 0.85 * patch)
    if inner:
        h = knit(a, y, 0.02) * 0.6
        col = np.array([0.30, 0.305, 0.305]) * (1 + 0.10 * (h[..., None] - 0.4))
        return col, h
    g = np.full_like(u, 0.040)                       # основной графит
    g = g * (1 - eye) + 0.030 * eye                  # чашки темнее и ровнее
    g = g * (1 - ear) + 0.058 * ear                  # вязка у уха светлее
    g = g * (1 - strap) + 0.034 * strap
    g = g * (1 - patch) + 0.075 * patch
    g *= 0.72 + 0.50 * np.clip(h, 0, 1.6) / 1.2
    lines = sum(groove(dm - o, 0.0055) for o in (0.075, 0.115, 0.155))
    g += 0.022 * np.clip(lines, 0, 1) * (1 - st) * sstep(0.02, 0.10, de) * sstep(0.02, 0.08, da)
    g *= 1 + 0.05 * rng.standard_normal(g.shape)
    return g[..., None] * np.array([0.99, 1.0, 1.0]), h

def material(name, color=None, img=None, bump=None, dist=0.004, rough=1.0, emit=None, noise=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bs = nt.nodes['Principled BSDF']
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Specular IOR Level'].default_value = 0.15
    if color: bs.inputs['Base Color'].default_value = (*color, 1)
    if emit: bs.inputs['Emission Color'].default_value = (*emit, 1); bs.inputs['Emission Strength'].default_value = 1
    if img:
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; nt.links.new(n.outputs[0], bs.inputs['Base Color'])
    if bump or noise:
        b = nt.nodes.new('ShaderNodeBump'); b.inputs['Distance'].default_value = dist; b.inputs['Strength'].default_value = 0.8
        if bump: n = nt.nodes.new('ShaderNodeTexImage'); n.image = bump
        else:
            n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = noise; n.inputs['Detail'].default_value = 6
        nt.links.new(n.outputs[0], b.inputs['Height']); nt.links.new(b.outputs[0], bs.inputs['Normal'])
    return m

hi = MODE != 'draft'
outer = band('outer', 2000 if hi else 1300, 380 if hi else 260, False)
inner = band('inner', 700, 150, True)
c, h = cloth(4096, 1024, False)
outer.data.materials.append(material('fabric', img=image('c_out', c, 'sRGB') if False else image('c_out', c, 'Non-Color'), bump=image('h_out', h, 'Non-Color'), dist=0.0045))
c, h = cloth(2048, 512, True)
inner.data.materials.append(material('lining', img=image('c_in', c, 'Non-Color'), bump=image('h_in', h, 'Non-Color'), dist=0.004))

# ---------- Детали ----------
def tube(name, P, r, seg=10, closed=True):
    P = np.asarray(P); n = len(P)
    tan = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    if not closed: tan[0] = P[1] - P[0]; tan[-1] = P[-1] - P[-2]
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    out = np.stack([P[:, 0], np.zeros(n), P[:, 2]], -1); out /= np.linalg.norm(out, axis=1, keepdims=True)
    out -= (out * tan).sum(1, keepdims=True) * tan; out /= np.linalg.norm(out, axis=1, keepdims=True)
    bi = np.cross(tan, out); ang = np.linspace(0, TAU, seg + 1)
    r = np.broadcast_to(r, (n,))
    G = P[:, None] + r[:, None, None] * (np.cos(ang)[None, :, None] * out[:, None] + np.sin(ang)[None, :, None] * bi[:, None])
    if closed: G = np.concatenate([G, G[:1]])
    return mesh(name, G[..., 0], G[..., 1], G[..., 2])

ths = np.linspace(-PI, PI, 361)[:-1]
parts = []
trim = material('trim', color=(0.014, 0.0145, 0.0145), noise=260, dist=0.002)
for k, vv in enumerate((0.004, 0.996)):              # кант по краям
    P = np.stack(surf(ths, np.full_like(ths, vv)), -1); st = shape(ths)[3]
    o = tube(f'edge{k}', P, 0.022 * (1 - st) + 0.011 * st, 8); o.data.materials.append(trim); parts.append(o)

def on(t, y, off=0.0):             # точка на поверхности по углу и высоте
    yb, yt, _, _ = shape(t); return np.stack(surf(t, (y - yb) / (yt - yb), off), -1)

# тонкий светлый кант вокруг подушек у ушей
piping = material('piping', color=(0.20, 0.205, 0.205), noise=300, dist=0.0015)
a = np.linspace(0, TAU, 161)[:-1]
for s in (1, -1):
    P = on(s * (EAR[0] + (EAR[2] + 0.010) * np.cos(a)), EAR[1] + (EAR[3] + 0.010) * np.sin(a), 0.004)
    o = tube(f'pipe{s}', P, 0.0062, 6); o.data.materials.append(piping); parts.append(o)

# сигнал: диск и кольцо
signal = []
sig_m = material('signal', color=(0, 0, 0), emit=(0.905, 0.012, 0.006))
for s in (1, -1):
    rr, aa = np.meshgrid(np.linspace(0, 0.036, 8), np.linspace(0, TAU, 49), indexing='ij')
    P = on(s * (SIG_T + rr * np.cos(aa) * 0.95), SIG_Y + rr * np.sin(aa), 0.0)
    dome = 0.006 * (1 - (rr / 0.036) ** 2) + 0.004
    P[..., 0] += dome * s * math.sin(SIG_T); P[..., 2] += dome * math.cos(SIG_T)
    o = mesh(f'signal{s}', P[..., 0], P[..., 1], P[..., 2]); o.data.materials.append(sig_m); signal.append(o)
    P = on(s * (SIG_T + 0.050 * np.cos(a)), SIG_Y + 0.052 * np.sin(a), 0.004)
    o = tube(f'ring{s}', P, 0.007, 6); o.data.materials.append(trim); parts.append(o)

# ремешок внахлёст: закруглённый конец, ворс, тканевый язычок
def strip(name, t0, t1, half, off, thick, round_end, lift=0.0, mat=None):
    s, w = np.meshgrid(np.linspace(0, 1, 90), np.linspace(-1, 1, 21), indexing='ij')
    L = (t1 - t0) * RZ; dend = (1 - s) * L
    hw = np.where(dend < round_end, half - round_end + np.sqrt(np.clip(round_end ** 2 - (round_end - dend) ** 2, 1e-8, None)), half)
    th = t0 + (t1 - t0) * s; y = w * hw
    x0, _, z0 = surf(th, 0.5); o = off + lift * s ** 6 - 0.4 * thick * np.abs(w) ** 8
    X, Z = x0 + np.sin(th) * o, z0 + np.cos(th) * o
    ob = mesh(name, X, y, Z)
    m = ob.modifiers.new('s', 'SOLIDIFY'); m.thickness = thick; m.offset = 0
    m = ob.modifiers.new('b', 'BEVEL'); m.width = thick * 0.35; m.segments = 2; m.limit_method = 'ANGLE'
    ob.data.materials.append(mat); parts.append(ob); return ob
velcro = material('velcro', color=(0.022, 0.023, 0.023), noise=150, dist=0.016)
webbing = material('strap', color=(0.050, 0.051, 0.051), noise=220, dist=0.003)
tab_m = material('tab', color=(0.50, 0.51, 0.51), noise=240, dist=0.003)
strip('velcro', PI - 0.46, PI + 0.40, 0.175, 0.016, 0.014, 0.02, mat=velcro)
strip('overlap', PI - 0.62, PI + 0.17, 0.155, 0.040, 0.024, 0.11, 0.010, webbing)
strip('tab', PI + 0.03, PI + 0.33, 0.070, 0.058, 0.014, 0.05, 0.050, tab_m)
for w in (-0.128, 0.128):                            # строчка на ремешке
    for k in range(26):
        t0 = PI - 0.58 + k * 0.026
        q = np.linspace(t0, t0 + 0.015, 3); x, _, z = surf(q, 0.5)
        o = tube('st', np.stack([x + np.sin(q) * 0.054, np.full(3, w), z + np.cos(q) * 0.054], -1), 0.0028, 5, closed=False)
        o.data.materials.append(piping); parts.append(o)

# ---------- Студия ----------
def look(ob, target): ob.rotation_euler = (Vector(target) - ob.location).to_track_quat('-Z', 'Y').to_euler()
def area(loc, size, power):        # loc в координатах three
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.size = size; l.shape = 'DISK'
    o = bpy.data.objects.new('a', l); o.location = (loc[0], -loc[2], loc[1]); sc.collection.objects.link(o); look(o, (0, 0, 0))
area((-3.2, 4.2, 3.4), 1.7, 760)   # основной сверху слева
area((4.2, 1.6, 1.4), 1.2, 230)    # сбоку, вытаскивает рельеф
area((0.5, 3.2, -4.4), 2.0, 420)   # сзади
area((-4.4, 0.4, -1.2), 1.4, 170)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
nt = w.node_tree; bg = nt.nodes['Background']
tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); mr = nt.nodes.new('ShaderNodeMapRange')
mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 1; mr.inputs[3].default_value = 0.22; mr.inputs[4].default_value = 0.85
nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs[2], mr.inputs[0]); nt.links.new(mr.outputs[0], bg.inputs['Color'])

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
def shot(name, az, y, d, w=1200, hgt=900, fov=42, samples=48):
    cam.location = (math.sin(az) * d, -math.cos(az) * d, y); look(cam, (0, 0, 0))
    cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(fov)
    sc.render.resolution_x, sc.render.resolution_y, sc.cycles.samples = w, hgt, samples
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)

if MODE == 'draft':
    for n, *a in (('hero', 0.5, 0.5, 3.6), ('side', 1.4, 0.3, 3.4), ('back', 2.75, 0.7, 3.4)):
        shot(n, *a, w=840, hgt=560, samples=16)
    sys.exit()

# ---------- Референсы для роликов: белый фон, крупно ----------
if MODE in ('refs', 'final'):
  for n, *a in (('mask-front', 0.0, 0.15, 3.4), ('mask-three-quarter', 0.6, 0.45, 3.4), ('mask-side', 1.4, 0.25, 3.4), ('mask-back', 2.75, 0.7, 3.4)):
    shot(n, *a, w=1600, hgt=1200, samples=64)
if MODE == 'refs': sys.exit()

# ---------- Запекание ----------
def bake(ob, im=None, samples=64):    # с картинкой — в текстуру, без неё — в цвет вершин
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    if im:
        for m in ob.data.materials:
            n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
    else: ob.data.color_attributes.active_color = ob.data.color_attributes.new('light', 'FLOAT_COLOR', 'POINT')
    sc.cycles.samples = samples
    b = sc.render.bake; b.use_pass_direct = b.use_pass_indirect = b.use_pass_color = True; b.margin = 8
    b.target = 'IMAGE_TEXTURES' if im else 'VERTEX_COLORS'
    bpy.ops.object.bake(type='DIFFUSE')
    if im: im.pack()
    return im
def sheet(name, w, h):
    im = bpy.data.images.new(name, w, h, alpha=False); im.colorspace_settings.name = 'sRGB'; return im

bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); details = parts[0]; details.name = 'details'
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
i_out, i_in = bake(outer, sheet('b_out', 4096, 1024)), bake(inner, sheet('b_in', 2048, 512))
bake(details, samples=256)

# ---------- Лёгкие сетки с запечённым светом ----------
def flat(name, im):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im
    m.node_tree.links.new(n.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); return m
lo_out, lo_in = band('mask_outer', 400, 84, False), band('mask_inner', 220, 40, True)
lo_out.data.materials.append(flat('outer', i_out)); lo_in.data.materials.append(flat('inner', i_in))
details.data.materials.clear(); details.data.materials.append(bpy.data.materials.new('details')); details.name = 'mask_details'
for p in details.data.polygons: p.material_index = 0
bpy.ops.object.select_all(action='DESELECT')
for o in signal: o.select_set(True)
bpy.context.view_layer.objects.active = signal[0]; bpy.ops.object.join(); signal[0].name = 'mask_signal'

def empty(name, P):
    o = bpy.data.objects.new(name, None); P = np.ravel(P); o.location = (P[0], -P[2], P[1]); sc.collection.objects.link(o); return o
x, _, z = surf(np.array([PI + 0.18]), 0.5)
marks = [empty('temple', on(np.array([SIG_T]), np.array([SIG_Y]), 0.01)), empty('ear', on(np.array([-EAR[0]]), np.array([EAR[1]]))),
         empty('eyes', on(np.array([EYE[0]]), np.array([EYE[1]]))), empty('window', on(np.array([0.50]), np.array([0.06]))),
         empty('clasp', [x[0] * 1.07, 0, z[0] * 1.07])]
bpy.ops.object.select_all(action='DESELECT')
for o in (lo_out, lo_in, details, signal[0], *marks): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'models', 'mask.glb'), export_format='GLB', use_selection=True,
                          export_image_format='WEBP', export_image_quality=86, export_normals=False, export_tangents=False,
                          export_vertex_color='ACTIVE')
print('ГОТОВО', os.path.getsize(os.path.join(ROOT, 'models', 'mask.glb')) / 1e6, 'МБ')

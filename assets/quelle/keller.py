# Kellerszene für die Startseite. Aufruf:
# blender -b --factory-startup -P assets/quelle/keller.py -- ausgabe.png [breite] [samples]
import bpy, bmesh, math, random, sys
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]
OUT, W, S = A[0], int(A[1]) if len(A) > 1 else 800, int(A[2]) if len(A) > 2 else 48
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def lin(h):
    v = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v] + [1]
def mat(col, rough=.6, emit=0, coat=0, metal=0):
    k = f'{col}{rough}{emit}{coat}{metal}'
    if k in bpy.data.materials: return bpy.data.materials[k]
    m = bpy.data.materials.new(k); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat
    if emit: b.inputs['Emission Color'].default_value = lin(col); b.inputs['Emission Strength'].default_value = emit
    return m
def add(o, m, smooth=True):
    o.data.materials.append(m)
    if smooth: o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o
def box(p, s, m, bevel=.02, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p, rotation=rot); o = bpy.context.object
    o.scale = s; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 5
    return add(o, m)
def ball(p, r, m, s=(1, 1, 1), parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=p); o = bpy.context.object
    o.scale = s; o.parent = parent; return add(o, m)
def lathe(prof, m, p=(0, 0, 0), parent=None, n=72):
    me = bpy.data.meshes.new('l'); bm = bmesh.new(); rings = []
    for r, z in prof: rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('l', me); sc.collection.objects.link(o)
    o.location = p; o.parent = parent; return add(o, m)
def tube(pts, r, m, parent=None):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 6; c.use_fill_caps = True
    s = c.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = 4
    for q, v in zip(s.points, pts): q.co = (*v, 1)
    o = bpy.data.objects.new('t', c); sc.collection.objects.link(o); o.parent = parent; c.materials.append(m); return o

INK = mat('#1b1a24', .35)
# Raum
box((0, 3.1, 2), (16, .2, 6), mat('#2a6a70', .9), .001)
box((0, 2.96, .55), (16, .1, 1.1), mat('#5d3520', .55), .01)
for i in range(33): box((-8 + i * .5, 2.9, .55), (.025, .04, 1.06), mat('#3a2013', .7), .008)
box((0, 2.9, 1.13), (16, .16, .08), mat('#8a5230', .4), .02)
for i in range(26):
    box((0, -4.6 + i * .3, -.05), (18, .292, .1), mat(random.choice(['#5b3823', '#643e27', '#52321f', '#6d452c']), .42), .008)
# Teppich
for r, c, z in ((2.75, '#c93422', .012), (2.5, '#fff6e3', .018), (2.36, '#1b4d52', .024), (1.7, '#ffcf5a', .03), (1.6, '#1b4d52', .036)):
    lathe([(0, 0), (r, 0), (r, z), (0, z)], mat(c, 1), (1.75, .1, 0))
# Sofa
so, so2 = mat('#e4572e', .85), mat('#ee6a40', .85)
box((1.9, 2.25, .42), (4.1, 1.1, .5), so, .1); box((1.9, 2.68, .98), (4.1, .36, 1.0), so, .16)
for x in (-.3, 4.1): box((x, 2.2, .66), (.42, 1.25, .8), so, .18)
for x in (.62, 1.9, 3.18): box((x, 2.08, .72), (1.24, .95, .3), so2, .12); box((x, 2.44, 1.12), (1.22, .3, .72), so2, .13, (-.16, 0, 0))
box((.35, 2.02, 1.08), (.62, .24, .58), mat('#ffcf5a', .9), .12, (-.3, .25, .2)); box((3.6, 2.02, 1.08), (.6, .24, .56), mat('#1b4d52', .9), .12, (-.3, -.3, -.2))
# Regal mit Spielkartons
box((2.2, 2.82, 2.36), (3.0, .42, .07), mat('#8a5230', .4), .015)
x = .85
for w, h, c in ((.5, .16, '#c93422'), (.14, .52, '#ffcf5a'), (.16, .6, '#2262c9'), (.13, .5, '#fff6e3'), (.18, .56, '#12805a'), (.6, .15, '#7b3fa8'), (.15, .54, '#e4572e'), (.17, .62, '#1b4d52'), (.14, .48, '#ffcf5a')):
    box((x + w / 2, 2.8, 2.4 + h / 2), (w, .32, h), mat(c, .6), .012)
    if w >= .5: box((x + w / 2 + .02, 2.8, 2.4 + h + .07), (w * .86, .3, .13), mat('#ffcf5a' if c == '#c93422' else '#fff6e3', .6), .012)
    x += w + .035
# Dartscheibe
for r, c, y in ((.42, '#1b1a24', 2.95), (.36, '#fff6e3', 2.935), (.27, '#c93422', 2.92), (.18, '#fff6e3', 2.905), (.09, '#12805a', 2.89)):
    o = lathe([(0, 0), (r, 0), (r, .06), (0, .06)], mat(c, .8), (-.55, y, 2.35)); o.rotation_euler = (math.pi / 2, 0, 0)
# Lichterkette
for a, b, z in ((-6.2, -1.9, 3.35), (-1.9, 2.3, 3.4), (2.3, 6.4, 3.35)):
    P = [(a + (b - a) * t / 14, 2.8, z - .42 * (1 - (2 * t / 14 - 1) ** 2)) for t in range(15)]
    tube(P, .011, INK)
    for q in P[1:-1:2]:
        box((q[0], q[1], q[2] - .05), (.05, .05, .07), INK, .01); ball((q[0], q[1], q[2] - .14), .06, mat('#ffb040', .3, 4), (1, 1, 1.25))
# Stehlampe
lathe([(0, 0), (.26, 0), (.26, .04), (.03, .07), (.022, 2.2), (0, 2.2)], mat('#1b1a24', .3, metal=.6), (4.72, 2.25, 0))
lathe([(.4, 0), (.26, .5)], mat('#ffc870', .8, 1.6), (4.72, 2.25, 1.95))
# Tisch
T = Vector((1.75, .05, .82))
lathe([(0, 0), (1.42, 0), (1.5, .04), (1.5, .09), (1.45, .12), (0, .12)], mat('#8a5230', .32, coat=.4), T - Vector((0, 0, .12)))
lathe([(0, .121), (1.18, .121), (1.18, .127), (0, .127)], mat('#12805a', 1), T - Vector((0, 0, .12)))
lathe([(.55, 0), (.5, .06), (.12, .14), (.1, .7)], mat('#5d3520', .5), (T.x, T.y, 0))
top = T.z + .007

def pawn(x, y, s, col, hat, mouth='smile', turn=0, look=(0, 0), top_col=None):
    e = bpy.data.objects.new('p', None); sc.collection.objects.link(e); e.location = (x, y, top); e.scale = (s,) * 3; e.rotation_euler = (0, 0, turn)
    m = mat(col, .28, coat=.6)
    body = [(0, 0), (.33, 0), (.35, .03), (.35, .08), (.32, .12), (.27, .22), (.2, .42), (.15, .6), (.13, .72), (.17, .75), (.17, .79), (.1, .82), (0, .82)]
    lathe(body, m, parent=e)
    if top_col: lathe([(.33, .1), (.285, .22), (.215, .42), (.165, .6), (.15, .69)], mat(top_col, .9), parent=e)
    H = .98; ball((0, 0, H), .235, m, parent=e)
    for sx in (-1, 1):
        ball((sx * .088, -.19, H + .03), .066, mat('#ffffff', .15, coat=1), (1, .55, 1.1), e)
        ball((sx * .088 + look[0] * .02, -.224, H + .03 + look[1] * .02), .033, INK, (1, .5, 1), e)
    if mouth == 'open': ball((0, -.215, H - .095), .042, INK, (1, .4, 1.1), e)
    else:
        w, d = (.075, .035) if mouth == 'smile' else (.055, 0)
        tube([(t * w, -.232 + .02 * abs(t), H - .085 - d * (1 - t * t)) for t in (-1, -.5, 0, .5, 1)], .009, INK, e)
    if hat == 'zylinder':
        lathe([(0, 0), (.3, 0), (.3, .025), (.185, .03), (.17, .33), (0, .335)], INK, (0, .02, H + .15), e); lathe([(.187, .035), (.183, .1)], mat('#c93422', .6), (0, .02, H + .15), e)
    if hat == 'party':
        lathe([(.17, 0), (.0, .42)], mat('#ffcf5a', .6), (0, 0, H + .16), e); lathe([(.128, .1), (.108, .15)], mat('#2262c9', .6), (0, 0, H + .163), e); ball((0, 0, H + .58), .045, mat('#c93422', .9), parent=e)
    if hat == 'muetze':
        q = mat('#fff6e3', 1); lathe([(.242, 0), (.255, .04), (.242, .09)], mat('#c93422', 1), (0, 0, H + .07), e)
        lathe([(.236, .08), (.21, .17), (.13, .245), (0, .27)], q, (0, 0, H + .07), e); ball((0, 0, H + .37), .06, mat('#c93422', 1), parent=e)
    if hat == 'cap':
        q = mat('#2262c9', .8); lathe([(.243, 0), (.235, .08), (.17, .17), (0, .205)], q, (0, 0, H + .07), e)
        o = lathe([(0, 0), (.2, 0), (.2, .02), (0, .02)], q, (.03, -.24, H + .085), e); o.scale = (1, .85, 1); o.rotation_euler = (.12, 0, 0)
    if hat == 'krone':
        g = mat('#ffc53a', .22, metal=1); lathe([(.185, 0), (.2, .1), (.19, .1), (.175, 0)], g, (0, 0, H + .16), e)
        for i in range(7):
            a = 2 * math.pi * i / 7; c = lathe([(.055, 0), (0, .13)], g, (.19 * math.cos(a), .19 * math.sin(a), H + .245), e, 16); ball((.19 * math.cos(a), .19 * math.sin(a), H + .385), .022, mat('#c93422', .2), parent=e)

pawn(1.72, .42, .92, '#e63b2e', 'krone', 'smile', 0, (0, 0))
pawn(.86, .2, .8, '#1f5fd0', 'party', 'open', .3, (1, 0), None)
pawn(2.72, .34, .86, '#12905f', 'zylinder', 'flat', -.3, (-1, 0), None)
pawn(1.22, -.42, .66, '#8a3fb5', 'muetze', 'smile', .15, (1, .5), '#ffcf5a')
pawn(2.18, -.42, .66, '#e8861c', 'cap', 'smile', -.2, (-1, .6), '#fff6e3')
# Würfel und Karten
PIP = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 5: [(-1, -1), (1, 1), (0, 0), (-1, 1), (1, -1)]}
def die(x, y, s, rot, m, a=(5, 1, 3)):
    o = box((x, y, top + s / 2), (s, s, s), mat(m, .25, coat=.5), s * .14, (0, 0, rot)); dot = mat('#1b1a24' if m == '#fff6e3' else '#fff6e3', .5)
    for n, f in zip(a, (lambda u, v: (u, v, .5), lambda u, v: (u, -.5, v), lambda u, v: (.5, u, v))):
        for u, v in PIP[n]:
            q = Vector(f(u * .25, v * .25)) * s; ball(q, s * .085, dot, parent=o)
die(1.66, -.74, .19, .5, '#fff6e3'); die(1.9, -.95, .17, -.35, '#c93422', (3, 5, 1))
for i, (x, y, r, c) in enumerate(((.75, -.55, .5, '#fff6e3'), (.86, -.62, .2, '#2262c9'), (2.95, -.35, -.5, '#fff6e3'), (2.86, -.46, -.85, '#e4572e'))):
    box((x, y, top + .006 + i % 2 * .009), (.26, .38, .008), mat(c, .5), .003, (0, 0, r))
# Becher
lathe([(0, 0), (.1, 0), (.11, .02), (.115, .24), (.1, .24), (.095, .03), (0, .03)], mat('#ffcf5a', .25, coat=.6), (.62, .72, top))

def light(kind, p, e, col, size=.5, to=None, **k):
    d = bpy.data.lights.new('x', kind); d.energy = e; d.color = lin(col)[:3]
    if kind == 'AREA': d.size = size
    else: d.shadow_soft_size = size
    for a, b in k.items(): setattr(d, a, b)
    o = bpy.data.objects.new('x', d); o.location = p; sc.collection.objects.link(o)
    if to: o.rotation_euler = (Vector(to) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
light('POINT', (4.72, 2.2, 2.2), 95, '#ffc880', .2)
light('SPOT', (1.6, -.9, 4.4), 470, '#ffd9a0', .45, (1.75, .1, .8), spot_size=1.15, spot_blend=.7)
light('AREA', (-3.4, -4.2, 3.4), 170, '#9fd6dc', 3, (1.2, .6, 1))
light('AREA', (1.5, -5, 2.0), 60, '#ffe6c4', 2.4, (1.7, 0, 1.1))
light('AREA', (0, 1.6, 4.6), 95, '#ffc880', 6, (0, 3, 1.6))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
if bg: bg.inputs[0].default_value = lin('#12383d'); bg.inputs[1].default_value = .6

cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
co.location = (.1, -6.6, 2.35); co.rotation_euler = (Vector((.2, .6, 1.4)) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.lens = 34
cam.dof.use_dof = True; cam.dof.focus_distance = 6.4; cam.dof.aperture_fstop = 2.4

r = sc.render; r.engine = 'CYCLES'; r.resolution_x = W; r.resolution_y = W * 5 // 8; r.filepath = OUT; r.image_settings.file_format = 'WEBP' if OUT.endswith('webp') else 'PNG'; r.image_settings.quality = 84
sc.cycles.samples = S; sc.cycles.use_denoising = True
p = bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX', 'CUDA'):
    try:
        p.compute_device_type = t; p.get_devices()
        for d in p.devices: d.use = d.type == t
        if any(d.use for d in p.devices): sc.cycles.device = 'GPU'; print('GPU', t); break
    except Exception as e: print(e)
sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = .3
try: sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception as e: print(e)
bpy.ops.render.render(write_still=True)

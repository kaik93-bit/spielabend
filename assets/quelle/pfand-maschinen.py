# Maschinen für Pfand-Chaos. Aufruf: blender -b --factory-startup -P assets/quelle/pfand-maschinen.py -- assets/pfand/maschinen.glb
# Vorne ist -y (im Spiel +z), Meter. Jedes Teil ist EIN Netz mit Eckenfarben, Rauheit und Metall stecken in der UV:
# u = Rauheit (bei Leuchtteilen die Stärke), v = Metall, v = 1 heißt leuchtet. So reicht im Spiel ein Material für alles.
# Teilname "maschine_teil", Ausbauten "maschine_teil_10" (ab dieser Stufe sichtbar), "_glas" bekommt im Spiel Glas.
import bpy, bmesh, math, random, sys, os, json, struct
import numpy as np
from mathutils import Vector, noise
ZIEL = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
pi, rnd = math.pi, random.uniform
OR, GR, AN, SW, CY, GO, HE, ST = '#ff6a2e', '#1fc46f', '#2c2f3a', '#14151b', '#3cc3dc', '#ffc53d', '#d9dee6', '#8d95a3'
NG, NO, NC, NR, NW = '#35f08f', '#ff7a2a', '#4fe0ff', '#ff2a3a', '#fff0c8'
ART = {'lack': (.34, .12), 'matt': (.8, 0), 'metall': (.32, .7), 'chrom': (.16, .85), 'leucht': (.6, 1), 'grell': (1, 1)}
parts, made, orte = [], {}, {}
bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(7)
MAT = bpy.data.materials.new('maschine')

def lin(h):
    v = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v]
def put(me, c, k, p=(0, 0, 0), rot=(0, 0, 0), s=(1, 1, 1), flat=False):
    o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o); o.location = p; o.rotation_euler = rot; o.scale = s
    o['c'] = c; o['k'] = k; o['flat'] = int(flat); parts.append(o); return o
def mesh(fn):
    me = bpy.data.meshes.new('m'); bm = bmesh.new(); fn(bm); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return me
def B(p, s, c, bev=.02, rot=(0, 0, 0), k='lack', seg=2):
    if min(s) < .09: seg = 1
    def f(bm):
        bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=s, verts=bm.verts)
        if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bev, min(s) * .49), segments=seg, affect='EDGES', profile=.5)
    return put(mesh(f), c, k, p, rot)
def S(p, r, c, s=(1, 1, 1), k='lack', n=14):
    return put(mesh(lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(5, n // 2 + 1), radius=r)), c, k, p, (0, 0, 0), s)
def L(prof, c, p=(0, 0, 0), n=16, rot=(0, 0, 0), k='lack', s=(1, 1, 1), flat=False):
    def f(bm):
        rings = [[bm.verts.new((r * math.cos(2 * pi * i / n), r * math.sin(2 * pi * i / n), z)) for i in range(n)] for r, z in prof]
        for a, b in zip(rings, rings[1:]):
            for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return put(mesh(f), c, k, p, rot, s, flat)
def Z(p, r, h, c, n=16, rot=(0, 0, 0), k='lack', b=.015, r2=None):
    r2 = r if r2 is None else r2; b = min(b, h * .3, max(r, r2) * .4)
    return L([(0, 0), (max(r - b, 0), 0), (r, b), (r2, h - b), (max(r2 - b, 0), h), (0, h)], c, p, n, rot, k)
RX, RF = (0, pi / 2, 0), (pi / 2, 0, 0)  # Zylinder entlang +x, entlang -y
def T(pts, r, c, k='matt', n=8):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = max(0, n // 4 - 1); cu.use_fill_caps = True; cu.resolution_u = 4
    s = cu.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = min(3, len(pts))
    for q, v in zip(s.points, pts): q.co = (*v, 1)
    return wandel(cu, c, k)
def wandel(cu, c, k, p=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); me.materials.clear()
    return put(me, c, k, p, rot)
def W(text, p, size, c, rot=(pi / 2, 0, 0), k='lack', tief=.006):  # Schriftzug, liest sich von vorne
    cu = bpy.data.curves.new('w', 'FONT'); cu.body = text; cu.size = size; cu.extrude = tief; cu.resolution_u = 1; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    o = wandel(cu, c, k, p, rot); o['flat'] = 1; return o
def O(p, R_, r, c, rot=(0, 0, 0), k='lack', n=20, m=5, s=(1, 1, 1), von=0, bis=2 * pi):
    voll = bis - von > 6.28
    def f(bm):
        g = [[bm.verts.new(((R_ + r * math.cos(b)) * math.cos(a), (R_ + r * math.cos(b)) * math.sin(a), r * math.sin(b))) for b in [2 * pi * j / m for j in range(m)]] for a in [von + (bis - von) * i / n for i in range(n if voll else n + 1)]]
        for i in range(n):
            for j in range(m): bm.faces.new((g[i][j], g[(i + 1) % len(g)][j], g[(i + 1) % len(g)][(j + 1) % m], g[i][(j + 1) % m]))
    return put(mesh(f), c, k, p, rot, s)
def G(pts, h, c, p=(0, 0, 0), rot=(0, 0, 0), k='lack', bev=.015):  # Umriss in x/z, nach hinten um h verdickt
    def f(bm):
        face = bm.faces.new([bm.verts.new((x, -h / 2, z)) for x, z in pts]); e = bmesh.ops.extrude_face_region(bm, geom=[face])
        bmesh.ops.translate(bm, vec=(0, h, 0), verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)])
        if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=2, affect='EDGES')
    return put(mesh(f), c, k, p, rot)
SEITE = (0, 0, pi / 2)  # für G: Umriss dann in y/z, verdickt entlang x
def warn(p, l, h, n, rot=(0, 0, 0)):  # Warnstreifen auf einer Fläche nach vorne, l breit
    M = Vector(p); B(p, (l, .012, h), SW, .003, rot)
    from mathutils import Euler
    e = Euler(rot).to_matrix()
    for i in range(n):
        x = -l / 2 + (i + .5) * l / n; w = l / n * .5; q = h * .42
        o = put(mesh(lambda bm: bm.faces.new([bm.verts.new(v) for v in ((-w * .5 - q * .4, 0, -q), (w * .5 - q * .4, 0, -q), (w * .5 + q * .4, 0, q), (-w * .5 + q * .4, 0, q))])), GO, 'lack', M + e @ Vector((x, -.009, 0)), rot)
        o['flat'] = 1
        for poly in o.data.polygons:
            if poly.normal.y > 0: poly.flip()
def dose(p, rot, c, n=9, s=1):
    r, h = .13 * s, .42 * s
    L([(0, .03 * s), (r * .78, .02 * s), (r, .05 * s), (r, h - .05 * s), (r * .8, h), (r * .7, h - .015 * s), (0, h - .02 * s)], c, p, n, rot, 'metall')
def bunt(): return random.choice((SW, SW, OR, GR, CY, '#e8ebf0'))

def teil(name, drehpunkt=(0, 0, 0), an=None, ao=.3):  # alle Stücke zu einem Netz, Ursprung im Drehpunkt
    global parts
    bpy.context.view_layer.update()
    zs = [(o.matrix_world @ v.co).z for o in parts for v in o.data.vertices]; lo, hi = min(zs), max(zs)
    for o in parts:
        me = o.data; me.materials.clear(); me.materials.append(MAT); me.polygons.foreach_set('material_index', [0] * len(me.polygons)); base = lin(o['c']); ra, mt = ART[o['k']]; hell = mt == 1
        while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); uv = me.uv_layers.new(name='UVMap')
        for li, lo_ in enumerate(me.loops):
            z = (o.matrix_world @ me.vertices[lo_.vertex_index].co).z; g = 1 if hell or not ao else 1 - ao * (1 - min(1, (z - lo) / max(.001, hi - lo) * 1.6))
            col.data[li].color = [b * g for b in base] + [1]; uv.data[li].uv = (ra, 1 - mt)
        me.color_attributes.active_color = col
        me.polygons.foreach_set('use_smooth', [not o['flat']] * len(me.polygons))
        if not o['flat']: me.set_sharp_from_angle(angle=.8)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    o = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.modifiers.new('n', 'WEIGHTED_NORMAL').keep_sharp = True; bpy.ops.object.modifier_apply(modifier='n')  # große Flächen bleiben plan
    d = Vector(drehpunkt); o.data.transform(__import__('mathutils').Matrix.Translation(-d))
    o.name = o.data.name = name; orte[name] = d
    if an: o.parent = made[an]
    o.location = d - (orte[an] if an else Vector()); made[name] = o; parts = []

# ================= Kumpel: kleiner Bot mit Kopfhörern und Dosenkiste =================
B((0, 0, .4), (.3, .24, .1), AN, .04); B((0, -.172, .62), (.24, .03, .2), SW, .02); B((0, -.19, .66), (.15, .01, .05), NG, .004, k='leucht')
for x in (-.05, .05): Z((x, -.18, .575), .018, .016, (OR, HE)[x > 0], 10, RF)
for s in (-1, 1): Z((s * .2, 0, .72), .075, .05, AN, 12, (0, s * pi / 2, 0)); T([(s * .13, -.17, .74), (s * .13, -.05, .84), (s * .13, .17, .78)], .022, AN, n=6)
B((0, .36, .56), (.46, .34, .05), OR, .015)
for y in (.2, .52): B((0, y, .72), (.46, .03, .1), OR, .012); B((0, y, .6), (.46, .03, .08), OR, .012)
for x in (-.22, .22): B((x, .36, .72), (.03, .34, .1), OR, .012); B((x, .36, .6), (.03, .34, .08), OR, .012)
for x in (-.13, 0, .13):
    for y in (.29, .43): dose((x, y, .58 + rnd(0, .03)), (rnd(-.1, .1), rnd(-.1, .1), 0), bunt(), 8, .5 + .28)
Z((0, 0, .78), .07, .08, ST, 12, k='metall'); teil('kumpel_rumpf')
B((0, 0, .6), (.4, .32, .36), '#ffffff', .1, seg=3); teil('kumpel_farbe', ao=.25)
B((0, 0, 1.03), (.48, .36, .36), HE, .12, seg=3); B((0, -.155, 1.03), (.4, .08, .25), SW, .07, k='lack', seg=3)
for s in (-1, 1):
    B((s * .09, -.2, 1.045), (.065, .015, .1), NG, .007, k='grell'); Z((s * .225, 0, 1.03), .13, .07, SW, 18, (0, s * pi / 2, 0), 'matt', .03); O((s * .298, 0, 1.03), .085, .014, NO, (0, pi / 2, 0), 'leucht', 18)
T([(-.05, -.2, .955), (0, -.205, .94), (.05, -.2, .955)], .009, NG, 'leucht', 4)
O((0, 0, 1.03), .27, .032, AN, RF, 'matt', 16, 8, von=.15, bis=pi - .15); O((0, 0, 1.035), .275, .02, OR, RF, 'matt', 8, 6, (1, 1, 1.03), 1.1, pi - 1.1)
T([(-.27, -.06, .97), (-.27, -.2, .9), (-.13, -.25, .9)], .012, SW, n=6); S((-.12, -.25, .9), .025, NO, k='leucht', n=8); teil('kumpel_kopf', (0, 0, .85), 'kumpel_rumpf', .15)
Z((0, 0, -.2), .04, .2, ST, 10, k='metall'); S((0, 0, 0), .06, AN, n=10); S((0, 0, -.2), .05, AN, n=10); T([(0, 0, -.2), (0, -.03, -.3), (0, -.05, -.34)], .036, HE, 'lack')
for s in (-1, 1): B((s * .035, -.055, -.38), (.025, .05, .1), AN, .01, (0, s * -.25, 0))
teil('kumpel_arm', ao=.1); orte['kumpel_arm'] = Vector()
Z((0, 0, -.27), .05, .27, ST, 10, k='metall'); S((0, 0, -.12), .062, AN, n=10); B((0, -.04, -.3), (.15, .25, .1), AN, .04); B((0, -.04, -.34), (.155, .255, .03), OR, .012); teil('kumpel_bein', ao=.1)
for s in (-1, 1): B((s * .165, -.12, .6), (.02, .1, .24), NG, .008, k='leucht'); T([(s * .235, .1, .8), (s * .235, .52, .8)], .013, NG, 'leucht', 6)
teil('kumpel_z_10', ao=0)
for s in (-1, 1): L([(.03, 0), (.075, .01), (.085, .1), (.06, .22), (0, .28)], HE, (s * .3, .42, .5), 12); L([(0, -.16), (.055, -.02), (.05, 0)], NO, (s * .3, .42, .5), 10, k='grell'); B((s * .25, .42, .62), (.06, .08, .06), AN, .01)
teil('kumpel_z_25', ao=0)
L([(.17, 1.22), (.19, 1.22), (.2, 1.33), (.18, 1.33), (.17, 1.22)], GO, n=16, k='metall')
for i in range(6): a = i * pi / 3; L([(.045, 1.32), (0, 1.45)], GO, (.19 * math.cos(a), .19 * math.sin(a), 0), 6, k='metall'); S((.2 * math.cos(a), .2 * math.sin(a), 1.27), .02, (NC, NO)[i % 2], k='leucht', n=6)
teil('kumpel_z_50', (0, 0, .85), ao=0)

# ================= Förderband, läuft entlang +x, Oberkante 1,0 =================
LB = 5.0
for y in (-.36, .36):
    B((0, y, .95), (LB + .1, .06, .2), OR, .025); B((0, y * 1.08, .95), (LB - .5, .02, .06), AN, .008)
    for x in (-2.1, -.05, 2.0):
        B((x, y, .43), (.09, .07, .86), AN, .015); B((x, y, .03), (.2, .16, .06), SW, .015, k='matt')
        if x < 1.5: T([(x + .04, y, .2), (x + 1.0, y, .8)], .018, ST, 'metall', 6); T([(x + 1.0, y, .2), (x + 1.95, y, .8)], .018, ST, 'metall', 6)
for x in (-2.1, -.05, 2.0): B((x, 0, .3), (.06, .7, .06), AN, .01)
B((0, 0, .965), (LB, .64, .05), SW, .02, k='matt'); B((0, 0, .8), (LB, .6, .04), SW, .015, k='matt')
B((1.1, -.44, .62), (.5, .2, .34), AN, .04); Z((1.22, -.54, .64), .1, .05, ST, 14, RF, 'metall'); B((.96, -.545, .7), (.12, .012, .06), NG, .005, k='leucht')
B((-1.55, -.42, 1.12), (.2, .07, .16), GO, .02); Z((-1.55, -.455, 1.13), .05, .05, '#e02a30', 14, RF)
for x in (1.1,): Z((x, -.42, .8), .07, .06, SW, 14, RF, 'matt')
# Rutsche mit Haube zum Automaten
G([(2.42, 1.2), (2.62, 1.2), (3.02, .92), (3.02, .74), (2.62, .92), (2.42, .92)], .7, GR, k='lack'); warn((2.52, -.36, 1.06), .18, .22, 2)
teil('band_gestell')
for a in range(8): B((math.cos(a * pi / 4) * .075, 0, math.sin(a * pi / 4) * .075), (.03, .62, .03), ST, .006, (0, -a * pi / 4, 0), 'metall', 1)
Z((0, .33, 0), .08, .66, '#5a6070', 14, RF, 'metall'); Z((0, .4, 0), .035, .8, HE, 8, RF, 'metall'); teil('band_rolle', ao=0)
B((0, 0, 0), (.05, .6, .035), '#4a4e5c', .012, k='matt', seg=1); teil('band_rippe', ao=0)
for y in (-.398, .398): B((0, y, 1.02), (LB - .1, .016, .03), NG, .007, k='grell', seg=1); B((0, y, .87), (LB - .1, .016, .02), NO, .006, k='leucht', seg=1)
teil('band_z_10', ao=0)
for y in (-.46, .46): B((-.35, y, 1.02), (.34, .1, 1.02), HE, .04); B((-.35, y - .055 if y < 0 else y + .055, 1.2), (.05, .012, .5), NG, .005, k='leucht')
B((-.35, 0, 1.58), (.42, 1.04, .22), AN, .06); B((-.35, 0, 1.465), (.06, .7, .02), NR, .006, k='grell'); B((-.35, -.53, 1.58), (.3, .02, .12), SW, .01); W('SCAN', (-.35, -.543, 1.58), .11, NR, k='grell')
Z((-.35, 0, 1.69), .06, .1, NO, 12, k='grell'); teil('band_z_25', ao=.15)
for y in (-.36, .36):
    B((.0, y, 1.88), (LB - .3, .06, .16), OR, .025); B((0, y * 1.1, 1.9), (LB - .4, .014, .03), NC, .006, k='grell', seg=1)
    for x in (-2.1, .75, 2.0): B((x, y, 1.42), (.07, .05, .8), AN, .012)
B((0, 0, 1.895), (LB - .3, .64, .05), SW, .02, k='matt'); G([(2.32, 2.1), (2.5, 2.1), (2.95, 1.35), (2.95, 1.2), (2.72, 1.2), (2.32, 1.86)], .6, GR); teil('band_z_50', ao=.15)

# ================= Laubbläser auf Stativ, bläst nach vorne =================
for i in range(3):
    a = i * 2 * pi / 3 + pi / 2; x, y = math.cos(a), math.sin(a); T([(x * .06, y * .06, .98), (x * .42, y * .42, .05)], .028, ST, 'metall', 8); T([(x * .1, y * .1, .9), (x * .26, y * .26, .5)], .04, OR, 'lack', 8); S((x * .43, y * .43, .04), .055, SW, (1, 1, .7), 'matt', 10)
    T([(0, 0, .52), (x * .26, y * .26, .48)], .015, AN, n=6)
Z((0, 0, .45), .045, .62, AN, 14); Z((0, 0, 1.0), .1, .1, OR, 18); Z((0, 0, 1.09), .13, .04, ST, 18, k='metall')
B((.0, .36, .16), (.36, .24, .3), SW, .04); B((0, .36, .32), (.38, .26, .05), GR, .02); B((0, .235, .18), (.2, .012, .06), NG, .005, k='leucht'); T([(.0, .36, .34), (.1, .4, .7), (.06, .24, 1.1)], .018, NO, n=6); teil('blaeser_stativ')
D = (0, 0, 1.13)
B((0, 0, 1.17), (.14, .3, .08), AN, .02)
L([(0, -.3), (.16, -.3), (.235, -.24), (.25, 0), (.235, .16), (.16, .28), (.13, .32)], OR, (0, .1, 1.42), 22, RF, s=(1, 1.08, 1)); O((0, .32, 1.42), .235, .03, SW, RF, 'matt', 22, 8)
Z((0, -.15, 1.42), .13, .46, SW, 18, RF, r2=.115); L([(.12, 0), (.125, .02), (.125, .3), (.15, .5), (.215, .74), (.215, .77), (.19, .77), (.13, .5), (.1, .3)], AN, (0, -.5, 1.42), 20, RF)
for y, c in ((-.24, HE), (-.31, HE), (-.52, GO), (-.6, HE)): O((0, y, 1.42), .128, .016, c, RF, 'matt', 18)
O((0, -1.26, 1.42), .205, .018, OR, RF, n=22)
T([(0, .22, 1.66), (0, .2, 1.86), (0, -.12, 1.86), (0, -.2, 1.62)], .032, SW, n=10); B((0, .05, 1.8), (.03, .07, .06), OR, .012)
B((.27, .08, 1.36), (.12, .3, .26), GR, .05); Z((.27, .0, 1.48), .04, .05, SW, 12); B((-.26, .06, 1.42), (.06, .24, .24), AN, .03); O((-.3, .06, 1.42), .07, .014, HE, RX, n=14); T([(-.3, .06, 1.42), (-.36, -.04, 1.34), (-.35, -.05, 1.3)], .01, HE, n=4)
teil('blaeser_kopf', D)
for i in range(7): a = i * 2 * pi / 7; B((math.cos(a) * .11, 0, math.sin(a) * .11), (.19, .014, .07), HE, .006, (.6, -a, 0), 'metall', 1)
S((0, .02, 0), .05, OR, n=10); teil('blaeser_fan', (0, 0, 0), ao=0); made['blaeser_fan'].parent = made['blaeser_kopf']; made['blaeser_fan'].location = Vector((0, .36, 1.42)) - Vector(D)
for y in (-.75, -.95, -1.15): O((0, y, 1.42), .15 + (-.75 - y) * .15, .014, (NG, NC, NO)[int((-.75 - y) * 5 + .1)], RF, 'grell', 20)
teil('blaeser_z_10', D, 'blaeser_kopf', 0)
for s in (-1, 1): Z((s * .3, .1, 1.62), .1, .5, AN, 14, RF); L([(.09, 0), (.1, .3), (.16, .5), (.14, .5), (.07, .3)], GR, (s * .3, -.38, 1.62), 16, RF); O((s * .3, -.87, 1.62), .152, .012, NG, RF, 'grell', 16); B((s * .16, 0, 1.6), (.2, .1, .05), ST, .01, k='metall')
teil('blaeser_z_25', D, 'blaeser_kopf')
L([(.34, 0), (.4, .02), (.42, .2), (.38, .34), (.35, .34), (.36, .2), (.33, .02), (.34, 0)], HE, (0, -.98, 1.42), 26, RF, 'metall'); O((0, -1.33, 1.42), .365, .02, NC, RF, 'grell', 26)
for i in range(6): a = i * pi / 3; B((math.cos(a) * .28, -1.16, 1.42 + math.sin(a) * .28), (.18, .16, .02), AN, .006, (0, -a, 0))
teil('blaeser_z_50', D, 'blaeser_kopf')

# ================= Presse: Trichter oben, Kolben sichtbar, Würfel vorne raus =================
B((0, 0, .08), (1.9, 1.4, .16), SW, .04, k='matt'); B((0, .02, .5), (1.7, 1.2, .72), AN, .07); warn((0, -.6, .8), 1.6, .1, 14)
B((0, -.6, .46), (.62, .06, .46), SW, .03, k='matt'); G([(-.62, .3), (-.62, .22), (-1.08, .06), (-1.08, .12)], .56, ST, (0, 0, 0), SEITE, 'metall', .008)
for s in (-1, 1): B((s * .3, -.85, .24), (.035, .5, .12), OR, .012, (.34, 0, 0))
B((-.6, -.605, .46), (.32, .03, .34), HE, .02); B((-.6, -.625, .53), (.24, .012, .12), NG, .005, k='leucht')
for i, c in enumerate((NG, NO, NR)): Z((-.69 + i * .09, -.62, .38), .026, .02, c, 10, RF, 'leucht')
B((.6, -.605, .46), (.34, .02, .4), SW, .015)
for i in range(5): B((.6, -.62, .32 + i * .07), (.3, .015, .025), ST, .005, k='metall', seg=1)
for s in (-1, 1):
    for y in (-.42, .44): Z((s * .7, y, .82), .075, 1.12, HE, 14, k='chrom'); Z((s * .7, y, .84), .11, .07, OR, 14); Z((s * .7, y, 1.82), .11, .07, OR, 14)
B((0, .52, 1.35), (1.3, .06, 1.0), AN, .02); B((0, 0, .885), (1.02, .84, .07), ST, .015, k='metall')
B((0, .02, 2.16), (1.74, 1.22, .56), OR, .09, seg=3); B((0, -.6, 2.16), (1.3, .03, .34), AN, .03); W('KELLER PRESSE', (0, -.62, 2.16), .16, NW, k='leucht')
Z((0, 0, 1.78), .24, .14, AN, 18)
def trichter(bm):  # viereckig, unten schmal
    e = [[bm.verts.new((sx * w, sy * d, z)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for w, d, z in ((.3, .26, 2.42), (.78, .6, 3.02), (.8, .62, 3.12), (.75, .57, 3.12), (.72, .54, 3.0), (.25, .21, 2.44))]
    for a, b in zip(e, e[1:]):
        for i in range(4): bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
put(mesh(trichter), GR, 'lack'); B((0, -.625, 3.08), (1.6, .03, .1), HE, .01); B((0, .625, 3.08), (1.6, .03, .1), HE, .01)
for s in (-1, 1): B((s * .8, 0, 3.08), (.03, 1.26, .1), HE, .01); T([(s * .8, .3, 2.4), (s * .72, .34, 2.9)], .03, AN)
T([(-.5, .5, 2.4), (-.95, .5, 2.2), (-.95, .4, 1.2), (-.86, .3, .6)], .04, SW, n=8); T([(-.35, .5, 2.4), (-1.05, .56, 2.3), (-1.03, .5, 1.1), (-.86, .42, .5)], .03, OR, n=8)
teil('presse_gestell')
Z((0, 0, 1.38), .13, .72, HE, 18, k='chrom'); B((0, 0, 1.3), (1.0, .8, .14), OR, .03); B((0, 0, 1.2), (.94, .74, .08), ST, .02, k='metall')
for s in (-1, 1):
    for y in (-.42, .44): Z((s * .7, y, 1.24), .1, .14, AN, 12)
    B((s * .58, 0, 1.3), (.2, .9, .1), AN, .02)
warn((0, -.41, 1.3), .98, .1, 9); teil('presse_kolben', (0, 0, 1.16), 'presse_gestell', 0)
Z((0, 0, 0), .4, .1, AN, 28, RX, b=.03); O((.05, 0, 0), .39, .05, OR, RX, n=28)
for i in range(5): a = i * 2 * pi / 5; T([(.1, 0, 0), (.1, math.cos(a) * .36, math.sin(a) * .36)], .03, HE, 'metall', 6)
Z((.02, 0, 0), .08, .14, ST, 14, RX, 'metall'); teil('presse_rad', ao=0); made['presse_rad'].parent = made['presse_gestell']; made['presse_rad'].location = (.86, .05, 1.3 - .75)
for s in (-1, 1): B((s * .82, -.6, 2.16), (.03, .05, .5), NG, .01, k='grell'); B((s * .84, -.56, .5), (.025, .05, .6), NO, .01, k='grell')
B((0, -.63, 1.94), (1.3, .02, .03), NO, .008, k='grell'); teil('presse_z_10', an='presse_gestell', ao=0)
for s in (-1, 1):
    Z((s * .98, .3, 1.7), .13, .9, OR, 16); S((s * .98, .3, 2.6), .13, HE, (1, 1, .6)); Z((s * .98, .3, 1.62), .06, .1, ST, 10, k='metall'); O((s * .98, .3, 2.3), .133, .014, NC, k='grell', n=16); O((s * .98, .3, 1.95), .133, .014, NC, k='grell', n=16)
    B((s * .88, .3, 2.1), (.12, .1, .3), AN, .02)
teil('presse_z_25', an='presse_gestell')
for a, b in (((-.82, -.65, 3.17), (.82, -.65, 3.17)), ((-.82, .65, 3.17), (.82, .65, 3.17)), ((-.82, -.65, 3.17), (-.82, .65, 3.17)), ((.82, -.65, 3.17), (.82, .65, 3.17))): T([a, b], .035, NG, 'grell', 6)
for s in (-1, 1): Z((s * .55, .45, 2.4), .07, 1.0, HE, 14, k='chrom'); L([(.07, 0), (.1, .06), (.1, .16), (.06, .16)], SW, (s * .55, .45, 3.36), 14); B((s * .79, -.6, 2.16), (.1, .1, .4), GO, .02, k='metall')
teil('presse_z_50', an='presse_gestell')
def wuerfel(bm):
    bmesh.ops.create_cube(bm, size=.36); bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=4, use_grid_fill=True)
    for v in bm.verts: v.co *= 1 + .1 * noise.noise(v.co * 14 + Vector((3, 1, 7)))
w = mesh(wuerfel); flicken = {}
for poly in w.polygons: flicken.setdefault(bunt(), []).append(poly.index)
for c, idx in flicken.items():
    m2 = w.copy(); b2 = bmesh.new(); b2.from_mesh(m2); b2.faces.ensure_lookup_table(); bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.index not in idx], context='FACES'); b2.to_mesh(m2); b2.free(); put(m2, c, 'metall', flat=True)
for p, s in (((0, -.187, 0), (.05, .012, .4)), ((0, .187, 0), (.05, .012, .4)), ((0, 0, .187), (.05, .39, .012))): B(p, s, HE, .003, k='metall', seg=1)
teil('wuerfel', ao=.2)

# ================= Mini-Radlader =================
B((0, .42, .62), (.78, .86, .46), OR, .09, seg=3); B((0, .86, .6), (.6, .06, .34), AN, .03)
for i in range(5): B((0, .895, .5 + i * .055), (.5, .015, .022), ST, .005, k='metall', seg=1)
for s in (-1, 1): B((s * .27, .885, .76), (.12, .03, .06), NR, .01, k='leucht'); B((s * .37, .4, .74), (.06, .6, .05), AN, .01); B((s * .33, -.5, .5), (.16, .2, .1), AN, .03)
B((0, -.1, .4), (.5, 1.5, .2), AN, .05); B((0, -.52, .6), (.42, .42, .3), OR, .06); B((0, 1.0, .36), (.7, .16, .24), SW, .05)
for s in (-1, 1):
    B((s * .5, .5, .66), (.2, .62, .05), SW, .02, k='matt'); B((s * .46, -.42, .66), (.22, .56, .05), SW, .02, k='matt')
    for y in (-.22, .28): T([(s * .31, y, .82), (s * .29, y * .9 + .01, 1.5)], .025, SW, n=6)
    W('LADER 01', (s * .396, .42, .62), .13, HE, (pi / 2, 0, s * pi / 2))
B((0, .03, .84), (.66, .56, .06), AN, .02); B((0, .03, 1.52), (.74, .7, .07), OR, .03, seg=3); B((0, .16, .98), (.34, .1, .3), SW, .04, k='matt'); B((0, .02, .9), (.34, .3, .09), SW, .04, k='matt')
T([(0, -.24, .84), (0, -.17, 1.06)], .02, SW, n=6); O((0, -.16, 1.07), .09, .016, SW, (.5, 0, 0), 'matt', 14)
for s in (-1, 1): B((s * .27, -.33, 1.5), (.13, .06, .09), SW, .02); B((s * .27, -.365, 1.5), (.1, .012, .06), NW, .005, k='grell'); B((s * .28, -.74, .56), (.12, .04, .08), NW, .01, k='leucht')
Z((.24, .62, .82), .035, .42, ST, 12, k='metall'); Z((.24, .62, 1.0), .05, .16, SW, 12); teil('bagger_rumpf')
def rad(r, b, x):
    for s in (-1, 1):
        L([(0, -b / 2), (r * .62, -b / 2), (r * .9, -b / 2), (r, -b * .3), (r, b * .3), (r * .9, b / 2), (r * .62, b / 2), (0, b / 2)], SW, (s * x, 0, 0), 20, RX, 'matt')
        Z((s * (x + b * .3), 0, 0), r * .55, b * .26, OR, 16, (0, s * pi / 2, 0)); Z((s * (x + b * .5), 0, 0), r * .2, .04, HE, 10, (0, s * pi / 2, 0), 'metall')
        for i in range(12):
            a = i * pi / 6
            for q in (-1, 1): B((s * x + q * b * .24, math.cos(a + q * .13) * r, math.sin(a + q * .13) * r), (b * .46, r * .16, r * .12), SW, 0, (a + q * .13 - pi / 2, 0, q * .35), 'matt')
rad(.3, .22, .5); Z((-.45, 0, 0), .05, .9, AN, 8, RX); teil('bagger_achse', ao=0)
AP, SP = (0, -.32, .82), (0, -1.22, .3)
for s in (-1, 1): G([(-.28, .86), (-.36, .76), (-.8, .62), (-1.18, .24), (-1.26, .3), (-1.24, .4), (-.86, .78), (-.34, .92)], .07, OR, (s * .27, 0, 0), SEITE); Z((s * .27 - .05, -.32, .82), .06, .1, ST, 12, RX, 'metall'); T([(s * .16, -.45, .6), (s * .16, -.78, .62)], .035, AN, n=8); T([(s * .16, -.7, .62), (s * .16, -1.0, .48)], .022, HE, 'chrom', 8)
Z((-.27, -.86, .66), .035, .54, AN, 10, RX); teil('bagger_arm', AP, 'bagger_rumpf', 0)
G([(-1.2, .5), (-1.16, .16), (-1.24, .08), (-1.78, .05), (-1.78, .08), (-1.28, .13), (-1.22, .2), (-1.26, .52)], 1.16, GR, (0, 0, 0), SEITE, bev=.006)
for s in (-1, 1): G([(-1.2, .5), (-1.16, .16), (-1.24, .06), (-1.78, .05), (-1.62, .22), (-1.36, .5)], .035, GR, (s * .58, 0, 0), SEITE, bev=.008)
for i in range(7): G([(-1.74, .045), (-1.74, .1), (-1.9, .055)], .07, HE, (-.51 + i * .17, 0, 0), SEITE, 'metall', .005)
B((0, -1.17, .34), (.7, .05, .1), AN, .015); teil('bagger_schaufel', SP, 'bagger_arm', .1)
Z((0, 0, 0), .075, .03, SW, 14); L([(.06, .02), (.065, .05), (.06, .15), (.03, .18), (0, .185)], NO, n=14, k='grell'); B((0, -.035, .09), (.07, .06, .1), NW, .01, k='grell'); teil('bagger_licht', ao=0); made['bagger_licht'].parent = made['bagger_rumpf']; made['bagger_licht'].location = (0, .15, 1.555)
for s in (-1, 1): B((s * .28, -.1, .28), (.025, 1.3, .025), NG, .008, k='grell'); B((s * .375, .03, 1.52), (.012, .6, .03), NG, .005, k='grell')
teil('bagger_z_10', an='bagger_rumpf', ao=0)
B((0, -.34, 1.62), (.72, .08, .1), SW, .02)
for i in range(5): B((-.28 + i * .14, -.385, 1.62), (.1, .012, .07), NW, .005, k='grell')
for s in (-1, 1): Z((s * .33, .62, .84), .045, .5, HE, 12, k='chrom'); L([(.045, 0), (.06, .04), (.055, .12), (.03, .12)], SW, (s * .33, .62, 1.32), 12)
teil('bagger_z_25', an='bagger_rumpf', ao=0)
B((0, .98, 1.12), (1.0, .26, .035), GO, .015, (-.2, 0, 0), 'metall')
for s in (-1, 1): B((s * .3, .92, .97), (.03, .1, .3), SW, .01); B((s * .5, .98, 1.14), (.03, .3, .16), GO, .012, k='metall')
B((0, 1.085, .36), (.72, .02, .05), NC, .008, k='grell'); B((0, .3, .87), (.5, .3, .05), GO, .02, k='metall'); teil('bagger_z_50', an='bagger_rumpf', ao=0)

# ================= Mega-Saugrohr: Rüssel, Schlauch, Gebläse, Rohr =================
L([(.42, 0), (.46, -.05), (.46, -.3), (.55, -.5), (.95, -1.15), (1.12, -1.35), (1.14, -1.42), (1.08, -1.42), (.9, -1.13), (.48, -.48), (.36, -.3), (.36, 0)], OR, n=32)
O((0, 0, -1.42), 1.12, .05, SW, k='matt', n=32); O((0, 0, -1.3), 1.1, .03, NG, k='grell', n=32); O((0, 0, -.1), .47, .05, AN, n=24)
for i in range(16):
    a = i * pi / 8; u = Vector((math.cos(a), math.sin(a), 0)); t = Vector((-u.y, u.x, 0)); q = [u * .79 + t * .1, u * .79 - t * .1, u * .945 - t * .12, u * .945 + t * .12]; zz = (-.9, -.9, -1.13, -1.13)
    if i % 2: put(mesh(lambda bm: bm.faces.new([bm.verts.new((v.x * 1.01, v.y * 1.01, z)) for v, z in zip(q, zz)])), SW, 'lack', flat=True)
for i in range(4): a = i * pi / 2 + .4; T([(math.cos(a) * .52, math.sin(a) * .52, -.1), (math.cos(a) * 1.0, math.sin(a) * 1.0, -1.2)], .03, HE, 'metall', 6)
teil('trichter_ruessel', ao=0)
L([(.33 + .06 * (i % 2), -i / 24) for i in range(25)], AN, n=16, k='matt'); teil('trichter_schlauch', ao=0)
# Gebläsetrommel, Ursprung = Mitte der Trommel, Rohr nach rechts bis x = 7,5, dann nach hinten
L([(0, -.62), (.5, -.62), (.86, -.5), (.92, -.42), (.92, .42), (.86, .5), (.5, .56), (.5, .5), (0, .5)], OR, n=30); O((0, 0, -.28), .93, .035, AN, n=30); O((0, 0, .28), .93, .035, AN, n=30); O((0, 0, 0), .925, .04, NG, k='grell', n=30)
Z((0, 0, -.78), .44, .2, AN, 22)
for i in range(8): a = i * pi / 4 + .2; B((math.cos(a) * .93, math.sin(a) * .93, 0), (.05, .12, .8), AN, .015, (0, 0, a))
for s in (-1, 1): T([(s * .6, .3, .4), (s * .6, .3, 1.6)], .025, ST, 'metall', 6); T([(s * .5, -.5, .4), (s * .5, -.5, 1.6)], .025, ST, 'metall', 6)
RO = .4
def rohr(x0, x1, c=HE): Z((x0, 0, 0), RO, x1 - x0, c, 22, RX, 'metall', .005)
rohr(.8, 1.7); rohr(5.4, 6.5)
for x in (1.1, 1.7, 5.4, 6.5): Z((x - .06, 0, 0), RO + .09, .12, OR, 22, RX)
for x in (2.63, 3.55, 4.48): Z((x - .04, 0, 0), RO + .05, .08, AN, 22, RX)
for x in (1.7, 3.55, 5.4): T([(x, 0, .4), (x, 0, 1.6)], .025, ST, 'metall', 6)
T([(1.7, 0, -.44), (5.4, 0, -.44)], .025, ST, 'metall', 6); T([(6.5, 0, 0), (7.5, 0, 0), (7.5, 1.0, 0), (7.5, 2.0, 0)], RO, HE, 'metall', 16); Z((7.5, 2.0, 0), RO + .09, .1, OR, 22, RF)
Z((7.5, 7.8, 0), RO, 5.9, HE, 22, RF, 'metall'); Z((7.5, 7.8, 0), RO + .16, .2, AN, 22, RF); teil('trichter_rohr', ao=.15)
L([(RO - .02, 0), (RO - .02, 3.7)], '#bfeaff', (1.7, 0, 0), 24, RX); teil('trichter_glas', an='trichter_rohr', ao=0)
for i in range(6): a = i * pi / 3; B((math.cos(a) * .26, math.sin(a) * .26, 0), (.42, .2, .02), HE, .008, (.5, 0, a), 'metall', 1)
S((0, 0, .04), .1, NO, k='leucht'); teil('trichter_fan', ao=0); made['trichter_fan'].parent = made['trichter_rohr']; made['trichter_fan'].location = (0, 0, .56)
for x in (2.16, 3.1, 4.0, 4.95): O((x, 0, 0), RO + .03, .022, (NG, NO)[int(x) % 2], RX, 'grell', 24)
for x in (1.4, 5.8, 6.2): O((x, 0, 0), RO + .02, .022, NG, RX, 'grell', 24)
teil('trichter_z_10', an='trichter_rohr', ao=0)
for i in range(3):
    a = i * 2 * pi / 3 - pi / 2; x, y = math.cos(a), math.sin(a); T([(x * .5, y * .5, -.25), (x * 1.1, y * 1.1, -.2), (x * 1.5, y * 1.5, -.75)], .13, AN, n=12); L([(.13, .1), (.3, -.25), (.32, -.3), (.27, -.3), (.1, .1)], GR, (x * 1.52, y * 1.52, -.86), 18); O((x * 1.52, y * 1.52, -1.15), .3, .02, NC, k='grell', n=18)
teil('trichter_ruessel_z_25', ao=0)
Z((.8, 0, .72), .24, 5.9, GR, 18, RX, 'metall', .005); T([(6.6, 0, .72), (7.5, 0, .72), (7.5, 1, .72), (7.5, 7.7, .72)], .24, GR, 'metall', 12); T([(.3, 0, .4), (.4, 0, .72), (.9, 0, .72)], .24, GR, 'metall', 12)
for x in (1.3, 2.6, 3.9, 5.2, 6.4): Z((x, 0, .72), .28, .1, GO, 18, RX, 'metall')
O((0, 0, .36), .98, .05, NO, k='grell', n=30); O((0, 0, -.36), .98, .05, NC, k='grell', n=30); teil('trichter_z_50', an='trichter_rohr', ao=0)

# ================= Pfand-LKW, Front bei y = -3.1, Heck bei y = 3.1 =================
B((0, .3, .72), (.8, 5.6, .2), SW, .03, k='matt'); B((0, -3.0, .5), (2.2, .26, .34), AN, .07); B((0, -2.3, .82), (2.14, 1.6, .3), AN, .06)
G([(-3.06, .8), (-3.08, 1.5), (-2.88, 2.52), (-2.72, 2.66), (-1.6, 2.66), (-1.52, 2.58), (-1.52, .8)], 2.1, OR, (0, 0, 0), SEITE, bev=.06)
G([(-3.105, 1.56), (-2.925, 2.42), (-2.9, 2.42), (-3.0, 1.56)], 1.84, '#0d1420', (0, 0, 0), SEITE, 'chrom', .01)
for s in (-1, 1):
    G([(-2.85, 1.55), (-2.68, 2.38), (-1.85, 2.38), (-1.85, 1.55)], .03, '#0d1420', (s * 1.045, 0, 0), SEITE, 'chrom', .008); B((s * 1.055, -1.98, 1.4), (.03, .2, .035), HE, .01, k='metall')
    B((s * .78, -3.135, .72), (.4, .05, .18), NW, .03, k='grell'); B((s * .78, -3.13, .56), (.4, .04, .05), NO, .015, k='leucht'); B((s * .86, 3.1, .74), (.3, .05, .12), NR, .02, k='grell')
    T([(s * 1.05, -2.8, 2.2), (s * 1.26, -2.95, 2.2)], .02, SW, n=6); B((s * 1.28, -2.95, 2.02), (.13, .1, .42), SW, .035); B((s * .98, -.1, .66), (.2, 1.2, .34), HE, .06, k='metall'); B((s * 1.0, -1.42, .5), (.24, .3, .06), ST, .01, k='metall')
    Z((s * .78, -1.36, .9), .07, 1.95, HE, 14, k='chrom'); L([(.07, 0), (.09, .04), (.09, .8), (.07, .84)], AN, (s * .78, -1.36, 1.2), 12)
    for y in (1.05, 2.15): O((s * .98, y, .5), .58, .05, SW, RX, 'matt', 12, 6, (1, 1, 2.6), pi + .1, 2 * pi - .1)
for i in range(5): B((0, -3.1, .92 + i * .1), (1.3, .05, .05), HE, .015, k='metall')
B((0, -2.95, 2.62), (1.9, .26, .06), AN, .02, (.15, 0, 0)); B((0, -2.4, 2.74), (1.3, .3, .2), AN, .05); W('PFAND', (0, -2.56, 2.75), .17, NG, k='grell'); W('KELLER', (-1.062, -2.3, 1.15), .2, HE, (pi / 2, 0, -pi / 2)); W('KELLER', (1.062, -2.3, 1.15), .2, HE, (pi / 2, 0, pi / 2)); teil('lkw_rumpf')
rad(.46, .3, .9); teil('lkw_achse', ao=0)
# Container: oben offen, Rippen
KU, KO, K0, K1 = .92, 2.42, -1.12, 3.0
B((0, (K0 + K1) / 2, KU), (2.1, K1 - K0, .1), AN, .02)
for s in (-1, 1):
    B((s * 1.02, (K0 + K1) / 2, (KU + KO) / 2), (.07, K1 - K0, KO - KU), GR, .015); B((s * 1.03, (K0 + K1) / 2, KO), (.14, K1 - K0 + .06, .12), OR, .03); B((s * 1.04, (K0 + K1) / 2, KU + .05), (.1, K1 - K0, .12), OR, .02)
    for i in range(9):
        if i in (3, 4, 5): continue
        B((s * 1.07, K0 + .08 + i * (K1 - K0 - .16) / 8, (KU + KO) / 2), (.07, .1, KO - KU - .16), '#189a58', .015)
    B((s * 1.062, (K0 + K1) / 2, 1.67), (.02, 1.55, .9), SW, .02); W('PFAND', (s * 1.076, (K0 + K1) / 2, 1.8), .46, HE, (pi / 2, 0, s * pi / 2)); W('CHAOS', (s * 1.076, (K0 + K1) / 2, 1.42), .3, NO, (pi / 2, 0, s * pi / 2), 'leucht')
B((0, K0, (KU + KO) / 2), (2.1, .07, KO - KU), GR, .015); B((0, K0, KO), (2.18, .14, .12), OR, .03); teil('lkw_container', an='lkw_rumpf')
B((0, 3.03, .38 + KU), (2.0, .07, .72), GR, .02); warn((0, 3.075, .4 + KU), 1.8, .16, 12, (0, 0, pi)); teil('lkw_klappe', (0, 3.03, KU + .02), 'lkw_rumpf')
for s in (-1, 1): B((s * 1.0, .2, .4), (.03, 3.4, .03), NG, .01, k='grell'); B((s * 1.115, (K0 + K1) / 2, KO), (.02, K1 - K0, .035), NG, .008, k='grell'); B((s * 1.07, -2.3, .82), (.02, 1.5, .035), NO, .008, k='grell')
teil('lkw_z_10', an='lkw_rumpf', ao=0)
T([(-.9, -2.2, 2.7), (-.9, -2.2, 2.98), (.9, -2.2, 2.98), (.9, -2.2, 2.7)], .035, HE, 'chrom')
for i in range(6): Z((-.7 + i * .28, -2.2, 3.06), .1, .1, SW, 12, RF); Z((-.7 + i * .28, -2.3, 3.06), .08, .015, NW, 12, RF, 'grell')
for s in (-1, 1): L([(.03, 0), (.04, .3), (.09, .4), (.07, .4)], GO, (s * .35, -1.7, 2.8), 12, RF, 'metall'); Z((s * .35, -1.65, 2.66), .03, .14, GO, 8, k='metall')
teil('lkw_z_25', an='lkw_rumpf', ao=0)
for s in (-1, 1):
    for y in (K0 + .1, K1 - .1): B((s * 1.09, y, 1.67), (.1, .16, 1.56), GO, .03, k='metall')
    B((s * 1.06, -1.3, 2.3), (.05, .5, .9), GO, .03, (0, 0, 0), 'metall'); L([(.26, 0), (.27, .02), (.1, .06), (0, .06)], GO, (s * 1.02, -2.28, .5), 16, (0, s * pi / 2, 0), 'metall')
B((0, -3.18, .4), (2.3, .1, .16), GO, .04, k='metall'); B((0, -3.2, .52), (1.9, .03, .03), NC, .01, k='grell'); B((0, -1.35, 2.75), (2.0, .4, .06), GO, .02, (-.3, 0, 0), 'metall'); teil('lkw_z_50', an='lkw_rumpf', ao=0)

# Rampe: läuft entlang +x bergauf, von (0,0,.25) bis (2.3,0,2.62), kleines Band mit Mitnehmern
RW = math.atan2(2.37, 2.3); RL = math.hypot(2.37, 2.3); RM = (1.15, 0, 1.42)
B(RM, (RL + .1, .8, .08), SW, .02, (0, -RW, 0), 'matt')
for y in (-.44, .44):
    B((RM[0], y, RM[2] + .05), (RL + .2, .08, .24), OR, .025, (0, -RW, 0)); B((1.7, y, .98), (.09, .08, 1.94), AN, .015); B((.65, y, .42), (.09, .08, .84), AN, .015); B((1.15, y, .06), (1.5, .12, .1), AN, .02); T([(.7, y, .1), (1.7, y, 1.3)], .02, ST, 'metall', 6)
B((1.7, 0, .7), (.06, .84, .06), AN, .01); warn((.25, -.487, .45), .5, .14, 4, (0, -RW, 0)); B((1.15, -.52, .4), (.4, .14, .5), HE, .04); Z((1.15, -.59, .5), .05, .03, NG, 12, RF, 'grell'); Z((1.15, -.59, .34), .04, .03, '#e02a30', 12, RF)
L([(.0, 0), (.3, 0), (.62, .34), (.64, .4), (.6, .4), (.28, .06), (0, .06)], GR, (-.28, 0, .06), 4, (0, 0, pi / 4), s=(1, 1, 1)); teil('rampe')
for y in (-.488, .488): B((RM[0], y, RM[2] + .05), (RL, .014, .04), NG, .006, (0, -RW, 0), 'grell')
teil('rampe_z_10', an='rampe', ao=0)

# ================= Einfüllkasten für den Radlader neben dem Automaten =================
def kasten(bm):
    e = [[bm.verts.new((sx * w, sy * d, z)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for w, d, z in ((.3, .34, .12), (.3, .34, .4), (.46, .56, .82), (.48, .58, .88), (.44, .54, .88), (.26, .3, .42))]
    for a, b in zip(e, e[1:]):
        for i in range(4): bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
put(mesh(kasten), OR, 'lack'); B((0, 0, .1), (.72, .8, .2), AN, .04); B((0, 0, .45), (.5, .58, .04), SW, .01, k='matt'); warn((0, -.585, .84), .86, .08, 8); B((.42, 0, .34), (.44, .4, .32), AN, .05); Z((.2, -.41, .12), .03, .02, NG, 10, RF, 'leucht'); teil('kasten')
# Polierbürste (Etiketten-Polierer), dreht sich um y
Z((0, .05, 0), .04, .08, ST, 10, RF, 'metall'); Z((0, -.02, 0), .1, .04, OR, 20, RF); L([(.1, 0), (.15, .01), (.16, .05), (.11, .07), (0, .06)], NC, (0, -.04, 0), 20, RF, 'matt'); teil('politur', ao=0)

def slim(path):  # Farben, Normalen und UV als Bytes statt Kommazahlen
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); bin_ = d[28 + n:]
    small = {a: k for m in j['meshes'] for q in m['primitives'] for k, a in q['attributes'].items() if k != 'POSITION'}; out = b''; views = []
    for i, a in enumerate(j['accessors']):
        v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); raw = bin_[o:o + v['byteLength']]; nv = {'buffer': 0, 'byteOffset': len(out)}; k = small.get(i)
        if k == 'NORMAL':
            q = np.frombuffer(raw, '<f4').reshape(-1, 3); w = np.zeros((len(q), 4), 'i1'); w[:, :3] = np.round(q * 127); raw = w.tobytes(); a.update(componentType=5120, normalized=True); nv['byteStride'] = 4
        elif k == 'COLOR_0':
            assert a['componentType'] == 5123; raw = np.round(np.frombuffer(raw, '<u2') / 257).astype('u1').tobytes(); a.update(componentType=5121, normalized=True); nv['byteStride'] = 4
        elif k == 'TEXCOORD_0':
            q = np.frombuffer(raw, '<f4').reshape(-1, 2); w = np.zeros((len(q), 4), 'u1'); w[:, :2] = np.round(np.clip(q, 0, 1) * 255); raw = w.tobytes(); a.update(componentType=5121, normalized=True); nv['byteStride'] = 4
        if 'target' in v: nv['target'] = v['target']
        nv['byteLength'] = len(raw); out += raw + b'\0' * (-len(raw) % 4); a['bufferView'] = len(views); a.pop('byteOffset', None); a.pop('min', None) if k else 0; a.pop('max', None) if k else 0; views.append(nv)
    j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(out)}]
    for k in ('extensionsUsed', 'extensionsRequired'): j[k] = sorted({*j.get(k, []), 'KHR_mesh_quantization'})
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + out)
bpy.ops.object.select_all(action='DESELECT')
for o in made.values(): o.select_set(True)
os.makedirs(os.path.dirname(ZIEL), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=ZIEL, export_format='GLB', use_selection=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_yup=True, export_materials='EXPORT')
slim(ZIEL)
for n, o in made.items(): o.data.calc_loop_triangles(); print('TEIL', n, len(o.data.loop_triangles))
print('FERTIG', len(made), 'Teile', os.path.getsize(ZIEL) // 1024, 'KB')

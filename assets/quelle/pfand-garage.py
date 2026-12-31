# Garage, Pfandautomat und Leuchtschrift für Pfand-Chaos. Aufruf:
# blender -b --factory-startup -P assets/quelle/pfand-garage.py -- assets/pfand
# Eckenfarben statt Texturen. Vorne ist -y (im Spiel +z), Meter. Im Spiel (x, y, z) = hier (x, -z, y).
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, noise
A = sys.argv[sys.argv.index('--') + 1:]
DIR = A[0]
pi = math.pi
parts, made = [], []

def lin(h):
    v = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v]
GLATT = {'matt': .8, 'glanz': .3, 'metall': .35}
def material(kind):  # alles außer matt, glanz und metall leuchtet, das Leuchten macht szene.js
    m = bpy.data.materials.get(kind)
    if not m:
        m = bpy.data.materials.new(kind); m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = GLATT.get(kind, .5); b.inputs['Metallic'].default_value = .85 if kind == 'metall' else 0
        a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; m.node_tree.links.new(a.outputs[0], b.inputs['Base Color'])
    return m
def put(me, c, k, p=(0, 0, 0), rot=(0, 0, 0), s=(1, 1, 1), vary=0):
    o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o); o.location = p; o.rotation_euler = rot; o.scale = s
    me.materials.append(material(k)); o['c'] = c; o['vary'] = vary; parts.append(o); return o
def mesh(fn):
    me = bpy.data.meshes.new('m'); bm = bmesh.new(); fn(bm); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return me
def B(p, s, c, bev=.03, rot=(0, 0, 0), k='matt', seg=2, vary=0):
    def f(bm):
        bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=s, verts=bm.verts)
        if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bev, min(s) * .49), segments=seg, affect='EDGES', profile=.5)
    return put(mesh(f), c, k, p, rot, vary=vary)
def S(p, r, c, s=(1, 1, 1), k='matt', n=14, rot=(0, 0, 0)):
    return put(mesh(lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(5, n // 2 + 1), radius=r)), c, k, p, rot, s)
def R(p, r, c, amp=.25, freq=1.6, s=(1, 1, 1), sub=2, k='matt', rot=(0, 0, 0), vary=.1):
    off = Vector((random.random() * 50,) * 3)
    def f(bm):
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        for v in bm.verts: v.co *= 1 + amp * noise.noise(v.co / r * freq + off)
    o = put(mesh(f), c, k, p, rot, s, vary); o['flat'] = 1; return o
def L(prof, c, p=(0, 0, 0), n=16, rot=(0, 0, 0), k='matt', flat=False, s=(1, 1, 1)):
    def f(bm):
        rings = [[bm.verts.new((r * math.cos(2 * pi * i / n), r * math.sin(2 * pi * i / n), z)) for i in range(n)] for r, z in prof]
        for a, b in zip(rings, rings[1:]):
            for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    o = put(mesh(f), c, k, p, rot, s); o['flat'] = int(flat); return o
def Z(p, r, h, c, n=16, rot=(0, 0, 0), k='matt', b=.02, r2=None):
    r2 = r if r2 is None else r2; b = min(b, h * .3, max(r, r2) * .4)
    return L([(0, 0), (max(r - b, 0), 0), (r, b), (r2, h - b), (max(r2 - b, 0), h), (0, h)], c, p, n, rot, k)
def T(pts, r, c, k='matt', n=8, close=False):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = max(1, n // 4 - 1); cu.use_fill_caps = True; cu.resolution_u = 4
    s = cu.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = not close; s.use_cyclic_u = close; s.order_u = min(4, len(pts))
    for q, v in zip(s.points, pts): q.co = (*v, 1)
    o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); me.materials.clear()
    return put(me, c, k)
def O(p, R_, r, c, rot=(0, 0, 0), k='matt', n=24, m=8, s=(1, 1, 1)):
    def f(bm):
        g = [[bm.verts.new(((R_ + r * math.cos(b)) * math.cos(a), (R_ + r * math.cos(b)) * math.sin(a), r * math.sin(b))) for b in [2 * pi * j / m for j in range(m)]] for a in [2 * pi * i / n for i in range(n)]]
        for i in range(n):
            for j in range(m): bm.faces.new((g[i][j], g[(i + 1) % n][j], g[(i + 1) % n][(j + 1) % m], g[i][(j + 1) % m]))
    return put(mesh(f), c, k, p, rot, s)
def G(pts, h, c, p=(0, 0, 0), rot=(0, 0, 0), k='matt', bev=.02):  # Umriss in x/z, nach hinten um h verdickt
    def f(bm):
        face = bm.faces.new([bm.verts.new((x, -h / 2, z)) for x, z in pts]); e = bmesh.ops.extrude_face_region(bm, geom=[face])
        bmesh.ops.translate(bm, vec=(0, h, 0), verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)])
        if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=1, affect='EDGES')
    return put(mesh(f), c, k, p, rot)
# Teile zusammenfügen. ao: unten etwas dunkler, das ersetzt weiche Schatten
def done(name, ao=.3, scale=1):
    global parts
    bpy.context.view_layer.update()
    lo = min((o.matrix_world @ v.co).z for o in parts for v in o.data.vertices); hi = max((o.matrix_world @ v.co).z for o in parts for v in o.data.vertices)
    for o in parts:
        me = o.data; col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); base = lin(o['c']); leucht = me.materials[0].name not in GLATT
        for f in me.polygons:
            v = 1 + (random.random() * 2 - 1) * o['vary']
            for li in f.loop_indices:
                z = (o.matrix_world @ me.vertices[me.loops[li].vertex_index].co).z; g = 1 if leucht or not ao else 1 - ao * (1 - min(1, (z - lo) / max(.001, hi - lo) * 1.5))
                col.data[li].color = [min(1, b * v * g) for b in base] + [1]
        me.color_attributes.active_color = col
        me.polygons.foreach_set('use_smooth', [not o.get('flat')] * len(me.polygons))
        if not o.get('flat'): me.set_sharp_from_angle(angle=.75)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    o = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if scale != 1: o.scale = (scale,) * 3; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.name = name; o.data.name = name; made.append(o); parts = []; return o
def slim(path):  # Farben und Normalen als Bytes statt Kommazahlen: ein gutes Drittel kleiner
    import json, struct, numpy as np
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); bin_ = d[28 + n:]
    small = {a: k for m in j['meshes'] for q in m['primitives'] for k, a in q['attributes'].items() if k != 'POSITION'}; out = b''; views = []
    for i, a in enumerate(j['accessors']):
        v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); raw = bin_[o:o + v['byteLength']]; nv = {'buffer': 0, 'byteOffset': len(out)}
        if small.get(i) == 'NORMAL':
            q = np.frombuffer(raw, '<f4').reshape(-1, 3); w = np.zeros((len(q), 4), 'i1'); w[:, :3] = np.round(q * 127); raw = w.tobytes(); a.update(componentType=5120, normalized=True); nv['byteStride'] = 4
        elif small.get(i) == 'COLOR_0':
            raw = np.round(np.frombuffer(raw, '<u2') / 257).astype('u1').tobytes(); a.update(componentType=5121, normalized=True); nv['byteStride'] = 4
        if 'target' in v: nv['target'] = v['target']
        nv['byteLength'] = len(raw); out += raw + b'\0' * (-len(raw) % 4); a['bufferView'] = len(views); a.pop('byteOffset', None); views.append(nv)
    j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(out)}]
    for k in ('extensionsUsed', 'extensionsRequired'): j[k] = sorted({*j.get(k, []), 'KHR_mesh_quantization'})
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + out)
def export(file):
    global made
    bpy.ops.object.select_all(action='DESELECT')
    for o in made: o.select_set(True)
    n = sum(len(o.data.polygons) for o in made)
    bpy.ops.export_scene.gltf(filepath=os.path.join(DIR, file), export_format='GLB', use_selection=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=False, export_animations=False, export_yup=True, export_materials='EXPORT')
    slim(os.path.join(DIR, file)); [print(o.name, sum(len(f.vertices) - 2 for f in o.data.polygons), [round(v, 2) for v in o.dimensions]) for o in made]; print('FERTIG', file, len(made), 'Modelle', n, 'Flächen', os.path.getsize(os.path.join(DIR, file)) // 1024, 'KB')
def begin(seed):
    global parts, made
    bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(seed); parts, made = [], []

def text(s, k, p, size, tube=0, thick=.03, fett=.012, abstand=1.08, seite='CENTER'):  # Röhren entlang der Buchstaben oder flache Schrift
    cu = bpy.data.curves.new('s', 'FONT'); cu.body = s; cu.size = size; cu.align_x = seite; cu.align_y = 'CENTER'; cu.space_character = abstand; cu.offset = fett; cu.resolution_u = 3
    if tube: cu.fill_mode = 'NONE'; cu.bevel_depth = tube; cu.bevel_resolution = 1
    else: cu.extrude = thick
    o = bpy.data.objects.new('s', cu); bpy.context.scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); me.materials.clear()
    return put(me, '#ffffff', k, p, (pi / 2, 0, 0))
def warn(p, s, n, achse=2):  # schwarz-gelbe Streifen
    for i in range(n):
        q, t = list(p), list(s); t[achse] = s[achse] / n; q[achse] = p[achse] - s[achse] / 2 + t[achse] * (i + .5); B(q, t, ('#f2b61c', '#17181d')[i % 2], .01, seg=1)

begin(7)
OR, GR = '#ff7a47', '#35f08f'

# ================= Pfandautomat: Mitte unten = Ursprung, Einwurf bei (0, -.62, 1.55) =================
B((0, .02, 1.56), (1.9, 1.1, 2.9), '#2c3342', .12, seg=3, k='glanz')
B((0, -.54, 1.42), (1.62, .1, 2.42), '#b9c4d0', .045, seg=3, k='glanz')
for x in (-.78, .78):
    for y in (-.38, .42): Z((x, y, 0), .09, .16, '#17181d', 12)
B((0, 0, .17), (1.8, 1.02, .12), '#17181d', .03)
# Leuchtkasten oben
B((0, -.02, 3.12), (2.04, 1.24, .5), '#1a1e29', .1, seg=3, k='glanz'); B((0, -.625, 3.12), (1.8, .05, .36), '#ff7a47', .02, k='kasten')
text('PFAND', 'kastenschrift', (0, -.665, 3.12), .36, 0, .012, .014, 1.12)
# Anzeige: Rahmen, die Ziffern malt szene.js darauf
B((0, -.6, 2.32), (1.46, .1, .62), '#101218', .05, seg=3, k='glanz')
# Einwurf: Trichterkragen mit Leuchtring
L([(.56, 0), (.55, .05), (.5, .08), (.42, .085), (.33, .03), (.29, -.01)], '#2c3342', (0, -.585, 1.55), 36, (pi / 2, 0, 0), 'glanz')
Z((0, -.592, 1.55), .32, .004, '#030305', 28, (pi / 2, 0, 0), b=.001)
O((0, -.668, 1.55), .455, .035, '#ffffff', (pi / 2, 0, 0), 'ring', 40, 8)
for i in range(3): O((0, -.6, 1.55), .27 - i * .07, .008, ('#3a4150', '#242936', '#151820')[i], (pi / 2, 0, 0), 'metall', 24, 5)
for a in range(4): Z((math.cos(a * pi / 2 + pi / 4) * .6, -.588, 1.55 + math.sin(a * pi / 2 + pi / 4) * .6), .025, .02, '#7d8794', 8, (pi / 2, 0, 0), 'metall', b=.005)
# Bonschlitz mit heraushängendem Bon, Knopf, Piktogramm
B((.5, -.61, .86), (.46, .06, .2), '#17181d', .02, k='glanz'); B((.5, -.645, .89), (.34, .02, .025), '#000000', .004)
def bon(bm):
    v = [[bm.verts.new((x, -.655 - .05 * math.sin(i * .55), .89 - i * .055)) for x in (-.13, .13)] for i in range(7)]
    for a, b in zip(v, v[1:]): bm.faces.new((a[0], a[1], b[1], b[0]))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=.006)
put(mesh(bon), '#fffdf2', 'matt', (.5, 0, 0))
for i in range(4): B((.47 + (.02 if i % 2 else 0), -.655 - .05 * math.sin((i + 1.5) * .55) - .008, .89 - (i + 1.5) * .055), (.16 - .04 * (i % 2), .004, .012), '#55585f', 0)
Z((-.52, -.585, .9), .125, .05, '#17181d', 20, (pi / 2, 0, 0), 'glanz'); Z((-.52, -.625, .9), .09, .04, '#35f08f', 20, (pi / 2, 0, 0), 'neon-gruen', b=.015)
B((-.52, -.6, 1.1), (.2, .02, .03), '#35f08f', .005, k='neon-gruen')
# Klappe unten mit Dosenbild
B((0, -.6, .47), (1.42, .04, .46), '#8e9aa8', .02, k='glanz'); B((.6, -.63, .47), (.05, .05, .2), '#17181d', .015); Z((-.62, -.62, .6), .025, .02, '#e8edf2', 10, (pi / 2, 0, 0), 'metall')
Z((-.1, -.62, .47), .085, .012, OR, 16, (pi / 2, 0, 0), 'glanz', b=.003)
for x in (-.32, .12):
    B((x, -.625, .46), (.13, .014, .26), OR if x < 0 else '#1f9d5f', .03, k='glanz'); B((x, -.632, .6), (.09, .014, .02), '#e8edf2', .004)
for i in range(7): B((0, .575, .9 + i * .16), (1.3, .03, .06), '#17181d', .01)
for x in (-.96, .96):
    for i in range(6): B((x, .12, .7 + i * .1), (.03, .6, .04), '#12141b', .01)
    B((x, .05, 2.0), (.03, .7, .8), '#ff7a47' if x < 0 else '#1f9d5f', .02, k='glanz')
T([(-.93, -.5, .28), (-.93, -.5, 1.4), (-.93, -.5, 2.8)], .042, OR, 'neon-orange', 12); T([(.93, -.5, .28), (.93, -.5, 1.4), (.93, -.5, 2.8)], .042, GR, 'neon-gruen', 12)
for x in (-.93, .93):
    for z in (.27, 1.54, 2.81): Z((x, -.5, z - .04), .062, .08, '#c4ccd6', 12, k='metall', b=.01)
Z((.62, .1, 3.36), .09, .05, '#17181d', 14); Z((.62, .1, 3.41), .075, .16, '#ffffff', 14, k='rundum', b=.04)
T([(.4, .55, .5), (.7, .75, .1), (.5, 1.2, .03), (.9, 1.7, .03)], .03, '#17181d')
done('automat', .22)

# ================= Leuchtschrift, Mitte = Ursprung =================
text('PFAND-', 'schrift-orange', (.42, 0, 0), 1.5, .048, fett=.025, seite='RIGHT'); done('schrift-orange', 0)
text('CHAOS', 'schrift-gruen', (.46, 0, 0), 1.5, .048, fett=.025, seite='LEFT'); done('schrift-gruen', 0)

# ================= Halle =================
ST, DK = '#3a4152', '#1b1f2a'
def traeger(p, l, achse):
    for dz, b in ((-.22, .34), (.22, .34), (0, .07)):
        h = .06 if dz else .42; B((p[0], p[1], p[2] + dz), (l, b, h) if achse == 'x' else (b, l, h), ST, .012, seg=1)
for y in (14, 9.5, 5, .5, -4): traeger((-1, y, 10.1), 28, 'x')
for x in (-10, -2.5, 5, 12.6): traeger((x, 5, 10.45), 22, 'y')
for x, y in ((12.8, 4.3), (12.8, 14.6), (2.6, 14.6)):
    B((x, y, 5), (.44, .44, 10), ST, .05); warn((x, y, .85), (.5, .5, 1.5), 6); B((x, y, .06), (.8, .8, .12), DK, .03)
# Rolltor hinten, ein Stück heruntergelassen
Z((2.9, 14.25, 6.75), .42, 9.6, '#4b5468', 20, (0, pi / 2, 0), 'metall'); B((7.7, 14.1, 6.75), (9.8, .08, .8), '#2c3342', .03)
for i in range(2): B((7.7, 14.42, 6.3 - i * .24), (9.5, .07, .22), '#66718a', .03, k='metall')
B((7.7, 14.42, 5.88), (9.5, .12, .14), '#f2b61c', .02)
for x in (2.95, 12.45): B((x, 14.42, 3.2), (.14, .24, 6.4), '#4b5468', .02, k='metall')
# Seitentor, durch das der LKW fährt
Z((12.9, 4.5, 6.75), .4, 9.9, '#4b5468', 18, (-pi / 2, 0, 0), 'metall')
for i in range(2): B((12.95, 9.45, 6.25 - i * .24), (.07, 9.7, .22), '#66718a', .03, k='metall')
B((12.95, 9.45, 5.8), (.12, 9.7, .12), '#f2b61c', .02)
# Hängelampen
for x, y, l in ((3.2, 3, 3.4), (8.6, 3.4, 3.4), (7, 10.5, 3.4), (-8.5, 12, 3.4)):
    B((x, y, 9.12), (l, .42, .14), '#aab4c0', .04, k='glanz')
    for d in (-.1, .1): Z((x - l / 2 + .12, y + d, 9.02), .045, l - .24, '#ffffff', 8, (0, pi / 2, 0), 'licht', b=.01)
    for d in (-l * .38, l * .38): T([(x + d, y, 9.2), (x + d, y, 10.1)], .012, DK, n=4)
# Neonröhren an Pfosten und Wand
for x, y, k, c in ((2.9, 14.3, 'neon-orange', OR), (12.42, 14.3, 'neon-gruen', GR), (12.5, 4.1, 'neon-orange', OR)):
    Z((x, y - .1, 1.8), .05, 3.6, c, 10, k=k, b=.02); Z((x, y - .1, 1.68), .08, .14, '#c4ccd6', 10, k='metall'); Z((x, y - .1, 5.38), .08, .14, '#c4ccd6', 10, k='metall')
Z((-14.4, 14.3, 7.6), .05, 16.4, GR, 10, (0, pi / 2, 0), 'neon-gruen', b=.02)
Z((-14.85, 14.3, 7.6), .05, 13, OR, 10, (pi / 2, 0, 0), 'neon-orange', b=.02)
# Rohre an der Rückwand
for z, r, c in ((8.4, .13, '#7b4a35'), (8.85, .09, '#4b5468')):
    T([(-14.9, 14.35, z), (-6, 14.35, z), (2.3, 14.35, z)], r, c, 'metall', 10)
    for x in (-12, -7, -2, 1.5): Z((x - .1, 14.35, z), r + .03, .2, '#c4ccd6', 10, (0, pi / 2, 0), 'metall')
T([(-13.9, 14.35, 8.4), (-13.9, 14.35, 4), (-13.9, 14.35, 0)], .12, '#7b4a35', 'metall', 10)

# Werkzeugwand über der Werkbank (wird sichtbar, wenn der Berg schrumpft)
B((-9.6, 14.42, 4.9), (6.6, .1, 3.2), '#8a6a45', .03); B((-9.6, 14.38, 4.9), (6.3, .06, 2.9), '#a8835a', .01)
def schluessel(x, z, s, c):
    B((x, 14.28, z), (.13 * s, .06, 1.1 * s), c, .02, k='metall'); O((x, 14.28, z - .6 * s), .14 * s, .05 * s, c, (pi / 2, 0, 0), 'metall', 14, 6)
    for d in (-1, 1): B((x + d * .11 * s, 14.28, z + .64 * s), (.09 * s, .06, .26 * s), c, .02, (0, d * -.2, 0), 'metall')
for i, s in enumerate((1.25, 1.05, .9, .75, .6)): schluessel(-12.2 + i * .5, 4.9, s, '#c4ccd6')
B((-9.1, 14.26, 5.0), (.12, .1, 1.4), '#c98b4c', .04); B((-9.1, 14.24, 5.75), (.66, .2, .26), '#55606f', .05, k='metall')
G([(0, 0), (1.7, .16), (1.7, .5), (0, .62)], .04, '#c4ccd6', (-8.4, 14.28, 5.3), k='metall'); B((-8.55, 14.26, 5.62), (.5, .1, .7), OR, .08)
for i, c in enumerate((OR, GR, '#4fd0e6', '#ffcf5a')): Z((-8.3 + i * .36, 14.26, 4.3), .075, .36, c, 10, k='glanz'); Z((-8.3 + i * .36, 14.26, 3.75), .022, .56, '#c4ccd6', 6, k='metall')
O((-6.9, 14.26, 4.2), .34, .06, '#17181d', (pi / 2, 0, 0)); O((-6.9, 14.22, 4.2), .3, .05, OR, (pi / 2, 0, 0))
B((-9.6, 13.6, 1.75), (6.8, 1.5, .2), '#a8835a', .04)
for x in (-12.7, -6.5): B((x, 13.6, .85), (.25, 1.3, 1.65), '#2c3342', .03)
B((-11.4, 13.5, .95), (2.0, 1.2, 1.4), '#c8452f', .05, k='glanz')
for i in range(4): B((-11.4, 12.88, .45 + i * .33), (1.8, .06, .28), '#e0583c', .02, k='glanz'); B((-11.4, 12.83, .5 + i * .33), (.8, .05, .05), '#c4ccd6', .01, k='metall')
B((-7.5, 13.3, 2.05), (.5, .5, .4), '#3f6fa8', .06, k='metall'); B((-7.5, 13.05, 2.35), (.6, .2, .22), '#3f6fa8', .03, k='metall'); B((-7.5, 13.4, 2.35), (.6, .2, .22), '#3f6fa8', .03, k='metall')
for i, c in enumerate(('#ffcf5a', '#4fd0e6', OR)): Z((-10 + i * .55, 13.6, 1.85), .22, .42, '#9aa5b3', 16, k='metall'); Z((-10 + i * .55, 13.6, 2.02), .224, .16, c, 16)
# Regal
for x in (-5.4, -1.6):
    for y in (13.2, 14.2): B((x, y, 2.6), (.12, .12, 5.2), '#4a7fb5', .02)
for z in (.5, 2.0, 3.5, 5.0): B((-3.5, 13.7, z), (4.0, 1.2, .1), '#8b96a5', .02, k='metall')
for x, z, b, h, c in ((-4.7, .5, 1.1, .9, '#b88a55'), (-3.3, .5, 1.3, 1.1, '#a87a48'), (-2.2, .5, .8, .7, '#2f8f5b'), (-4.6, 2, 1.2, .8, '#c8452f'), (-3.2, 2, 1, 1, '#b88a55'), (-4.9, 3.5, .8, 1, '#b88a55'), (-2.4, 3.5, 1.2, .7, '#3f6fa8'), (-3.4, 5, 1.8, .8, '#a87a48')):
    B((x, 13.6, z + .05 + h / 2), (b, .9, h), c, .04, vary=.05); B((x, 13.13, z + .05 + h * .6), (b * .4, .02, h * .3), '#eee6d4', 0)
for i in range(5): Z((-2.6 + i * .24, 13.4, 2.05), .1, .5, (OR, GR, '#4fd0e6', '#2c3342', OR)[i], 10, k='glanz')

def reifen(p, r=.72, rot=(0, 0, 0)):
    o = [L([(r * .56, -.13), (r * .62, -.2), (r * .92, -.2), (r, -.12), (r, .12), (r * .92, .2), (r * .62, .2), (r * .56, .13)], '#1d1e24', p, 26, rot)]
    for i in range(3): O(Vector(p) + (Vector((0, 0, (i - 1) * .08))), r * 1.0, .018, '#0e0f13', rot, n=26, m=4)
for i in range(4): reifen((.9 + (i % 2) * .08, 13.2, .22 + i * .42))
reifen((1.9, 12.6, .75), .74, (pi / 2 - .22, 0, .5))
for i in range(3): reifen((-9.4 + (i % 2) * .07, -2.6, .22 + i * .42), .7)

def karton(p, s, w, offen=False, c='#b88a55'):
    m = lambda d: Vector(p) + Vector((d[0] * math.cos(w) - d[1] * math.sin(w), d[0] * math.sin(w) + d[1] * math.cos(w), d[2]))
    B(m((0, 0, s[2] / 2)), s, c, .02, (0, 0, w), vary=.04); B(m((0, 0, s[2] * .5)), (s[0] * .16, s[1] + .012, s[2] + .012), '#d9c08a', .01, (0, 0, w))
    B(m((s[0] * .27, -s[1] / 2 - .006, s[2] * .3)), (s[0] * .26, .01, s[2] * .26), '#f1ead8', 0, (0, 0, w))
    if offen:
        for d in (-1, 1): B(m((d * s[0] * .62, 0, s[2] + .1)), (s[0] * .34, s[1] * .96, .02), c, .005, (0, d * -.6, w))
karton((-10.9, -2.0, 0), (1.5, 1.2, 1.1), .2); karton((-10.7, -2.1, 1.1), (1.1, 1, .8), -.15, True); karton((11.6, 3.4, 0), (1.3, 1.1, 1), -.1); karton((11.55, 3.4, 1), (1, .9, .75), .25, True); karton((4.2, 13.3, 0), (1.2, 1, .9), .3)

def tonne(p, c, w=0):
    m = lambda x, y, z: (p[0] + x * math.cos(w) - y * math.sin(w), p[1] + x * math.sin(w) + y * math.cos(w), z)
    def f(bm):
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: k = .84 if v.co.z < 0 else 1; v.co = Vector((v.co.x * .95 * k, v.co.y * 1.0 * k, v.co.z * 1.45))
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=.07, segments=2, affect='EDGES')
    put(mesh(f), '#363c4a', 'matt', m(0, 0, .86), (0, 0, w))
    B(m(0, 0, 1.63), (1.04, 1.1, .1), c, .045, (0, 0, w), 'glanz'); B(m(0, -.05, 1.7), (.8, .8, .07), c, .03, (0, 0, w), 'glanz'); B(m(0, .6, 1.5), (.9, .08, .08), '#17181d', .03, (0, 0, w))
    for i in (-1, 1): Z(m(i * .42 - .06 * math.cos(w), .42, .2), .2, .12, '#17181d', 16, (0, pi / 2, w))
    B(m(0, -.49, 1.0), (.5, .02, .34), '#eef2f5', .01, (0, 0, w)); B(m(0, -.5, 1.0), (.12, .02, .22), c, .02, (0, 0, w))
tonne((11.5, 1.75), OR, -.35); tonne((12.55, 1.3), '#1f9d5f', -.45); tonne((-11.9, .9), '#d8b024', .5)

# Kleinkram: Fass, Leitkegel, Kabel, Ghettoblaster, Kabeltrommel
L([(0, 0), (.5, 0), (.52, .04), (.48, .08), (.48, .5), (.51, .54), (.48, .58), (.48, 1.05), (.51, 1.09), (.48, 1.13), (.48, 1.55), (.52, 1.6), (.48, 1.62), (.46, 1.57), (0, 1.57)], '#2f6f9f', (11.6, 13.4, 0), 24, k='glanz')
def kegel(x, y):
    B((x, y, .03), (.62, .62, .06), '#17181d', .02); L([(.23, .06), (.045, .85), (0, .86)], '#ff6a2a', (x, y, 0), 18); L([(.178, .32), (.131, .52)], '#ffffff', (x, y, 0), 18); L([(.112, .6), (.086, .72)], '#ffffff', (x, y, 0), 18)
kegel(3.6, 11.6); kegel(12.0, 11.9); kegel(-8.2, -3.5)
T([(6.9, 2.2, .03), (8.5, 2.9, .03), (9.6, 2.6, .03), (10.4, 3.6, .03), (12.6, 4.0, .03), (12.6, 4.2, .6), (12.6, 4.2, 3)], .035, '#0e0f13')
T([(9.6, 1.0, .03), (10.6, 2.3, .03), (11.0, 3.9, .03), (12.6, 3.9, .03)], .035, '#ff7a47')
T([(12.5, 4.0, 9.8), (9, 3.6, 8.6), (5, 3.2, 9.0), (3.2, 3, 9.8)], .025, '#0e0f13')
T([(-14, 10, 9.9), (-8, 8, 8.9), (-2, 9, 9.7), (2.6, 14, 9.5)], .03, '#0e0f13')
B((-11.0, -2.0, 2.27), (1.1, .4, .6), '#2c3342', .08, k='glanz')
for d in (-.32, .32): Z((-11.0 + d, -2.2, 2.27), .2, .04, '#c4ccd6', 18, (pi / 2, 0, 0), 'metall'); Z((-11.0 + d, -2.225, 2.27), .15, .03, '#17181d', 16, (pi / 2, 0, 0))
# Sicherungskasten und Schilder
B((1.2, 14.4, 5.4), (1.5, .25, 1.9), '#8b96a5', .05, k='glanz'); G([(-.34, -.3), (.34, -.3), (0, .34)], .03, '#f2b61c', (1.2, 14.26, 5.5)); G([(.06, .2), (-.12, -.05), (0, -.04), (-.06, -.22), (.13, .03), (.01, .02)], .02, '#17181d', (1.2, 14.23, 5.48), bev=0)

# Draußen: Laterne, Zaun, Hecke, Bordstein
B((9.6, 26, .15), (.7, .7, .3), '#3a4152', .05); T([(9.6, 26, 0), (9.6, 26, 3), (9.6, 26, 5.3), (9.2, 25.4, 5.75), (8.4, 24.4, 5.75)], .11, '#3a4152', 'metall', 10); B((8.2, 24.1, 5.7), (.55, 1.2, .2), '#2c3342', .06); B((8.2, 24.1, 5.59), (.42, 1.0, .05), '#ffffff', .01, k='laterne')
for i in range(26):
    x = -6 + i * 1.5; G([(-.3, 0), (.3, 0), (.3, 2.1), (0, 2.45), (-.3, 2.1)], .08, '#4a3f3a', (x, 33, .1), bev=0); G([(-.3, 0), (.3, 0), (.3, 2.0), (0, 2.35), (-.3, 2.0)], .08, '#42383a', (x + .75, 33.05, .1), bev=0)
B((13, 33.15, 1.7), (40, .1, .16), '#3a3134', 0)
for i in range(9): R((-4 + i * 1.1 + 18 * (i > 3), 30.8 + (i % 3) * .5, .7), 1.1, '#2b4a38', .35, 2.2, (1, 1, 1.05), 2)
B((13, 29, .08), (44, .4, .2), '#5b6374', .04)
done('garage', 0)
export('garage.glb')

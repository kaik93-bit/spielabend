# 3D-Modelle für den Staubsauger-Simulator. Aufruf:
# blender -b --factory-startup -P assets/quelle/sauger.py -- zielordner [name ...]
# Jede Sache ist ein Objekt mit Eckenfarben und höchstens drei Materialien: matt, glanz, leucht.
# Vorne ist -y (im Spiel +z), Maße in Metern der Spielfläche (40 x 30).
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, noise
A = sys.argv[sys.argv.index('--') + 1:]
DIR, ONLY = A[0], A[1:]
pi = math.pi
parts, made = [], []

def lin(h):
    v = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v]
def material(kind):
    m = bpy.data.materials.get(kind)
    if not m:
        m = bpy.data.materials.new(kind); m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = {'matt': .85, 'glanz': .3, 'leucht': .5}[kind]
        a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; m.node_tree.links.new(a.outputs[0], b.inputs['Base Color'])
        if kind == 'leucht': m.node_tree.links.new(a.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1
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
def eyes(p, d, r, look=(0, 0), angry=False, pupil=.5):
    for s in (-1, 1):
        S((p[0] + s * d, p[1], p[2]), r, '#ffffff', (1, .6, 1), 'glanz', 16)
        S((p[0] + s * d + look[0] * r, p[1] - r * .45, p[2] + look[1] * r), r * pupil, '#14121c', (1, .5, 1), 'glanz', 12)
        if angry: B((p[0] + s * d, p[1] - r * .45, p[2] + r * .95), (r * 2.2, r * .5, r * .42), '#14121c', r * .15, (0, s * -.42, 0))

# Teile zusammenfügen. ao: unten etwas dunkler, das ersetzt weiche Schatten
def done(name, ao=.34, scale=1, group=None):
    global parts
    bpy.context.view_layer.update()
    lo = min((o.matrix_world @ v.co).z for o in parts for v in o.data.vertices); hi = max((o.matrix_world @ v.co).z for o in parts for v in o.data.vertices)
    for o in parts:
        me = o.data; col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); base = lin(o['c']); leucht = me.materials[0].name == 'leucht'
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
    slim(os.path.join(DIR, file)); print('FERTIG', file, len(made), 'Modelle', n, 'Flächen', os.path.getsize(os.path.join(DIR, file)) // 1024, 'KB')
def begin(seed):
    global parts, made
    bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(seed); parts, made = [], []
want = lambda n: not ONLY or n in ONLY
rnd = random.uniform

# ================= Sauger, Roboter, Hüte =================
if want('basis'):
    begin(1)
    # In der Farbe des Spielers: weiß gebaut, im Spiel eingefärbt
    L([(0, .2), (.5, .2), (.62, .28), (.64, .42), (.56, .56), (.4, .64), (0, .66)], '#ffffff', (0, .12, 0), 28, k='glanz', s=(.92, 1.12, 1))
    B((0, -.98, .2), (1.12, .34, .2), '#ffffff', .08, k='glanz', seg=3)
    done('sauger-farbe', .15)
    O((0, .12, .34), .585, .045, '#23222e', s=(.95, 1.13, 1), n=32)
    for x in (-.5, .5):
        for y, r in ((.5, .26), (-.32, .17)):
            Z((x + (.07 if x > 0 else -.07) - .07, y, r), r, .14, '#23222e', 20, (0, pi / 2, 0), b=.04); Z((x + (.075 if x > 0 else -.075) - .08, y, r), r * .5, .16, '#dfe6ec', 14, (0, pi / 2, 0), 'glanz')
    T([(0, -.42, .44), (0, -.7, .52), (0, -.86, .36), (0, -.96, .26)], .11, '#3a3948', n=12)
    for i in range(5): t = i / 4; O((0, -.5 - .36 * t, .49 - .06 * t * t * 2), .115, .02, '#23222e', (pi / 2 - .5 - t * .6, 0, 0), n=16, m=6)
    B((0, -1.16, .12), (1.2, .06, .1), '#23222e', .02); B((0, -1.0, .315), (.7, .14, .03), '#ffcf5a', .012, k='glanz')
    for x in (-.3, .3): Z((x, -.5, .46), .085, .1, '#dfe6ec', 14, (pi / 2, 0, 0), 'glanz'); S((x, -.6, .46), .068, '#fff2b8', (1, .4, 1), 'leucht', 12)
    B((0, .62, .8), (.5, .1, .46), '#23222e', .05); B((0, .3, .66), (.52, .5, .08), '#3a3948', .04)
    S((0, .92, .56), .3, '#e8c98a', (1, .75, 1.1)); Z((0, .74, .56), .15, .12, '#23222e', 14, (-pi / 2, 0, 0)); B((0, 1.13, .6), (.24, .03, .16), '#fff6e3', .01)
    T([(0, -.2, .6), (0, -.26, .82), (0, -.22, .95)], .03, '#23222e'); O((0, -.2, .96), .15, .028, '#23222e', (.5, 0, 0), n=18, m=6)
    done('sauger-teile', .2)
    L([(0, .05), (.42, .05), (.46, .1), (.46, .2), (.4, .27), (0, .29)], '#f2f5f7', n=26, k='glanz'); O((0, 0, .13), .455, .03, '#23222e', n=26, m=6)
    Z((0, .06, .28), .13, .06, '#ff7a47', 16, k='glanz'); eyes((0, -.4, .2), .13, .09)
    done('roboter', .2)
    # Hüte in Einheiten der Figur: Kopf Mitte z .96, Radius .27
    cap = [(0, 1.27), (.12, 1.255), (.22, 1.17), (.262, 1.08), (.268, 1.03), (.24, 1.03)]
    L(cap, '#f4f1e8', n=20); L([(0, 0), (.22, 0), (.23, .012), (.2, .03), (0, .03)], '#e63b2e', (0, -.22, 1.035), 18, (.1, 0, 0), s=(1, .95, 1)); S((0, 0, 1.27), .03, '#e63b2e'); done('hut-1', 0)
    L([(0, 1.12), (.3, 1.12), (.34, 1.135), (.3, 1.16), (.2, 1.16)], '#2b2939', n=22); L([(.195, 1.14), (.19, 1.24), (.21, 1.5), (.2, 1.52), (0, 1.52)], '#2b2939', n=22); L([(.2, 1.15), (.198, 1.23), (.18, 1.23)], '#e63b2e', n=22); done('hut-2', 0)
    L([(0, 1.29), (.13, 1.27), (.23, 1.19), (.272, 1.08), (.2, 1.06)], '#f0a63a', n=20); O((0, 0, 1.08), .262, .045, '#ffc35c', n=22); R((0, 0, 1.31), .09, '#fff3d6', .15, 4); done('hut-3', 0)
    L([(.19, 1.17), (.17, 1.19), (0, 1.56)], '#ff4f8b', n=18, rot=(0, .14, 0), p=(-.16, 0, .01)); O((.03, 0, 1.31), .118, .016, '#ffd23f', (0, .14, 0)); S((.06, 0, 1.56), .05, '#63d6e0'); done('hut-4', 0)
    L([(.22, 1.12), (.235, 1.14), (.225, 1.27), (.2, 1.28)], '#ffffff', n=20)
    for i in range(6): S((math.cos(i * pi / 3) * .15, math.sin(i * pi / 3) * .15, 1.37), .13, '#ffffff', n=12)
    S((0, 0, 1.43), .16, '#ffffff'); done('hut-5', .1)
    L([(0, 1.14), (.3, 1.13), (.42, 1.17), (.43, 1.19), (.3, 1.16), (.2, 1.17)], '#c98b4c', n=24, s=(1, .85, 1)); L([(.215, 1.15), (.2, 1.25), (.17, 1.37), (.1, 1.4), (0, 1.35)], '#c98b4c', n=20); L([(.222, 1.16), (.214, 1.21), (.2, 1.21)], '#5a3216', n=20); done('hut-6', 0)
    L([(0, 1.245), (.14, 1.215), (.235, 1.13), (.276, 1.0), (.25, 1.0)], '#2f5d9e', n=20)
    for i in range(7): a = i * 2.4; S((math.cos(a) * .19, math.sin(a) * .19, 1.165), .022, '#ffffff', n=8)
    S((0, .29, 1.02), .05, '#3a6db4'); B((.05, .34, .95), (.07, .03, .16), '#264d85', .012, (.4, .3, 0)); B((-.05, .34, .95), (.07, .03, .16), '#264d85', .012, (.4, -.3, 0)); done('hut-7', 0)
    def crown(bm):
        n = 30; lo = [bm.verts.new((.235 * math.cos(2 * pi * i / n), .235 * math.sin(2 * pi * i / n), 1.13)) for i in range(n)]
        hi = [bm.verts.new((.265 * math.cos(2 * pi * i / n), .265 * math.sin(2 * pi * i / n), 1.25 + .15 * abs(((i / 6) % 1) * 2 - 1))) for i in range(n)]
        for i in range(n): bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
        e = bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=.025)
    put(mesh(crown), '#ffcf2e', 'glanz'); O((0, 0, 1.14), .24, .024, '#f2a900', k='glanz')
    for i in range(5): a = 2 * pi * i / 5; S((math.cos(a) * .262, math.sin(a) * .262, 1.41), .028, '#ffcf2e', k='glanz', n=8); S((math.cos(a + .63) * .25, math.sin(a + .63) * .25, 1.2), .024, ('#e63b2e', '#3fb6ff', '#3fdc8a')[i % 3], k='glanz', n=8)
    done('krone', 0)
    T([(-.29, 0, .98), (-.3, 0, 1.2), (0, 0, 1.38), (.3, 0, 1.2), (.29, 0, .98)], .03, '#c9c6da', 'glanz')
    for s in (-1, 1): Z((s * .25 - (.0 if s > 0 else .09), 0, .95), .11, .09, '#f0ede4', 16, (0, pi / 2, 0)); Z((s * .3 - (0 if s > 0 else .06), 0, .95), .065, .06, '#e63b2e', 14, (0, pi / 2, 0), 'glanz')
    done('kopfhoerer', 0)
    export('basis.glb')

# ================= 1 Keller =================
if want('keller'):
    begin(2)
    R((0, 0, .25), .24, '#8d8794', .35, 2.6, sub=3, vary=.05)['flat'] = 0
    for i in range(26): a, h = i * 2.4, .06 + i % 9 * .055; w = math.sqrt(max(.02, .07 - (h - .25) ** 2)); T([(math.cos(a) * w, math.sin(a) * w, h), (math.cos(a + .3) * (w + .09), math.sin(a + .3) * (w + .09), h + .05), (math.cos(a + .8) * (w + .1), math.sin(a + .8) * (w + .1), h - .01)], .014, ('#a8a1b0', '#79737f')[i % 2], n=4)
    eyes((0, -.23, .3), .075, .062); done('wollmaus')
    for i in range(4):
        x, y = ((-.12, .05), (.13, .1), (.02, -.14), (-.02, .16))[i]
        R((x, y, .06 + i * .03), .17, ('#ffc845', '#f5b32e', '#ffd866', '#f0a324')[i], .12, 2, (1, .8, .2), 2, rot=(rnd(-.5, .5), rnd(-.5, .5), rnd(0, 3)), vary=.06)
    done('chips', .2)
    G([(-.34, .02), (-.3, -.1), (.02, -.1), (.13, .02), (.13, .5), (-.1, .5), (-.1, .16)], .16, '#ff5a78', (0, 0, .13), bev=.05); B((.015, 0, .62), (.27, .2, .1), '#ffffff', .04); B((.015, 0, .5), (.26, .19, .05), '#ffffff', .02); S((-.3, 0, .05), .1, '#ffffff', (1, .95, 1)); done('socke')
    B((0, 0, .19), (.72, .38, .32), '#2f8fff', .025, k='glanz')
    for x in (-.22, 0, .22):
        for y in (-.09, .09): Z((x, y, .35), .07, .075, '#2f8fff', 12, k='glanz', b=.012)
    done('stein')
    L([(0, .02), (.2, .02), (.25, .07), (.25, .74), (.2, .83), (.19, .85), (.16, .83), (0, .83)], '#dfe6ec', n=20, k='glanz'); L([(.252, .14), (.256, .15), (.256, .66), (.252, .67)], '#e63b2e', n=20, k='glanz'); L([(.258, .3), (.26, .31), (.26, .46), (.258, .47)], '#fff6e3', n=20); B((0, -.05, .85), (.07, .14, .015), '#aeb9c4', .005, k='glanz'); done('dose')
    B((0, 0, .2), (.72, .42, .2), '#35334a', .09, seg=3, k='glanz')
    for s in (-1, 1): S((s * .36, -.14, .17), .2, '#35334a', (.8, 1.35, .75), 'glanz', rot=(0, 0, s * .3)); Z((s * .17, -.1, .28), .085, .09, '#14121c', 14); S((s * .17, -.1, .38), .08, '#4b4964', (1, 1, .5))
    B((-.32, .07, .31), (.17, .055, .05), '#dfe6ec', .012); B((-.32, .07, .31), (.055, .17, .05), '#dfe6ec', .012)
    for a, c in ((0, '#e63b2e'), (1.57, '#ffcf5a'), (3.14, '#2f8fff'), (4.71, '#3ecb7f')): S((.33 + .075 * math.cos(a), .07 + .075 * math.sin(a), .315), .038, c, (1, 1, .7), 'glanz', 10)
    done('controller')
    B((0, 0, .5), (1.2, 1.0, 1.0), '#c99355', .02); B((0, 0, .5), (.16, 1.02, 1.02), '#e8cf9f', .01)
    for s in (-1, 1): B((s * .36, -.0, 1.08), (.62, .96, .03), '#d6a468', .01, (0, s * -.5, 0))
    B((.35, -.505, .3), (.3, .02, .24), '#fff6e3', .005); B((.35, -.52, .32), (.16, .02, .05), '#e63b2e', .003); done('karton')
    B((0, .1, .95), (1.7, 1.0, 1.35), '#7a4a2c', .09, seg=3); B((0, .7, .95), (1.2, .5, 1.0), '#3a2a22', .12); B((-.18, -.41, 1.0), (1.18, .08, 1.02), '#23222e', .06); S((-.18, -.42, 1.0), .6, '#7fe3f0', (.86, .13, .72), 'leucht', 20)
    for z, c in ((1.3, '#ffcf5a'), (1.05, '#dfe6ec')): Z((.62, -.38, z), .09, .1, c, 14, (pi / 2, 0, 0), 'glanz')
    for i in range(4): B((.62, -.405, .82 - i * .08), (.24, .02, .03), '#23222e', .005)
    for s in (-1, 1): B((s * .6, .1, .14), (.12, .5, .28), '#3a2013', .03); T([(s * .05, .2, 1.6), (s * .35, .22, 2.0), (s * .6, .25, 2.4)], .02, '#dfe6ec', 'glanz', 6); S((s * .6, .25, 2.4), .05, '#e63b2e', n=8)
    done('fernseher')
    so, so2 = '#e4572e', '#f27a50'
    B((0, .1, .5), (3.3, 1.4, .5), so, .1, seg=3); B((0, .7, 1.1), (3.3, .42, 1.3), so, .16, seg=3)
    for s in (-1, 1): B((s * 1.65, 0, .75), (.45, 1.55, .95), so, .18, seg=3); B((s * .74, -.05, .85), (1.4, 1.15, .32), so2, .12, seg=3); B((s * .74, .42, 1.3), (1.38, .3, .8), so2, .13, (-.16, 0, 0), seg=3)
    B((-1.0, .15, 1.3), (.65, .24, .62), '#ffcf5a', .12, (-.3, .2, .2), seg=3)
    for x in (-1.5, 1.5):
        for y in (-.5, .7): Z((x, y, 0), .08, .28, '#3a2013', 10)
    done('sofa')
    # Boss
    w = '#eef2f5'
    B((0, 0, 1.65), (2.7, 2.3, 3.0), w, .2, seg=3, k='glanz'); B((0, -1.14, 2.85), (2.4, .1, .42), '#c7d2da', .04); O((0, -1.16, 1.45), .78, .12, '#aeb9c4', (pi / 2, 0, 0), 'glanz', 32, 10); S((0, -1.1, 1.45), .72, '#173a52', (1, .22, 1), 'glanz', 24)
    for i in range(9): a = 2 * pi * i / 9; L([(0, 0), (.1, 0), (0, .3)], '#ffffff', (math.cos(a) * .68, -1.22, 1.45 + math.sin(a) * .68), 6, (0, -a - pi / 2, 0))
    S((0, -1.2, 1.2), .33, '#ff5a78', (1, .3, .7)); eyes((0, -1.2, 2.62), .5, .32, (0, -.1), True)
    for x, c in ((-1.0, '#e63b2e'), (1.0, '#2f8fff')): Z((x, -1.15, 2.85), .12, .12, c, 14, (pi / 2, 0, 0), 'glanz')
    for s in (-1, 1): T([(s * 1.3, 0, 1.9), (s * 1.9, -.2, 2.3), (s * 2.1, -.7, 1.8), (s * 2.0, -1.0, 1.4)], .15, '#8b97a3', n=10); S((s * 2.0, -1.05, 1.3), .3, w); Z((s * .85, 0, 0), .3, .22, '#23222e', 14)
    for i in range(14): S((rnd(-1.1, 1.1), rnd(-.9, .9), 3.2 + rnd(0, .25)), rnd(.15, .34), '#d8f4ff', k='glanz', n=10)
    done('boss')
    # Raum
    B((0, -4, -.16), (74, 50, .1), '#3a2418', 0)
    for i in range(34):
        for j in range(4):
            B((-33 + i * 2 + 1, -26 + j * 12 + (i % 3) * 3.3, -.05), (1.96, 11.94, .1), random.choice(['#66503f', '#6e5744', '#5e4838', '#755d49']), 0, vary=0)
    B((0, 16.2, 5), (70, .6, 11), '#2a6a70', 0); B((0, 15.8, 1.5), (70, .3, 3), '#5d3520', .02); B((0, 15.7, 3.05), (70, .5, .2), '#8a5230', .05); B((0, 15.65, .2), (70, .35, .4), '#3f2415', .03)
    for i in range(36): B((-35 + i * 2, 15.62, 1.5), (.1, .1, 2.9), '#3f2415', .02)
    for s in (-1, 1): B((s * 22.4, 0, 1.5), (.3, 32, 3), '#5d3520', .02); B((s * 22.7, 0, 5), (.6, 34, 11), '#245c62', 0); B((s * 22.3, 0, 3.05), (.5, 32, .2), '#8a5230', .05)
    for x0, x1 in ((-15.5, -7.5), (5.5, 13.5)):
        for z in (4.6, 6.8):
            B(((x0 + x1) / 2, 15.2, z), (x1 - x0, 1.5, .18), '#8a5230', .03); x = x0 + .3
            while x < x1 - 1.1:
                a, h = rnd(.4, 1.0), rnd(.9, 1.75); B((x + a / 2, 15.1, z + .09 + h / 2), (a, 1.0, h), random.choice(['#c93422', '#ffcf5a', '#2262c9', '#fff6e3', '#12805a', '#7b3fa8', '#e4572e']), .04); x += a + .06
    for r, c, y in ((1.35, '#1b1a24', 15.8), (1.15, '#fff6e3', 15.75), (.87, '#c93422', 15.7), (.58, '#fff6e3', 15.65), (.28, '#12805a', 15.6)): Z((-2, y, 6), r, .1, c, 28, (pi / 2, 0, 0))
    B((-19.5, 14.2, 1.6), (3, 2, 3.2), '#dfe6ec', .12, k='glanz'); Z((-19.5, 13.2, 1.5), .9, .12, '#aeb9c4', 24, (pi / 2, 0, 0), 'glanz'); Z((-19.5, 13.12, 1.5), .68, .1, '#173a52', 24, (pi / 2, 0, 0), 'glanz')
    for i in range(6): B((-20.6 + rnd(-.2, .2), 9 - i * 2.4, .7), (1.2, 1.5, 1.4), random.choice(['#c99355', '#b98447', '#d6a468']), .03, (0, 0, rnd(-.2, .2)))
    T([(-30, 15.3, 9), (0, 15.3, 9), (30, 15.3, 9)], .2, '#b0633a', 'glanz', 10); T([(17, 15.3, 9), (17, 15.3, 5), (17, 15.3, 0)], .2, '#b0633a', 'glanz', 10)
    B((20.9, 6, 1.1), (1.6, 6, 2.2), '#8a5230', .06); B((20.9, 6, 2.28), (1.8, 6.3, .16), '#a9683f', .05)
    for i in range(7): Z((20.8, 3.6 + i * .8, 2.35), .17, .75, random.choice(['#12805a', '#7a4a21', '#2262c9']), 12, k='glanz', b=.05); Z((20.8, 3.6 + i * .8, 3.05), .06, .35, '#12805a', 8, k='glanz')
    Z((20.6, -6, 0), .5, .15, '#23222e', 16); T([(20.6, -6, .1), (20.6, -6, 3), (20.6, -6, 5)], .07, '#e8b04a', 'glanz'); L([(.9, 4.6), (.5, 5.8), (.45, 5.8), (.85, 4.6)], '#ffcf5a', (20.6, -6, 0), 20, k='leucht')
    done('kulisse', 0); export('keller.glb')

# ================= 2 Garten =================
if want('garten'):
    begin(3)
    for i, (x, y, c, r) in enumerate(((-.12, 0, '#e8762e', .3), (.14, .08, '#d6a21f', 1.7), (.0, -.14, '#c23b22', 3.0))):
        G([(0, -.24), (.13, -.08), (.16, .06), (.07, .2), (0, .3), (-.07, .2), (-.16, .06), (-.13, -.08)], .03, c, (x, y, .05 + i * .05), (pi / 2 + rnd(-.3, .3), rnd(-.2, .2), r), bev=.008); 
    done('blatt', .1)
    T([(0, 0, 0), (.03, 0, .25), (0, 0, .5)], .025, '#2f9e55', n=6)
    for i in range(7): a = 2 * pi * i / 7; S((math.cos(a) * .15, -.03 * math.sin(a), .52 + math.sin(a) * .15), .1, '#ff6fa5', (1, .5, 1), n=10)
    S((0, -.05, .52), .1, '#ffcf5a', (1, .7, 1), n=12); S((.13, 0, .16), .13, '#39b565', (1, .35, .3), rot=(0, -.5, 0), n=10); S((-.12, 0, .2), .13, '#39b565', (1, .35, .3), rot=(0, .5, 0), n=10); done('blume')
    Z((0, 0, 0), .24, .14, '#5a3216', 14, b=.05); L([(0, .1), (.23, .1), (.26, .2), (.2, .45), (0, .5)], '#2f74ee', n=16); O((0, 0, .27), .235, .025, '#3a2013', n=16, m=6); S((0, 0, .55), .16, '#f2b48c', n=14); S((0, -.08, .45), .16, '#ffffff', (1, .7, 1.15), n=12); S((0, -.17, .54), .045, '#e88b6a', n=8); L([(.2, .6), (.17, .63), (.08, .85), (0, 1.05)], '#d23a28', n=16); eyes((0, -.14, .6), .06, .026); done('zwerg')
    L([(0, 0), (.24, 0), (.26, .03), (.23, .4), (.21, .42), (.18, .4), (0, .38)], '#3ecb7f', n=18, k='glanz'); T([(.2, 0, .12), (.38, 0, .25), (.52, 0, .5)], .035, '#3ecb7f', 'glanz'); L([(0, 0), (.09, .03), (.095, .05), (0, .05)], '#ffcf5a', (.5, 0, .47), 12, (0, .6, 0), 'glanz'); T([(-.2, 0, .38), (-.42, 0, .42), (-.4, 0, .12), (-.22, 0, .1)], .028, '#2b9e60', 'glanz'); T([(-.15, 0, .4), (0, 0, .62), (.17, 0, .4)], .025, '#2b9e60', 'glanz'); done('kanne')
    S((0, 0, .45), .45, '#ffffff', k='glanz', n=20)
    ph = (1 + 5 ** .5) / 2
    for a in ((0, 1, ph), (0, -1, ph), (0, 1, -ph), (0, -1, -ph), (1, ph, 0), (-1, ph, 0), (1, -ph, 0), (-1, -ph, 0), (ph, 0, 1), (-ph, 0, 1), (ph, 0, -1), (-ph, 0, -1)):
        d = Vector(a).normalized(); Z(tuple(d * .435 + Vector((0, 0, .45))), .14, .024, '#23222e', 5, d.to_track_quat('Z', 'Y').to_euler(), b=.002)
    done('ball')
    L([(0, .62), (.3, .66), (.48, .85), (.5, .95), (.46, .95), (0, .9)], '#d23a28', n=20, k='glanz'); L([(0, .92), (.44, .92)], '#ff7a2a', n=18, k='leucht'); L([(.5, 0), (.46, .2), (.25, .34), (0, .37)], '#d23a28', (0, .62, 1.28), 20, (-1.15, 0, 0), 'glanz')
    for i in range(6): B((-.35 + i * .14, 0, .97), (.025, .85, .025), '#aeb9c4', .005, k='glanz')
    for x, y in ((-.12, -.1), (.16, .1)): T([(x - .12, y, 1.02), (x, y - .03, 1.04), (x + .12, y, 1.02)], .05, '#8a4c25', 'glanz')
    for a in (.5, 2.6, 4.7): T([(math.cos(a) * .25, math.sin(a) * .25, .7), (math.cos(a) * .42, math.sin(a) * .42, 0)], .03, '#23222e')
    done('grill')
    G([(-.75, 1.0), (.55, 1.0), (.95, .75), (.35, .42), (-.45, .42)], .95, '#2a9d8f', (0, 0, 0), bev=.05, k='glanz'); S((-.05, 0, .95), .55, '#6b4226', (1.15, .75, .45)); Z((.72, -.09, .28), .28, .18, '#23222e', 18, (-pi / 2, 0, 0), b=.05)
    for s in (-1, 1): T([(.75, s * .13, .28), (-.2, s * .32, .45), (-1.5, s * .38, .85)], .045, '#8a5230'); T([(-.45, s * .33, .5), (-.5, s * .35, .0)], .045, '#23222e')
    for x, y in ((-.3, -.1), (.1, .15), (.3, -.12)): S((x, y, 1.22), .14, random.choice(('#3ecb7f', '#ffcf5a', '#ff7a47')), n=10)
    done('karre')
    T([(0, 0, 0), (.06, 0, .7), (0, 0, 1.5)], .2, '#7a4a2c', n=10)
    for x, y, z, r in ((0, 0, 2.2, .95), (-.65, -.1, 1.8, .65), (.65, .1, 1.85, .7), (.1, -.55, 1.75, .6), (.1, .45, 2.0, .7)): R((x, y, z), r, '#3aa655', .2, 1.8, vary=.07)
    for i in range(10): a, h = rnd(0, 6.28), rnd(-.3, .7); S((math.cos(a) * .88, math.sin(a) * .85 - .1, 1.95 + h * .7), .13, '#e63b2e', k='glanz', n=10)
    done('baum')
    B((0, 0, 1.05), (2.7, 2.3, 2.0), '#c98b4c', .03)
    for i in range(9): B((-1.35 + i * .337, -1.16, 1.05), (.04, .04, 1.95), '#9a6431', .008)
    for s in (-1, 1): B((s * .78, 0, 2.5), (1.95, 2.9, .14), '#a83224', .04, (0, s * .62, 0))
    G([(-1.35, 0), (1.35, 0), (0, .97)], 2.2, '#c98b4c', (0, 0, 2.0), bev=0); B((-.4, -1.2, .85), (.85, .1, 1.6), '#2a6a70', .03); S((-.1, -1.28, .85), .06, '#ffcf5a', k='glanz', n=10); B((.72, -1.2, 1.25), (.6, .08, .6), '#fff6e3', .03); B((.72, -1.23, 1.25), (.46, .08, .46), '#ffe08a', .01, k='leucht'); B((.72, -1.28, .85), (.75, .2, .16), '#7a4a2c', .03)
    for i in range(4): S((.48 + i * .16, -1.3, .98), .09, ('#ff6fa5', '#ffcf5a')[i % 2], n=8)
    done('huette')
    f = '#6b5348'
    S((0, .1, 1.7), 1.5, f, (1, .95, 1.15), n=26); S((0, -.95, 1.35), 1.05, '#8a6f61', (.95, .6, 1.05), n=22); S((0, -1.35, 2.35), .5, '#8a6f61', (1.15, 1, .75)); S((0, -1.88, 2.5), .24, '#ff8fa8', k='glanz')
    for s in (-1, 1):
        S((s * 1.55, -.7, 1.4), .5, f, (.8, 1, 1)); S((s * 1.6, -1.15, 1.25), .42, '#ffb39c', (1, .6, 1))
        for i in range(4): L([(.09, 0), (.07, .25), (0, .5)], '#fff6e3', (s * 1.6 - .3 + i * .2, -1.35, 1.35), 8, (.9, 0, 0))
        S((s * .75, -.9, .2), .5, '#ffb39c', (1, 1.4, .5))
        for i in range(3): T([(s * .4, -1.75, 2.3), (s * .8, -1.85, 2.35 + (i - 1) * .12), (s * 1.2, -1.75, 2.3 + (i - 1) * .3)], .015, '#23222e', n=4)
    for i in (-1, 1): B((i * .1, -1.75, 1.98), (.18, .08, .26), '#ffffff', .02, k='glanz')
    eyes((0, -1.22, 2.85), .42, .25, (0, -.1), True); L([(1.35, 0), (1.42, .1), (1.2, .5), (.95, .62), (0, .62)], '#ffcf5a', (0, .1, 2.9), 26, (.1, 0, 0), 'glanz'); L([(1.75, 0), (1.75, .08), (1.3, .1)], '#ffcf5a', (0, .0, 2.9), 26, (.1, 0, 0), 'glanz'); Z((0, -1.35, 3.25), .25, .2, '#fff2b8', 14, (pi / 2, 0, 0), 'leucht')
    for i in range(16): a = 2 * pi * i / 16; R((math.cos(a) * 1.9, math.sin(a) * 1.8, .1), .45, '#5a3d28', .4, vary=.15, sub=1)
    done('boss')
    for i in range(18): B((-34 + i * 4, -5, -.05), (4, 44, .1), ('#4c9a4a', '#56a852')[i % 2], 0)
    for i in range(150):
        x, y = rnd(-32, 32), rnd(-24, 15)
        for k in range(3): L([(.05, 0), (0, rnd(.25, .5))], '#6cc062', (x + rnd(-.15, .15), y + rnd(-.1, .1), 0), 4, (rnd(-.3, .3), rnd(-.3, .3), 0))
    for i in range(44):
        x = -34.4 + i * 1.6; G([(-.55, 0), (.55, 0), (.55, 2.6), (0, 3.1), (-.55, 2.6)], .14, '#fff6e3', (x, 16, 0), bev=.03)
    for z in (.7, 2.0): B((0, 16.15, z), (72, .12, .25), '#e9dcc0', .03)
    for s in (-1, 1):
        for i in range(20): R((s * 22.6 + rnd(-.3, .3), 16 - i * 2.1, 1.0), 1.7, '#2f8a48', .22, 2, vary=.1, sub=2)
    for x, r in ((-28, 4), (-17, 3.4), (-7, 3), (5, 3.6), (16, 3.2), (27, 4.2)):
        T([(x, 21, 0), (x, 21, 5)], .7, '#6b4226', n=8); R((x, 21, 6 + r * .4), r, random.choice(('#3aa655', '#2f9450', '#46b060')), .22, 1.6, vary=.08, sub=3)
    B((-12, 25, 5), (12, 8, 10), '#f2d9a8', .05)
    for s in (-1, 1): B((-12 + s * 3.4, 25, 12), (8.6, 9.4, .5), '#b5442e', .1, (0, s * .7, 0))
    for x in (-15, -9): B((x, 20.9, 6.5), (2.2, .2, 2.4), '#fff6e3', .05); B((x, 20.8, 6.5), (1.8, .2, 2.0), '#9fdcf0', .03, k='glanz')
    for i in range(26): x, y = random.choice((-1, 1)) * rnd(20.2, 21), rnd(-13, 14); S((x, y, .5), .22, random.choice(('#ff6fa5', '#ffcf5a', '#ffffff', '#b27bff')), n=8); T([(x, y, 0), (x, y, .5)], .03, '#2f9e55', n=4)
    Z((17, 14.2, 0), 1.6, .5, '#c7d2da', 24, b=.12); L([(0, .52), (1.35, .52)], '#57c8ec', (17, 14.2, 0), 22, k='glanz'); done('kulisse', 0); export('garten.glb')

# ================= 3 Stadt =================
if want('stadt'):
    begin(4)
    B((0, 0, .03), (.5, .5, .06), '#e8602a', .02); L([(.19, .05), (.045, .66), (0, .67)], '#ff7a2f', n=16)
    for z, r in ((.2, .162), (.4, .112)): L([(r, z), (r - .025, z + .1)], '#ffffff', n=16, s=(1.04, 1.04, 1))
    done('huetchen', .15)
    L([(0, .06), (.22, .06), (.27, .62), (0, .62)], '#3f7f56', n=4, rot=(0, 0, pi / 4)); B((0, -.0, .66), (.46, .5, .07), '#2f6343', .025)
    for s in (-1, 1): Z((s * .17 - .03, .16, .08), .08, .06, '#23222e', 12, (0, pi / 2, 0))
    done('tonne')
    Z((0, 0, 0), .22, .08, '#c22c1f', 14, k='glanz'); Z((0, 0, .06), .15, .5, '#e63b2e', 14, k='glanz'); S((0, 0, .57), .17, '#e63b2e', (1, 1, .8), 'glanz'); Z((0, 0, .68), .05, .07, '#dfe6ec', 6, k='glanz')
    for a in (0, pi / 2, -pi / 2): Z((0, 0, .38), .075, .24, '#dfe6ec', 12, (pi / 2, 0, a), 'glanz')
    done('hydrant')
    Z((0, 0, 0), .14, .12, '#23222e', 12); T([(0, 0, .1), (0, 0, 1.1), (0, 0, 1.45), (0, -.25, 1.55), (0, -.4, 1.48)], .035, '#3a3948'); B((0, -.42, 1.45), (.16, .3, .08), '#23222e', .03); S((0, -.42, 1.41), .08, '#fff2b8', (1, 1.5, .6), 'leucht', 10); done('laterne')
    def car(c, taxi=False, name='auto'):
        B((0, 0, .32), (.66, 1.42, .28), c, .09, seg=3, k='glanz'); B((0, .06, .56), (.56, .78, .28), '#bfe6ff', .09, seg=2, k='glanz'); B((0, .06, .69), (.5, .62, .05), c, .02, k='glanz')
        for s in (-1, 1):
            B((s * .285, .06, .56), (.02, .07, .26), c, .005)
            for y in (-.44, .44): Z((s * .33 - .06, y, .16), .16, .12, '#23222e', 16, (0, pi / 2, 0), b=.03); Z((s * .33 - .065, y, .16), .075, .13, '#dfe6ec', 10, (0, pi / 2, 0), 'glanz')
            S((s * .22, -.71, .36), .07, '#fff2b8', (1, .4, .8), 'leucht', 10); S((s * .22, .71, .38), .06, '#ff4a3a', (1.2, .4, .7), 'leucht', 10)
        B((0, -.72, .22), (.6, .05, .08), '#23222e', .02)
        if taxi:
            B((0, .05, .77), (.26, .14, .12), '#fff2b8', .03, k='leucht')
            for i in range(8): B((.335, -.5 + i * .14, .36 + .035 * (i % 2)), (.01, .07, .06), '#23222e', 0); B((-.335, -.5 + i * .14, .36 + .035 * (i % 2)), (.01, .07, .06), '#23222e', 0)
        done(name)
    car('#d23a28'); car('#ffcf2e', True, 'taxi')
    B((0, 0, .72), (.95, 2.5, 1.0), '#2a9d8f', .12, seg=3, k='glanz'); B((0, 0, 1.24), (.85, 2.3, .08), '#f2f5f7', .03); B((0, -1.25, .92), (.8, .04, .5), '#bfe6ff', .02, k='glanz'); B((0, -1.27, 1.17), (.5, .04, .1), '#ffcf5a', .01, k='leucht')
    for s in (-1, 1):
        for i in range(4): B((s * .475, -.75 + i * .52, .93), (.03, .44, .42), '#bfe6ff', .01, k='glanz')
        B((s * .48, 0, .5), (.02, 2.3, .1), '#fff6e3', 0); S((s * .32, -1.25, .42), .08, '#fff2b8', (1, .4, 1), 'leucht', 10)
        for y in (-.75, .75): Z((s * .47 - .08, y, .2), .2, .16, '#23222e', 16, (0, pi / 2, 0), b=.04); Z((s * .47 - .085, y, .2), .09, .17, '#dfe6ec', 10, (0, pi / 2, 0), 'glanz')
    done('bus')
    B((0, 0, 1.2), (1.9, 1.7, 2.4), '#e9a15b', .04); B((0, 0, .12), (2.0, 1.8, .24), '#8b97a3', .03)
    for s in (-1, 1): B((s * .55, 0, 2.72), (1.42, 2.0, .12), '#8a3a2b', .03, (0, s * .6, 0))
    G([(-.95, 0), (.95, 0), (0, .66)], 1.66, '#e9a15b', (0, 0, 2.38), bev=0); B((.5, .3, 3.1), (.25, .25, .6), '#a5543f', .02); B((0, -.87, .55), (.42, .06, .85), '#2a6a70', .02)
    for x in (-.58, .58, 0):
        for z in ((.75, 1.75) if x else (1.75,)):
            B((x, -.86, z), (.44, .05, .56), '#fff6e3', .015); B((x, -.88, z), (.34, .05, .46), random.choice(('#ffe08a', '#bfe6ff')), .01, k='leucht')
    for s in (-1, 1):
        for y in (-.4, .4): B((s * .955, y, 1.75), (.04, .4, .5), '#bfe6ff', .01, k='glanz')
    done('haus')
    B((0, 0, 2.3), (1.9, 1.9, 4.6), '#4c6f9c', .05, k='glanz'); B((0, 0, 4.9), (1.4, 1.4, .8), '#5d84b5', .04, k='glanz'); B((0, 0, .25), (2.1, 2.1, .5), '#aeb9c4', .04)
    for z in range(8):
        for i in range(4):
            c = random.choice(('#ffe08a', '#ffe08a', '#a9d8f5', '#2b466b')); k = 'leucht' if c == '#ffe08a' else 'glanz'; u = -.66 + i * .44
            B((u, -.955, .85 + z * .47), (.3, .03, .32), c, 0, k=k); B((.955, u, .85 + z * .47), (.03, .3, .32), c, 0, k=k); B((-.955, u, .85 + z * .47), (.03, .3, .32), c, 0, k=k)
    T([(0, 0, 5.2), (0, 0, 6.3)], .05, '#dfe6ec', 'glanz'); S((0, 0, 6.35), .1, '#ff4a3a', k='leucht', n=10); done('hochhaus')
    g, d = '#3f8f4f', '#2c6a3a'
    B((0, .7, 1.75), (2.3, 2.6, 2.2), g, .22, seg=3, k='glanz'); B((0, -1.15, 1.45), (2.1, 1.1, 1.6), '#ffcf2e', .2, seg=3, k='glanz'); B((0, -1.72, 1.0), (1.9, .12, .75), '#14121c', .08)
    for i in range(7):
        x = -.78 + i * .26; L([(0, 0), (.13, 0), (0, .32)], '#ffffff', (x, -1.76, 1.33), 6, (pi, 0, 0)); L([(0, 0), (.13, 0), (0, .3)], '#ffffff', (x + .1, -1.76, .68), 6)
    eyes((0, -1.68, 1.95), .5, .36, (0, -.1), True); B((0, .7, 2.95), (1.9, 2.2, .3), d, .1); S((.0, -1.1, 2.35), .16, '#ff9a2e', k='leucht')
    for i in range(3): B((0, .0 + i * .7, 1.75), (2.4, .12, 2.1), d, .04)
    for s in (-1, 1):
        for y in (-1.0, .6, 1.4): Z((s * 1.05 - .19, y, .45), .45, .38, '#23222e', 20, (0, pi / 2, 0), b=.08); Z((s * 1.05 - .2, y, .45), .2, .4, '#dfe6ec', 12, (0, pi / 2, 0), 'glanz')
        T([(s * 1.1, -.3, 2.2), (s * 1.9, -.7, 2.6), (s * 2.1, -1.5, 2.0), (s * 1.9, -2.0, 1.6)], .15, '#8b97a3', n=10); S((s * 1.9, -2.05, 1.5), .28, '#ffcf2e', k='glanz')
        for i in range(3): L([(.08, 0), (0, .4)], '#dfe6ec', (s * 1.9 + (i - 1) * .16, -2.2, 1.35), 6, (2.2, 0, 0), 'glanz')
    for i in range(7): R((rnd(-.7, .7), rnd(-.1, 1.5), 3.15), rnd(.2, .4), random.choice(('#4b4964', '#35334a', '#8d8794')), .2)
    done('boss')
    B((0, -5, -.05), (72, 44, .1), '#4a5160', 0)
    for x in (-20.5, 20.5): B((x * 1.075, -5, .02), (5, 42, .1), '#98a3ae', 0)
    B((0, 17.6, .03), (72, 5, .1), '#98a3ae', .04)
    for x in (-10, 0, 10):
        for j in range(11): B((x, 13 - j * 3.4, .005), (.22, 1.8, .012), '#e9edf0', 0)
    for y in (4.5, -5.5):
        for j in range(21): B((-18.5 + j * 1.85, y, .006), (1.0, .18, .012), '#e8c34a', 0)
    for x0 in (-10, 10):
        for j in range(8): B((x0 - 2.1 + j * .6, -.5, .008), (.36, 2.2, .014), '#e9edf0', 0)
    for i in range(3): Z((-14 + i * 13, 9 - i * 7, .002), .7, .012, '#343a47', 18, b=.002)
    x = -34
    while x < 34:
        a, h = rnd(4, 6.5), rnd(7, 17); c = random.choice(('#7a4d63', '#4c6f9c', '#8a5a44', '#3f6d74', '#6a5a8c', '#9a6b4a')); B((x + a / 2, 21, h / 2), (a - .3, 6, h), c, .08); B((x + a / 2, 21, h + .1), (a, 6.3, .35), '#33384a', .05)
        for i in range(int(a // 1.1)):
            for z in range(int(h // 1.7)): B((x + .75 + i * 1.1, 17.95, 1.9 + z * 1.65), (.6, .06, .95), random.choice(('#ffe08a', '#ffe08a', '#ffd06a', '#29384f', '#29384f')), 0, k='leucht')
        B((x + a / 2, 17.9, .7), (a * .7, .15, 1.1), random.choice(('#d23a28', '#2a9d8f', '#ffcf5a')), .03); x += a + .2
    for s in (-1, 1):
        y = 13
        while y > -22:
            a, h = rnd(4, 6), rnd(3.5, 6.5); B((s * 25.5, y - a / 2, h / 2), (6.5, a - .3, h), random.choice(('#7a4d63', '#4c6f9c', '#8a5a44', '#3f6d74', '#6a5a8c')), .08)
            for i in range(int(a // 1.2)):
                for z in range(int(h // 1.7)): B((s * 22.2, y - .8 - i * 1.2, 1.5 + z * 1.6), (.06, .6, .9), random.choice(('#ffe08a', '#29384f')), 0, k='leucht')
            y -= a + .2
    done('kulisse', 0); export('stadt.glb')

# ================= 4 Erde =================
if want('erde'):
    begin(5)
    def isle(r, c='#f0d9a0', g='#5dbb63'): L([(0, -.05), (r * 1.12, -.05), (r, .07), (0, .08)], c, n=14, flat=True); L([(r * .86, .06), (r * .78, .15), (0, .17)], g, n=12, flat=True)
    isle(.34)
    for x, y, h in ((0, .02, .5), (-.17, -.06, .36), (.17, -.03, .4), (.03, -.18, .32), (-.06, .18, .36)): Z((x, y, .12), .025, .12, '#7a4a2c', 6); L([(.12, .2), (0, .2 + h)], random.choice(('#2f9450', '#3aa655', '#25804a')), (x, y, .0), 7, flat=True)
    done('wald')
    G([(-.35, .22), (.38, .22), (.24, 0), (-.24, 0)], .24, '#c93422', bev=.04, k='glanz'); B((0, 0, .22), (.6, .2, .03), '#c98b4c', .01); T([(0, 0, .2), (0, 0, .95)], .018, '#7a4a2c', n=6); G([(.03, .3), (.36, .3), (.03, .92)], .02, '#ffffff', bev=.004); G([(-.03, .3), (-.26, .3), (-.03, .8)], .02, '#ffcf5a', bev=.004); done('boot')
    isle(.32); L([(.05, .12), (.028, 1.0), (0, 1.0)], '#ffffff', n=10); S((0, -.04, 1.0), .055, '#dfe6ec', n=8)
    for i in range(3): a = i * 2 * pi / 3 + .4; B((math.sin(a) * .24, -.09, 1.0 + math.cos(a) * .24), (.06, .015, .46), '#ffffff', .007, (0, a, 0))
    done('windrad')
    isle(.42)
    for x, y, c in ((-.2, .05, '#fff6e3'), (.18, .1, '#ffe0b0'), (.03, -.17, '#fff6e3')): B((x, y, .24), (.2, .18, .18), c, .01); L([(.17, .32), (0, .48)], '#d23a28', (x, y, 0), 4, (0, 0, pi / 4), flat=True)
    B((0, .24, .32), (.1, .1, .36), '#fff6e3', .01); L([(.09, .5), (0, .74)], '#2f5d9e', (0, .24, 0), 4, (0, 0, pi / 4), flat=True); done('dorf')
    R((0, 0, .3), .56, '#d5f3ff', .5, 1.5, (1, .8, 1), 2, 'glanz', vary=.08); R((-.35, .1, .15), .32, '#ffffff', .4, 2, vary=.05); R((.4, -.1, .12), .28, '#b5e4f7', .4, 2, k='glanz'); done('eisberg', .3)
    isle(.66, g='#e8c97e'); L([(.68, .08), (0, .95)], '#e3b85c', n=4, rot=(0, 0, pi / 4), flat=True); L([(.2, .705), (0, .96)], '#fff0b8', n=4, rot=(0, 0, pi / 4), flat=True, s=(1.02, 1.02, 1))
    for i in range(5): z = .2 + i * .11; O((0, 0, z), .68 * (1 - (z - .08) / .87), .012, '#b98d3b', (0, 0, pi / 4), n=4, m=4)
    B((0, -.44, .17), (.16, .14, .2), '#5a3216', .01); done('pyramide')
    def peak(r, h, c, snow, at=(0, 0, 0), n=11):
        off = rnd(0, 40)
        def f(bm):
            rings = []
            for j in range(6):
                t = j / 5; rings.append([bm.verts.new((r * (1 - t) ** .85 * math.cos(2 * pi * i / n) * (1 + .3 * noise.noise(Vector((i % n * 1.3, j * .9, off)))), r * (1 - t) ** .85 * math.sin(2 * pi * i / n) * (1 + .3 * noise.noise(Vector((i % n * 1.3, j * .9, off)))), h * t)) for i in range(n)])
            for a, b in zip(rings, rings[1:]):
                for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        o = put(mesh(f), c, 'matt', at, vary=.12); o['flat'] = 1
        if snow: L([(r * .43, h * .62), (r * .3, h * .7), (r * .1, h * .95), (0, h * 1.02)], '#ffffff', at, 9, flat=True)
    isle(.98); peak(.8, 1.7, '#7d8794', True); peak(.45, .95, '#8b95a2', True, (.45, -.3, 0)); peak(.4, .75, '#717b88', False, (-.5, -.25, 0))
    for i in range(7): a = rnd(3.4, 6.0); L([(.1, .1), (0, .4)], '#2f9450', (math.cos(a) * .8, math.sin(a) * .75, .03), 6, flat=True)
    done('berg')
    isle(1.35); L([(1.15, .1), (.8, .7), (.5, 1.5), (.42, 1.72), (.34, 1.7), (.25, 1.5), (0, 1.5)], '#5b4a4a', n=13, flat=True); L([(0, 1.6), (.33, 1.62)], '#ff7a2a', n=12, k='leucht')
    for a in (-1.9, -.9, 2.2): T([(math.cos(a) * .36, math.sin(a) * .36, 1.72), (math.cos(a) * .56, math.sin(a) * .56, 1.35), (math.cos(a) * .86, math.sin(a) * .86, .7), (math.cos(a) * 1.15, math.sin(a) * 1.15, .16)], .075, '#ff5a1f', 'leucht')
    for i in range(5): R((rnd(-.2, .3), rnd(-.2, .2), 2.0 + i * .24), .22 + i * .07, '#8d8794', .25)
    for i in range(6): a = rnd(3.6, 5.8); L([(.13, .1), (0, .5)], '#2f9450', (math.cos(a) * 1.08, math.sin(a) * 1.05, 0), 6, flat=True)
    done('vulkan')
    isle(1.85); R((0, .1, .3), 1.35, '#8b95a2', .2, 1.5, (1, .85, .55)); st = '#c9cfd6'
    B((0, .1, 1.35), (1.6, 1.2, 1.0), st, .03)
    for x, y in ((-.85, -.5), (.85, -.5), (-.85, .7), (.85, .7)):
        Z((x, y, .7), .32, 1.7, st, 12); L([(.42, 0), (0, .75)], '#d23a28', (x, y, 2.4), 12); B((x, y - .31, 1.8), (.1, .05, .25), '#23222e', .02)
    Z((0, .2, 1.6), .42, 1.6, st, 12); L([(.54, 0), (0, 1.0)], '#2f5d9e', (0, .2, 3.2), 12); T([(0, .2, 4.1), (0, .2, 4.7)], .025, '#7a4a2c', n=5); G([(0, 0), (.45, .12), (0, .26)], .02, '#ffcf5a', (0, .2, 4.4), bev=0)
    for i in range(6): B((-.62 + i * .25, -.5, 1.93), (.14, .12, .18), st, .01)
    B((0, -.52, 1.15), (.42, .06, .6), '#5a3216', .03)
    for i in range(12): a = rnd(0, 6.28); L([(.17, .1), (0, .65)], '#2f9450', (math.cos(a) * 1.5, math.sin(a) * 1.5, .02), 6, flat=True)
    done('burg')
    k = '#b0459a'
    S((0, .3, 2.0), 1.35, k, (1, .95, 1.2), 'glanz', 26); S((0, 0, 1.0), 1.1, k, (1.1, 1, .8), 'glanz', 22); eyes((0, -.95, 1.65), .5, .38, (0, -.1), True); S((0, -1.0, .95), .3, '#14121c', (1.4, .4, .7), n=14)
    for i in range(8):
        a = 2 * pi * i / 8 + .2; ca, sa = math.cos(a), math.sin(a); w = .5 * (-1) ** i; T([(ca * .7, sa * .7, .7), (ca * 1.7, sa * 1.7, .25), (ca * 2.5 - sa * w, sa * 2.5 + ca * w, .5), (ca * 2.9 - sa * w * 1.6, sa * 2.9 + ca * w * 1.6, 1.3), (ca * 2.6 - sa * w * 2.2, sa * 2.6 + ca * w * 2.2, 1.6)], .24, k, 'glanz', 10)
        for j in range(3): r = 1.2 + j * .5; S((ca * r, sa * r - .1, .52 - .02 * j), .11, '#ffb3dd', (1, 1, .6), n=8)
    for i in range(7): S((rnd(-.8, .8), -.55 + rnd(-.1, .1), 2.6 + rnd(-.2, .6)), rnd(.08, .17), '#d66fc0', (1, .5, 1), n=8)
    done('boss')
    def sea(bm):
        nx, ny = 48, 30; g = [[bm.verts.new((-36 + 72 * i / nx, -27 + 48 * j / ny, -.06 + .05 * noise.noise(Vector((i * .7, j * .7, 0))))) for j in range(ny + 1)] for i in range(nx + 1)]
        for i in range(nx):
            for j in range(ny): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    o = put(mesh(sea), '#2b8fc4', 'matt', vary=.035); o['flat'] = 1
    for i in range(70): x, y = rnd(-32, 32), rnd(-24, 15); T([(x - .5, y, .02), (x, y + .12, .03), (x + .5, y, .02)], .03, '#bfeaff', n=4)
    for s in (-1, 1):
        for i in range(9): y = 16 - i * 4.6; R((s * (24.5 + rnd(-.5, 1)), y, -.4), 2.8, '#5dbb63', .3, 1.3, (1, 1, .5), vary=.08); R((s * (23.8 + rnd(-.3, .5)), y, -.6), 2.9, '#f0d9a0', .25, 1.3, (1, 1, .32)); peak(rnd(1.3, 2.2), rnd(2.5, 4.5), '#7d8794', True, (s * (26 + rnd(0, 2)), y, .4))
    for i in range(14): x = -34 + i * 5.2; peak(rnd(3, 4.4), rnd(5, 10), random.choice(('#6f7a88', '#7d8794', '#66717f')), True, (x, 21 + rnd(-1, 1), -.2)); R((x + 2, 17.8, -.6), 2.6, '#4fae5a', .3, 1.2, (1.4, .7, .6), vary=.08)
    for i in range(9): x, z = -30 + i * 7.4, rnd(8, 12); [R((x + j * 1.3, 24, z + (j % 2) * .6), rnd(1.0, 1.7), '#ffffff', .15, vary=.02) for j in range(3)]
    done('kulisse', 0); export('erde.glb')

# ================= 5 Weltall =================
if want('weltall'):
    begin(6)
    R((0, 0, .32), .32, '#8a7566', .5, 1.6, vary=.15)
    for a, b in ((.4, .5), (2.4, -.2), (4.4, .3)): d = Vector((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b))); O(tuple(d * .28 + Vector((0, 0, .32))), .07, .022, '#a8917f', d.to_track_quat('Z', 'Y').to_euler(), n=10, m=5)
    done('asteroid')
    B((0, 0, .4), (.22, .22, .3), '#e8b04a', .02, k='glanz'); L([(0, 0), (.1, .02), (.15, .08)], '#ffffff', (0, 0, .57), 14, k='glanz'); T([(0, 0, .56), (0, 0, .72)], .012, '#dfe6ec', n=4)
    for s in (-1, 1):
        T([(s * .1, 0, .4), (s * .2, 0, .4)], .015, '#dfe6ec', n=4)
        for i in range(2): B((s * (.27 + i * .17), 0, .4), (.15, .02, .26), '#2f5dc9', .006, k='glanz')
    done('satellit', .15)
    L([(0, .22), (.15, .22), (.2, .45), (.17, .75), (.08, .98), (0, 1.05)], '#f2f5f7', n=16, k='glanz'); L([(.128, .86), (.08, .985), (0, 1.055)], '#e63b2e', n=16, k='glanz', s=(1.03, 1.03, 1)); S((0, -.17, .65), .075, '#57c8ec', (1, .5, 1), 'leucht', 12)
    for i in range(3): a = i * 2 * pi / 3 + .5; G([(0, .2), (.2, 0), (.2, .22), (0, .48)], .035, '#e63b2e', (math.cos(a) * .15, math.sin(a) * .15, .1), (0, 0, a), 'glanz')
    L([(.1, .22), (.06, .1), (0, 0)], '#ffb02e', n=10, k='leucht'); done('rakete', .1)
    L([(0, .22), (.2, .22), (.46, .34), (.47, .37), (.24, .46), (0, .46)], '#aeb9c4', n=24, k='glanz'); S((0, 0, .45), .21, '#8ff0c8', (1, 1, .9), 'glanz', 16); S((0, -.05, .52), .08, '#3ecb7f', n=10); eyes((0, -.17, .54), .045, .03)
    for i in range(8): a = i * pi / 4; S((math.cos(a) * .38, math.sin(a) * .38, .405), .04, ('#ffcf5a', '#ff5a78')[i % 2], k='leucht', n=8)
    done('ufo', .1)
    def craters(R_, z, c, n, lo, hi):
        for i in range(n):
            u = i * 2.4; h = 1 - 2 * (i + .5) / n; q = math.sqrt(1 - h * h); d = Vector((math.cos(u) * q, math.sin(u) * q, h)); r = rnd(lo, hi); O(tuple(d * R_ * .985 + Vector((0, 0, z))), r, r * .28, c, d.to_track_quat('Z', 'Y').to_euler(), n=12, m=5)
    S((0, 0, .6), .55, '#c9c6cf', n=22); craters(.55, .6, '#a9a6b2', 14, .07, .15); done('mond')
    S((0, 0, .62), .56, '#7fd6f0', k='glanz', n=22)
    for i in range(3): O((0, 0, .4 + i * .22), math.sqrt(max(.01, .56 ** 2 - (.4 + i * .22 - .62) ** 2)) - .02, .035, '#e6fbff', n=22, m=5)
    S((0, 0, 1.08), .25, '#ffffff', (1, 1, .45), n=14); done('eisplanet')
    S((0, 0, .95), .88, '#2f7fe0', k='glanz', n=26)
    for i in range(9): u = i * 2.4; h = .85 - 1.7 * (i + .5) / 9; q = math.sqrt(1 - h * h); d = Vector((math.cos(u) * q, math.sin(u) * q, h)); R(tuple(d * .66 + Vector((0, 0, .95))), rnd(.27, .36), '#4cba60', .45, 2.2, vary=.06)
    for i in range(6): u = i * 2.1 + .5; h = rnd(-.5, .6); q = math.sqrt(1 - h * h); d = Vector((math.cos(u) * q, math.sin(u) * q, h)); S(tuple(d * .93 + Vector((0, 0, .95))), .17, '#ffffff', (1.5, .8, .5), rot=(0, 0, u + 1.5), n=8)
    S((0, 0, 1.8), .28, '#ffffff', (1, 1, .3), n=12); done('planet')
    S((0, 0, 1.3), 1.0, '#e8a85c', n=28)
    for z, c in ((.85, '#c97f3c'), (1.15, '#f6cd8a'), (1.5, '#c97f3c'), (1.85, '#f6cd8a')): O((0, 0, z), math.sqrt(1.0 - (z - 1.3) ** 2) - .05, .075, c, n=30, m=6)
    for r, w, c in ((1.45, .14, '#fbe3b0'), (1.75, .12, '#b98d5b'), (1.98, .07, '#fbe3b0')): L([(r - w, -.015), (r + w, -.015), (r + w, .015), (r - w, .015), (r - w, -.015)], c, (0, 0, 1.3), 40, (.32, .2, 0))
    done('ringplanet', .2)
    S((0, 0, 1.75), 1.5, '#ffc02e', k='leucht', n=30)
    for i in range(14): u = i * 2.4; h = 1 - 2 * (i + .5) / 14; q = math.sqrt(1 - h * h); d = Vector((math.cos(u) * q, math.sin(u) * q, h)); L([(.36, 0), (.2, .3), (0, .72)], '#ff8a1f', tuple(d * 1.42 + Vector((0, 0, 1.75))), 8, d.to_track_quat('Z', 'Y').to_euler(), 'leucht')
    for s in (-1, 1): S((s * .45, -1.4, 1.95), .15, '#5a2a08', (1, .5, 1.3), 'leucht', 12); S((s * .85, -1.25, 1.6), .17, '#ff7a47', (1, .5, .7), 'leucht', 10)
    T([(-.4, -1.45, 1.6), (0, -1.55, 1.35), (.4, -1.45, 1.6)], .055, '#5a2a08', 'leucht'); done('sonne', 0)
    S((0, 0, 1.9), 1.35, '#07040f', n=30)
    for i, (r, w, c) in enumerate(((1.75, .2, '#fff2b8'), (2.15, .24, '#ffb02e'), (2.6, .25, '#ff5a2e'), (3.05, .22, '#b8309a'), (3.4, .14, '#5a2ac0'))): L([(r - w, -.02), (r + w, -.02), (r + w, .02), (r - w, .02), (r - w, -.02)], c, (0, 0, 1.9), 44, (.3, .12, 0), 'leucht')
    for s in (-1, 1): S((s * .5, -1.2, 2.25), .3, '#ff5a2e', (1, .4, .75), 'leucht', 14); S((s * .5, -1.33, 2.22), .12, '#fff2b8', (.6, .4, 1.2), 'leucht', 10); B((s * .5, -1.3, 2.55), (.75, .12, .16), '#07040f', .04, (0, s * -.42, 0))
    T([(-.6, -1.2, 1.35), (0, -1.38, 1.6), (.6, -1.2, 1.35)], .07, '#ff5a2e', 'leucht'); done('boss', 0)
    def grid(bm):
        nx, ny = 36, 24; g = [[bm.verts.new((-36 + 72 * i / nx, -27 + 48 * j / ny, -.15 + .1 * noise.noise(Vector((i * .5, j * .5, 3))))) for j in range(ny + 1)] for i in range(nx + 1)]
        for i in range(nx):
            for j in range(ny): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    o = put(mesh(grid), '#2a2358', 'matt', vary=.07); o['flat'] = 1
    for i in range(330): x, y = rnd(-34, 34), rnd(-25, 17); r = rnd(.03, .09); L([(r, 0), (0, r)], random.choice(('#ffffff', '#ffe9a8', '#a8d8ff', '#ffb3dd')), (x, y, -.05), 4, k='leucht')
    for i in range(170): S((rnd(-46, 46), 27 + rnd(0, 4), rnd(-2, 26)), rnd(.05, .16), random.choice(('#ffffff', '#ffe9a8', '#a8d8ff')), k='leucht', n=6)
    for i in range(64): t = i / 63; s = -1 if i % 2 else 1; R((s * (22.5 + rnd(0, 3)), 18 - t * 42, rnd(-.6, 1.6)), rnd(.6, 1.6), random.choice(('#6a5a8c', '#574a78', '#7a6a9c')), .5, 1.5, vary=.12, sub=1)
    for i in range(30): R((-34 + i * 2.3, 18.5 + rnd(-1, 2), rnd(-.5, 1.2)), rnd(.6, 1.7), random.choice(('#6a5a8c', '#574a78', '#7a6a9c')), .5, 1.5, vary=.12, sub=1)
    S((-19, 25, 10), 4.2, '#c25a8c', n=30)
    for z, c in ((8, '#a8437a'), (10.5, '#dd7fae'), (12.4, '#a8437a')): O((-19, 25, z), math.sqrt(4.2 ** 2 - (z - 10) ** 2) - .25, .35, c, n=36, m=6)
    S((17, 26, 13), 2.6, '#3ea5a0', n=26); L([(3.3, -.05), (4.4, -.05), (4.4, .05), (3.3, .05), (3.3, -.05)], '#9fe8d8', (17, 26, 13), 40, (.4, .3, 0)); done('kulisse', 0); export('weltall.glb')

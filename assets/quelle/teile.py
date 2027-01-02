# Einzelteile mit durchsichtigem Hintergrund: Türen, Kette, Schloss und die Bilder der Spiele. Aufruf:
# blender -b --factory-startup -P assets/quelle/teile.py -- zielordner [samples] [name ...]
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); args = sys.argv[sys.argv.index('--') + 1:]
DIR, SAMPLES, ONLY = args[0], int(args[1]) if len(args) > 1 else 64, args[2:]
# Bausteine und Figuren kommen aus der Kellerszene
code = open(os.path.join(HERE, 'keller.py'), encoding='utf8').read()
sys.argv = sys.argv[:sys.argv.index('--') + 1] + ['x']
exec(code.split('# Raum\n')[0])
exec('def pawn' + code.split('def pawn')[1].split('\npawn(')[0])
exec('def light' + code.split('def light')[1].split("light('POINT'")[0])
top = 0

def clear():
    global INK
    bpy.ops.wm.read_factory_settings(use_empty=True); globals()['sc'] = bpy.context.scene; INK = mat('#1b1a24', .35)
def shoot(name, w, h, cam_at, to, ortho=None, lens=60, world=.55, vivid=False):
    if ONLY and name not in ONLY: return
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True
    bg = next((n for n in wd.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg: bg.inputs[0].default_value = lin('#a9c3d6'); bg.inputs[1].default_value = world
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); sc.camera = o
    o.location = cam_at; o.rotation_euler = (Vector(to) - Vector(cam_at)).to_track_quat('-Z', 'Y').to_euler(); c.lens = lens
    if ortho: c.type = 'ORTHO'; c.ortho_scale = ortho
    r = sc.render; r.engine = 'CYCLES'; r.film_transparent = True; r.resolution_x, r.resolution_y = w, h
    r.image_settings.file_format = 'WEBP'; r.image_settings.color_mode = 'RGBA'; r.image_settings.quality = 88; r.filepath = os.path.join(DIR, name + '.webp')
    sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
    p = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            p.compute_device_type = t; p.get_devices()
            for d in p.devices: d.use = d.type == t
            if any(d.use for d in p.devices): sc.cycles.device = 'GPU'; break
        except Exception as e: print(e)
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = .45
    try: sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception as e: print(e)
    if vivid: sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = -.15
    bpy.ops.render.render(write_still=True)
def studio(k=1):
    light('AREA', (-3, -4, 4.5), 330 * k, '#fff0d8', 2.2, (0, 0, .6)); light('AREA', (4, -2.5, 1.5), 90 * k, '#ffb27a', 2.5, (0, 0, .6))
    light('AREA', (1.5, 3.5, 3.2), 260 * k, '#8fd8ff', 2, (0, 0, .7))
def turn(o, rot, p=None):
    o.rotation_euler = rot
    if p: o.location = p
    return o
def wood(a, b, scale=(9, 9, .8)):
    m = mat(a, .42, coat=.25); t = m.node_tree; N = t.nodes; bs = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    co, mp, no, ra = N.new('ShaderNodeTexCoord'), N.new('ShaderNodeMapping'), N.new('ShaderNodeTexNoise'), N.new('ShaderNodeValToRGB')
    mp.inputs['Scale'].default_value = scale; no.inputs['Scale'].default_value = 2.2; no.inputs['Detail'].default_value = 7; no.inputs['Distortion'].default_value = .7
    ra.color_ramp.elements[0].position = .32; ra.color_ramp.elements[1].position = .7; ra.color_ramp.elements[0].color = lin(b); ra.color_ramp.elements[1].color = lin(a)
    t.links.new(co.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], no.inputs['Vector']); t.links.new(no.outputs[0], ra.inputs[0]); t.links.new(ra.outputs[0], bs.inputs['Base Color'])
    return m
def doorlight():
    light('AREA', (-1.6, -3, 3.6), 120, '#ffe2b4', 1.4, (0, 0, 1.1)); light('AREA', (2.2, -3, .8), 22, '#8fd0dc', 2, (0, 0, 1))
def word(s, size, m, p, rot=(math.pi / 2, 0, 0), depth=.08, bevel=.03, parent=None):
    c = bpy.data.curves.new('w', 'FONT'); c.body = s; c.size = size; c.extrude = depth; c.bevel_depth = bevel; c.bevel_resolution = 6; c.align_x = 'CENTER'; c.align_y = 'CENTER'
    for f in ('C:/Windows/Fonts/ARLRDBD.TTF', 'C:/Windows/Fonts/seguibl.ttf'):
        if os.path.exists(f): c.font = bpy.data.fonts.load(f); break
    o = bpy.data.objects.new('w', c); sc.collection.objects.link(o); o.location = p; o.rotation_euler = rot; o.parent = parent; c.materials.append(m); return o

# ---- Türen: Rahmen 1,28 x 2,24, Blatt 1 x 2,1 ----
clear(); w = wood('#6d4128', '#4a2917')
for x in (-.57, .57): box((x, 0, 1.05), (.14, .28, 2.1), w, .012)
box((0, 0, 2.17), (1.28, .32, .14), w, .02)
glow = mat('#e0934a', .9)
box((0, 1.5, 1.1), (1.1, .05, 2.2), glow, .001); box((0, .75, -.03), (1.1, 1.6, .05), mat('#7a4a2c', .5), .001)
for x in (-.53, .53): box((x, .8, 1.1), (.05, 1.4, 2.2), glow, .001)
box((0, 1.35, 1.0), (1, .25, .05), w, .01)
q = -.42
for a, h, c in ((.12, .34, '#c93422'), (.1, .42, '#ffcf5a'), (.14, .3, '#2262c9'), (.1, .4, '#fff6e3'), (.13, .36, '#12805a'), (.12, .44, '#7b3fa8')):
    box((q + a / 2, 1.33, 1.03 + h / 2), (a, .2, h), mat(c, .6), .01); q += a + .02
light('POINT', (0, .7, 1.75), 26, '#ffc26a', .12); doorlight()
shoot('tuer-rahmen', 560, 980, (0, -6, 1.12), (0, 0, 1.12), 2.24)

def leaf(m, m2, metal):
    box((0, 0, 1.05), (1, .1, 2.1), m, .012)
    for z, h in ((1.5, .92), (.52, .72)):
        box((0, -.045, z), (.74, .05, h), m2, .02); box((0, -.075, z), (.6, .05, h - .14), m, .03)
    br = mat('#e8b04a', .22, metal=1)
    ball((.41, -.13, .97), .05, br); lathe([(0, 0), (.055, 0), (.05, .02), (0, .02)], br, (.41, -.05, .97)).rotation_euler = (math.pi / 2, 0, 0)
    for z in (.3, 1.8): box((-.485, -.06, z), (.03, .03, .16), br, .008)
clear(); leaf(wood('#b06a38', '#8a4c25'), wood('#8a4c25', '#693618'), 0); doorlight(); shoot('tuer-holz', 480, 1008, (0, -6, 1.05), (0, 0, 1.05), 2.1)
clear(); leaf(wood('#1f8a68', '#166b50'), wood('#125c44', '#0d4734'), 1); doorlight(); shoot('tuer-gruen', 480, 1008, (0, -6, 1.05), (0, 0, 1.05), 2.1)

# ---- Kette und Schloss: Ausschnitt 1,6 x 1,6 um (0, 1,1) ----
def link(p, d, flat, m):
    L, R = .074, .07; pts = []
    for i in range(48):
        a = 2 * math.pi * i / 48; pts.append((math.cos(a) * R + (L if math.cos(a) >= 0 else -L), math.sin(a) * R))
    c = bpy.data.curves.new('k', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .034; c.bevel_resolution = 8
    s = c.splines.new('POLY'); s.points.add(47); s.use_cyclic_u = True
    for q, (u, v) in zip(s.points, pts): q.co = (u, 0 if flat else v, v if flat else 0, 1)
    c.materials.append(m); o = bpy.data.objects.new('k', c); sc.collection.objects.link(o); s.use_smooth = True
    o.location = p; o.rotation_euler = (0, -d, 0)
def metal_light():
    light('AREA', (-2, -3, 3.6), 130, '#fff1da', 1.6, (0, 0, 1.1)); light('AREA', (2.4, -2.4, .6), 50, '#ffb27a', 1.6, (0, 0, 1.1)); light('AREA', (0, -4, 1.4), 40, '#bfe4ff', .8, (0, 0, 1.1))
clear(); steel = mat('#aeb9c4', .28, metal=1)
for k, s in enumerate((1, -1)):
    d = math.atan2(1.16, 1.42); n = 9
    for i in range(n):
        t = (i / (n - 1) - .5) * .182 * (n - 1)
        link((t * math.cos(d), -.05 - .11 * k, 1.1 + s * t * math.sin(d)), s * d, i % 2 == 0, steel)
        if i in (0, n - 1): # am Rahmen festgeschraubt
            u = t * 1.06; q = lathe([(0, 0), (.085, 0), (.085, .03), (.06, .045), (0, .045)], mat('#7f8b97', .35, metal=1), (u * math.cos(d), -.0, 1.1 + s * u * math.sin(d))); q.rotation_euler = (math.pi / 2, 0, 0)
            ball((u * math.cos(d), -.12 - .11 * k, 1.1 + s * u * math.sin(d)), .042, steel, (1, .7, 1))
metal_light(); shoot('kette', 760, 760, (0, -6, 1.1), (0, 0, 1.1), 1.6, world=.9)
clear(); gold = mat('#f0b43c', .26, metal=1); steel = mat('#c3ccd4', .2, metal=1)
box((0, -.35, .92), (.52, .2, .44), gold, .07); box((0, -.455, .92), (.4, .02, .32), mat('#d99a28', .35, metal=1), .01)
tube([(-.165, -.35, 1.08), (-.165, -.35, 1.24), (-.165, -.35, 1.33), (-.12, -.35, 1.43), (0, -.35, 1.47), (.12, -.35, 1.43), (.165, -.35, 1.33), (.165, -.35, 1.24), (.165, -.35, 1.08)], .043, steel)
o = lathe([(0, 0), (.052, 0), (.052, .02), (0, .02)], INK, (0, -.462, .965)); o.rotation_euler = (math.pi / 2, 0, 0); box((0, -.472, .885), (.045, .02, .13), INK, .008)
metal_light(); shoot('schloss', 760, 760, (0, -6, 1.1), (0, 0, 1.1), 1.6, world=.9)

# ---- Bilder der Spiele ----
CAM, AIM = (.0, -6.4, 2.5), (0, 0, .78)
clear(); y, r_ = mat('#ffcf5a', .16, coat=1), mat('#ff5a3c', .16, coat=1)
tube([(-1.1, -.1, .2), (-.8, -.2, .75), (-.35, -.2, .85), (-.25, -.25, .2), (.2, -.25, .1), (.25, -.2, .55), (.42, -.1, .6)], .15, y)
b = bpy.data.objects.new('b', None); sc.collection.objects.link(b)
lathe([(0, 0), (.05, .03), (.15, .2), (.17, .36), (.13, .5), (0, .5)], y, parent=b); lathe([(.135, .46), (.15, .5), (.14, .8), (.12, .84), (0, .84)], mat('#dfe6ec', .2, metal=1), parent=b)
lathe([(.12, .84), (.135, 1.1), (.1, 1.7), (.06, 2.15), (.03, 2.22), (0, 2.23)], mat('#2f74ee', .2, coat=1), parent=b)
b.location = (.12, -.3, .35); b.rotation_euler = (-.12, .62, 0); b.scale = (.86,) * 3
for p, s in (((-.75, -.5, .08), .11), ((.75, -.6, .1), .14), ((-1.0, .2, 1.2), .09)): ball(p, s, r_)
studio(); shoot('spiel-malen', 480, 480, CAM, AIM, lens=84, vivid=True)

clear(); g = mat('#2f8fff', .22, coat=.8); t = g.node_tree; N = t.nodes; bs = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
co, no, ra = N.new('ShaderNodeTexCoord'), N.new('ShaderNodeTexNoise'), N.new('ShaderNodeValToRGB'); no.inputs['Scale'].default_value = 1.7; no.inputs['Detail'].default_value = 2
ra.color_ramp.elements[0].position = .53; ra.color_ramp.elements[1].position = .55; ra.color_ramp.elements[0].color = lin('#2580f5'); ra.color_ramp.elements[1].color = lin('#3ecb7f')
t.links.new(co.outputs['Object'], no.inputs['Vector']); t.links.new(no.outputs[0], ra.inputs[0]); t.links.new(ra.outputs[0], bs.inputs['Base Color'])
ball((.3, .35, .92), .82, g)
def tile(s, p, rot, size, c):
    o = box(p, (size, size, size * .42), mat('#fff6e3', .3, coat=.6), size * .11, rot); word(s, size * .78, mat(c, .4), (0, 0, size * .2), (0, 0, 0), .012, .004, o)
tile('A', (-.62, -.62, .55), (1.35, .05, .22), .86, '#d23a28'); tile('S', (.72, -.85, .34), (1.3, -.1, -.3), .6, '#8549dc')
studio(); shoot('spiel-stadt', 480, 480, CAM, AIM, lens=84, vivid=True)

clear(); pawn(-.12, 0, 1.36, '#8e55e6', None, 'flat', .16)
e = bpy.data.objects.new('h', None); sc.collection.objects.link(e); e.location = (-.12, 0, 1.36 * 1.08); e.scale = (1.36,) * 3; e.rotation_euler = (-.1, .08, .16)
felt = mat('#25222f', .85)
lathe([(0, .02), (.2, .015), (.33, .0), (.375, .03), (.37, .045), (.2, .045), (.205, .06), (.19, .2), (.15, .27), (.08, .25), (0, .235)], felt, parent=e); lathe([(.21, .05), (.203, .115)], mat('#ff5a3c', .5), parent=e)
f = bpy.data.objects.new('g', None); sc.collection.objects.link(f); f.location = (-.12, 0, 1.36 * 1.0); f.scale = (1.36,) * 3; f.rotation_euler = (0, 0, .16)
for x in (-.092, .092): ball((x, -.215, .015), .085, mat('#0c0b12', .05, coat=1), (1, .42, .82), f)
tube([(-.06, -.24, .035), (0, -.25, .045), (.06, -.24, .035)], .014, mat('#0c0b12', .1), f)
m = bpy.data.objects.new('m', None); sc.collection.objects.link(m); m.location = (.68, -.62, .82); m.rotation_euler = (math.pi / 2 - .12, .5, -.1)
bpy.ops.mesh.primitive_torus_add(major_radius=.36, minor_radius=.055, major_segments=72, minor_segments=20); o = add(bpy.context.object, mat('#ffcf5a', .2, metal=1)); o.parent = m
gl = mat('#cfeaff', .02); bg_ = next(n for n in gl.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); bg_.inputs['Transmission Weight'].default_value = 1; bg_.inputs['IOR'].default_value = 1.12; bg_.inputs['Alpha'].default_value = .45
ball((0, 0, 0), .34, gl, (1, 1, .12), m); tube([(0, -.4, 0), (0, -.6, 0), (0, -.8, 0), (0, -1.0, 0)], .07, mat('#d23a28', .3, coat=.8), m)
studio(); shoot('spiel-spion', 480, 480, CAM, AIM, lens=84, vivid=True)

clear(); lathe([(0, 0), (.98, 0), (1.02, .05), (1.0, .26), (.92, .34), (0, .34)], mat('#fff6e3', .3, coat=.6), (0, 0, 0)); lathe([(.76, .33), (.8, .4), (.74, .43), (0, .43)], mat('#2b2937', .3, metal=.6))
lathe([(.68, .4), (.68, .55), (.62, .72), (.46, .86), (.24, .935), (0, .95)], mat('#ff3f2e', .14, coat=1))
word('?', 1.25, mat('#ffcf5a', .2, coat=1), (.02, -.05, 1.5), (math.pi / 2 - .1, .12, .1), .1, .045)
studio(); shoot('spiel-quiz', 480, 480, (0, -6.4, 3), (0, 0, .92), lens=80, vivid=True)

# Staubsauger-Simulator: Sauger und Beute kommen aus den fertigen Spielmodellen (erst sauger.py laufen lassen)
clear(); G3 = os.path.join(HERE, '..', 'sauger')
def paint():
    for m in bpy.data.materials:
        t = m.node_tree; b = t and next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not b or m.name.split('.')[0] not in ('matt', 'glanz', 'leucht') or m.get('fertig'): continue
        c = t.nodes.new('ShaderNodeVertexColor'); c.layer_name = 'Color'; t.links.new(c.outputs[0], b.inputs['Base Color']); m['fertig'] = 1
        if m.name.startswith('leucht'): t.links.new(c.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1
def fetch(file, names):
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(G3, file)); out = {}
    for o in set(bpy.data.objects) - old:
        if o.name in names: out[o.name] = o; o.rotation_mode = 'XYZ'
        else: bpy.data.objects.remove(o)
    paint(); return out
b = fetch('basis.glb', ('sauger-farbe', 'sauger-teile'))
b['sauger-farbe'].data.materials.clear(); b['sauger-farbe'].data.materials.append(mat('#ff5a3c', .2, coat=1))
for o in b.values(): o.location = (.2, .1, .05); o.rotation_euler = (0, 0, -.62); o.scale = (1.02,) * 3
def lay(o, p, rot, s): o.location = p; o.rotation_euler = rot; o.scale = (s,) * 3
k = fetch('keller.glb', ('sofa', 'socke', 'dose')); lay(k['sofa'], (.82, .3, 1.5), (.3, .45, .5), .26); lay(k['socke'], (-.88, -.7, .22), (.2, -.5, .3), .6); lay(k['dose'], (-.98, .2, .98), (.5, .7, 0), .5)
w = fetch('weltall.glb', ('planet', 'ringplanet')); lay(w['ringplanet'], (-.25, .3, 1.42), (.1, .1, 0), .24)
bpy.data.objects.remove(w['planet'])
studio(); shoot('spiel-sauger', 480, 480, CAM, AIM, lens=84, vivid=True)

# Keller-Farbchaos: Farbblaster mit Tank, Kugeln und Farbklecksen
clear(); import random; random.seed(4)
e = bpy.data.objects.new('b', None); sc.collection.objects.link(e); e.location = (.08, 0, .72); e.rotation_euler = (.1, .3, -.4); e.scale = (1.08,) * 3
dark, steel = mat('#2a2f3c', .32, coat=.5), mat('#b9c4cf', .22, metal=1); hot = mat('#ff6a2a', .16, coat=1); lime = mat('#4dff5e', .12, coat=1); gum = mat('#17181f', .8)
def part(o): o.parent = e; return o
part(box((.05, 0, 0), (1.05, .26, .3), hot, .07)); part(box((.1, 0, -.13), (.8, .29, .1), dark, .04)); part(box((-.62, 0, .02), (.4, .2, .2), dark, .05))
def rod(x0, x1, z, r, m): part(tube([(x0 + (x1 - x0) * i / 3, 0, z) for i in range(4)], r, m))
rod(-.8, -1.35, .02, .075, steel); rod(-1.3, -1.45, .02, .11, hot)
for x in (-.95, -1.05, -1.15): rod(x, x - .03, .02, .092, dark)
part(box((.28, 0, -.42), (.2, .2, .5), gum, .06)); part(box((-.3, 0, -.32), (.15, .16, .32), gum, .05)); part(tube([(.12, 0, -.2), (.05, 0, -.36), (-.1, 0, -.38), (-.16, 0, -.2)], .022, steel))
rod(.55, 1.12, -.05, .13, steel); rod(1.1, 1.2, -.05, .07, dark); part(tube([(.9, 0, .1), (.7, -.2, .22), (.35, -.2, .1)], .025, gum))
part(ball((-.02, 0, .42), .3, lime, (1.25, .85, .85))); part(ball((-.02, 0, .17), .13, dark, (1, 1, .8))); part(ball((-.02, 0, .69), .1, dark, (1.3, 1.1, .5)))
part(box((.42, -.14, .04), (.24, .02, .12), mat('#0b2a2e', .2, coat=1), .01)); part(box((.42, -.152, .04), (.17, .015, .05), mat('#1ee8ff', .3), .005))
def splat(x, y, z, r, c, n=11):
    m = mat(c, .08, coat=1); ball((x, y, z), r, m, (1, .2, 1))
    for i in range(n):
        a = i / n * 6.28 + random.uniform(-.2, .2); d = r * random.uniform(.85, 1.45); ball((x + math.cos(a) * d, y, z + math.sin(a) * d), r * random.uniform(.16, .4), m, (1, .3, 1))
splat(-1.0, 1.3, 1.42, .32, '#1ee8ff', 14); splat(1.0, 1.0, .3, .34, '#ff3fa4', 14); splat(-.62, .4, .02, .22, '#4dff5e', 12)
for p, r, c in (((-1.08, -.35, .42), .13, '#ff8a2a'), ((.6, -.2, 1.5), .14, '#ffe02e'), ((1.1, 0, 1.05), .1, '#4dff5e'), ((-.25, -.3, 1.72), .08, '#ff3fa4')): ball(p, r, mat(c, .1, coat=1))
studio(); shoot('spiel-farbe', 480, 480, CAM, AIM, lens=84, vivid=True)

# Schätz-Duell: großes Glas voller Kugeln, davor ein Lineal und zwei Tipp-Schilder
clear(); random.seed(11)
for i in range(150):
    a, d, z = random.uniform(0, 6.28), .6 * math.sqrt(random.random()), random.uniform(.17, 1.12)
    ball((math.cos(a) * d - .1, math.sin(a) * d + .15, z), random.uniform(.12, .15), mat(random.choice(('#ff7a2a', '#35e09a', '#ffcf3a', '#ff5f9d', '#2f9dff')), .14, coat=1))
g = mat('#dff6ff', .04, coat=1); t = g.node_tree; bs = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); bs.inputs['Alpha'].default_value = .16
lathe([(0, 0), (.72, 0), (.8, .08), (.8, 1.25), (.68, 1.42), (.68, 1.5)], g, (-.1, .15, 0))
lathe([(0, 1.66), (.7, 1.66), (.76, 1.62), (.76, 1.48), (.7, 1.46), (0, 1.46)], mat('#ff7a47', .25, coat=.8), (-.1, .15, 0))
def tag(s, p, col, rot, size=.34):
    e = bpy.data.objects.new('t', None); sc.collection.objects.link(e); e.location = p; e.rotation_euler = rot
    for o in (box((0, 0, 0), (.86, .1, .52), mat(col, .3, coat=.6), .05), box((0, -.045, 0), (.74, .04, .4), mat('#fff8ea', .5), .03)): o.parent = e
    word(s, size, mat('#1d1a24', .5), (0, -.075, 0), depth=.012, bevel=.004, parent=e)
tag('150', (.72, -.75, .86), '#0fa36c', (0, -.14, -.12)); tag('99?', (-.7, -.8, .3), '#8347dc', (0, .12, .12))
word('?', .72, mat('#ffcf3a', .2, coat=1), (.86, -.1, 1.72), (math.pi / 2, .2, -.2), .09, .035)
studio(); shoot('spiel-schaetz', 480, 480, CAM, AIM, lens=84, vivid=True)

# Schlechte Antwort gewinnt: goldener Haufen mit Glupschaugen als Pokal
clear(); gold, red = mat('#ffb92e', .16, coat=1, metal=.35), mat('#c22f4a', .25, coat=.8)
box((0, 0, .17), (1.35, 1.05, .34), mat('#2b2440', .3, coat=.8), .06); box((0, 0, .39), (1.1, .85, .12), red, .04)
box((0, -.55, .17), (.72, .04, .22), mat('#ffd368', .2, metal=.6, coat=1), .03); word('1', .22, mat('#2b2440', .4), (0, -.59, .17), depth=.012, bevel=.004)
for i, (R, r, z) in enumerate(((.4, .23, .64), (.31, .2, .94), (.2, .16, 1.2), (.09, .12, 1.4))):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=80, minor_segments=32); o = add(bpy.context.object, gold); o.location = (.03 * (-1) ** i, 0, z); o.rotation_euler = (.05, .09 * (-1) ** i, 0)
    ball((0, 0, z), R, gold, (1, 1, .5))
tube([(0, 0, 1.44), (.03, 0, 1.6), (.1, 0, 1.68), (.2, 0, 1.68)], .055, gold)
for x, r in ((-.2, .17), (.2, .2)): ball((x, -.44, 1.06), r, mat('#fffdf6', .1, coat=1)); ball((x * .82, -.44 - r * .8, 1.04), r * .42, mat('#17141f', .1, coat=1), (1, .5, 1))
tube([(-.24, -.62, .72), (-.1, -.67, .62), (.1, -.67, .62), (.24, -.62, .72)], .035, mat('#5b2712', .4))
for s in (-1, 1): tube([(s * .56, 0, .62), (s * .95, 0, .72), (s * .98, 0, 1.08), (s * .72, 0, 1.24), (s * .42, 0, 1.12)], .06, gold)
for p, r, c in (((-1.0, -.4, 1.5), .09, '#35e09a'), ((.95, -.3, 1.62), .11, '#ff5f9d'), ((1.08, -.5, .3), .08, '#35e09a')): ball(p, r, mat(c, .12, coat=1))
studio(); shoot('spiel-schlecht', 480, 480, CAM, AIM, lens=84, vivid=True)

# Caption This: Sofortbild mit cooler Figur, darunter der dicke Meme-Text
clear(); e = bpy.data.objects.new('f', None); sc.collection.objects.link(e)
for o in (box((0, .12, 1.0), (1.7, .1, 1.75), mat('#fff8ea', .45, coat=.3), .04), box((0, .06, 1.12), (1.46, .04, 1.3), mat('#1fa7b8', .5), .01), box((0, .03, .62), (1.46, .04, .3), mat('#ff8a3d', .5), .01)): o.parent = e
old = set(bpy.data.objects); pawn(0, -.12, 1.0, '#8e55e6', None, 'flat', 0); ich = [o for o in set(bpy.data.objects) - old if not o.parent]
f = bpy.data.objects.new('g', None); sc.collection.objects.link(f); f.parent = e; f.location = (0, -.05, .52)
for o in ich: o.parent = f
schw = mat('#0c0b12', .06, coat=1)
for x in (-.1, .1): box((x, -.4, 1.07), (.19, .05, .14), schw, .03).parent = f
box((0, -.4, 1.125), (.44, .05, .035), schw, .01).parent = f
def meme(s, z, size, y=-.5): word(s, size, mat('#ffffff', .3), (0, y, z), depth=.03, bevel=.006, parent=e); word(s, size, schw, (0, y + .05, z), depth=.03, bevel=.045, parent=e)
meme('LOL', .34, .74)
e.rotation_euler = (0, -.1, .16)
for p, r, c in (((-1.05, -.4, 1.75), .1, '#ff5f9d'), ((1.05, -.4, .45), .12, '#ffcf3a'), ((1.02, -.2, 1.85), .08, '#35e09a')): ball(p, r, mat(c, .12, coat=1))
studio(); shoot('spiel-meme', 480, 480, CAM, (0, 0, .95), lens=78, vivid=True)

# Pfand-Chaos: Dosenberg mit goldener Dose obenauf, davor eine Pfandmünze
clear(); random.seed(5); alu = mat('#c9d2da', .2, metal=.9)
def dose(p, rot, c, s=1, blitz='#ffffff'):
    e = bpy.data.objects.new('d', None); sc.collection.objects.link(e); e.location = p; e.rotation_euler = rot; e.scale = (s,) * 3
    old = set(bpy.data.objects)
    lathe([(0, -.4), (.17, -.4), (.215, -.34), (.215, .32), (.17, .39)], mat(c, .16, coat=1, metal=.35), (0, 0, 0))
    lathe([(0, .375), (.15, .375), (.165, .41), (.178, .41), (.18, .385)], alu, (0, 0, 0)); lathe([(0, -.41), (.165, -.41), (.18, -.39)], alu, (0, 0, 0))
    z = [(.05, .22), (-.1, -.02), (-.01, -.02), (-.06, -.24), (.1, .04), (.01, .04)]
    me = bpy.data.meshes.new('z'); me.from_pydata([(x, -.222 + abs(x) * .28, y) for x, y in z], [], [(0, 1, 2, 5), (2, 3, 4, 5)]); o = bpy.data.objects.new('z', me); sc.collection.objects.link(o); me.materials.append(mat(blitz, .3)); me.materials[0].use_backface_culling = False
    for o in set(bpy.data.objects) - old: o.parent = e
C = ['#1d1f2a', '#ff6a2a', '#17c06f', '#18a9d6']
B = {'#1d1f2a': '#4dff8e', '#ff6a2a': '#fff3dc', '#17c06f': '#10241c', '#18a9d6': '#fff3dc'}
for row, (n, z, y) in enumerate(((5, .3, .5), (4, .3, .05), (4, .72, .42), (3, 1.05, .3))):
    for i in range(n):
        c = C[(i * 3 + row * 2) % 4]; x = (i - (n - 1) / 2) * .47
        dose((x, y + random.uniform(-.08, .08), z + random.uniform(-.04, .05)), (random.uniform(-.35, .35), random.uniform(-.9, .9), random.uniform(-.5, .5)), c, 1.05, B[c])
dose((-.72, -.55, .3), (1.35, .3, .7), '#ff6a2a', 1.1, '#fff3dc'); dose((.02, -.1, 1.56), (.12, .22, .05), '#ffc02e', 1.35, '#7a3d00')
m = mat('#ffcf3a', .18, coat=1, metal=.45); bpy.ops.mesh.primitive_cylinder_add(radius=.36, depth=.11, vertices=80); o = add(bpy.context.object, m); o.location = (.62, -.72, .38); o.rotation_euler = (math.pi / 2, 0, -.2)
word('25', .34, mat('#7a3d00', .4), (.6, -.8, .38), (math.pi / 2, 0, -.2), .012, .006)
for p, r, c in (((-1.0, -.3, 1.55), .09, '#35f08f'), ((.98, -.3, 1.5), .1, '#ff7a47'), ((1.1, -.4, .95), .06, '#ffcf3a')): ball(p, r, mat(c, .12, coat=1))
studio(); shoot('spiel-pfand', 480, 480, CAM, (0, 0, .92), lens=80, vivid=True)

# Keller-Claim: drei dicke Flächen, darauf die Figur mit Krone, die gerade eine Spur zieht
clear()
def platte(pts, z, h, c, trim=None):
    k = bpy.data.curves.new('f', 'CURVE'); k.dimensions = '2D'; k.fill_mode = 'BOTH'; k.extrude = h / 2; k.bevel_depth = .045; k.bevel_resolution = 6; k.resolution_u = 24
    s = k.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1); s.use_cyclic_u = True
    for q, (x, y) in zip(s.bezier_points, pts): q.co = (x, y, 0); q.handle_left_type = q.handle_right_type = 'AUTO'
    k.materials.append(mat(c, .55, coat=.12)); o = bpy.data.objects.new('f', k); sc.collection.objects.link(o); o.location = (0, 0, z + h / 2); return o
platte([(-1.15, -.6), (-.75, -.95), (-.3, -.62), (.1, -.95), (.4, -.5), (.2, 0), (-.05, .1), (-.35, .5), (-.8, .22), (-1.15, .4)], 0, .22, '#ff6a2a')
platte([(.55, -.75), (1.15, -.5), (1.2, .2), (.75, .45), (.48, .1)], 0, .2, '#17c06f')
platte([(-.95, .62), (-.3, .68), (.4, .4), (.7, .62), (.45, 1.15), (-.4, 1.25), (-.95, 1.05)], 0, .2, '#8347dc')
tube([(.2, -.35, .27), (.55, -.42, .27), (.72, -.2, .27), (.62, .06, .27), (.42, .16, .3)], .075, mat('#ffb27a', .2, coat=1))
kopf = mat('#ff7a47', .16, coat=1); K = (.36, .2, .56); ball(K, .34, kopf)
for s in (-1, 1): ball((K[0] + s * .125 - .03, K[1] - .285, K[2] + .06), .095, mat('#ffffff', .15, coat=1), (1, .6, 1.15)); ball((K[0] + s * .125 - .045, K[1] - .345, K[2] + .05), .045, mat('#1b1a24', .1, coat=1), (1, .6, 1.15))
gold = mat('#ffcf3a', .18, coat=1, metal=.5)
lathe([(.2, 0), (.235, 0), (.235, .1), (.2, .1)], gold, (K[0], K[1], K[2] + .27))
for i in range(5):
    a = 2 * math.pi * i / 5 - math.pi / 2; x, y = K[0] + .218 * math.cos(a), K[1] + .218 * math.sin(a)
    lathe([(0, 0), (.075, 0), (0, .2)], gold, (x, y, K[2] + .35)); ball((x, y, K[2] + .56), .036, gold)
for p, r, c in (((-.95, -.3, 1.05), .09, '#ff9d3f'), ((1.05, -.3, .95), .1, '#35f08f'), ((-.55, -.2, 1.35), .06, '#b98cff')): ball(p, r, mat(c, .12, coat=1))
studio(); shoot('spiel-claim', 480, 480, (0, -5.2, 4.6), (.02, .05, .34), lens=86, vivid=True)

# Keller-Verräter: Unschuldsblick nach oben, pfeift ein Liedchen, hinter dem Rücken der Kartoffelsack
clear()
def jute(a, b):
    m = mat(a, .95); t = m.node_tree; N = t.nodes; bs = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    co, mp, wx, no, ra, bu = N.new('ShaderNodeTexCoord'), N.new('ShaderNodeMapping'), N.new('ShaderNodeTexWave'), N.new('ShaderNodeTexNoise'), N.new('ShaderNodeValToRGB'), N.new('ShaderNodeBump')
    no.inputs['Scale'].default_value = 14; no.inputs['Detail'].default_value = 6; wx.inputs['Scale'].default_value = 9; wx.inputs['Distortion'].default_value = 2.5
    ra.color_ramp.elements[0].position = .35; ra.color_ramp.elements[1].position = .68; ra.color_ramp.elements[0].color = lin(b); ra.color_ramp.elements[1].color = lin(a)
    t.links.new(co.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], no.inputs['Vector']); t.links.new(mp.outputs[0], wx.inputs['Vector']); t.links.new(no.outputs[0], ra.inputs[0]); t.links.new(ra.outputs[0], bs.inputs['Base Color'])
    bu.inputs['Strength'].default_value = .55; bu.inputs['Distance'].default_value = .04; t.links.new(wx.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], bs.inputs['Normal'])
    return m
sackm, seil = jute('#dcb474', '#ad8043'), mat('#6b3f1f', .8)
s = bpy.data.objects.new('s', None); sc.collection.objects.link(s); s.location = (.28, .24, .02); s.rotation_euler = (0, .13, -.12)
o = lathe([(0, 0), (.4, .01), (.57, .12), (.62, .36), (.58, .64), (.44, .9), (.24, 1.08), (.13, 1.18), (.15, 1.24), (.26, 1.4), (.31, 1.5), (.27, 1.5), (.1, 1.3), (0, 1.28)], sackm, parent=s)
for v in o.data.vertices: # Beulen von den Kartoffeln, oben ausgefranster Rand
    a = math.atan2(v.co.y, v.co.x); z = v.co.z
    k = 1 + .07 * math.sin(3 * a + 7 * z) * math.sin(math.pi * min(z, 1.1) / 1.1) + (.16 * math.sin(6 * a) if z > 1.35 else 0)
    v.co.x *= k; v.co.y *= k
for z, r in ((1.17, .15), (1.215, .152)):
    tube([(r * math.cos(i / 8 * math.pi), r * math.sin(i / 8 * math.pi), z + .012 * math.sin(i)) for i in range(19)], .028, seil, s)
tube([(.08, -.14, 1.2), (.22, -.27, 1.12), (.25, -.38, .95), (.31, -.42, .82)], .027, seil, s); tube([(.08, -.14, 1.2), (.06, -.3, 1.1), (.12, -.38, .92)], .027, seil, s)
flick = box((.17, -.585, .5), (.27, .05, .25), jute('#8f6a3a', '#6b4a22'), .02, (-.05, .12, .27)); flick.parent = s
for x, z, dx, dz in ((-.14, .06, .05, 0), (-.14, -.06, .05, 0), (.14, .04, .05, .01), (0, .13, 0, .045), (.03, -.13, 0, .045)):
    tube([(.17 + x - dx / 2, -.625 + x * .28, .5 + z - dz / 2), (.17 + x + dx / 2, -.625 + x * .28, .5 + z + dz / 2)], .012, mat('#fff1d6', .7), s)
def knolle(p, r, rot):
    o = ball(p, r, mat('#d9a457', .6, coat=.2), (1.35, 1, .92)); o.rotation_euler = rot
    for a, b in ((-.5, .3), (.2, -.1), (.55, .45)):
        q = Vector((a, -math.sqrt(max(0, 1 - a * a - b * b)), b)) * r; ball(q, r * .09, mat('#7a5226', .8), parent=o)
knolle((.86, -.52, .12), .14, (0, .25, .3)); knolle((.52, -.82, .095), .11, (0, -.3, -.4))
pawn(-.34, -.36, 1.5, '#e5483b', None, 'open', .1, (-1.1, 1.25))
H = 1.5 * .98
for x in (-.5, -.18): ball((x - .02 * (x + .34), -.665, H - .11), .05, mat('#ff9a8a', .5), (1.2, .3, .8))  # rote Bäckchen
def note(p, s, c, kipp):
    m = mat(c, .18, coat=1); e = bpy.data.objects.new('n', None); sc.collection.objects.link(e); e.location = p; e.scale = (s,) * 3; e.rotation_euler = (0, kipp, 0)
    ball((0, 0, 0), .11, m, (1.25, .8, .9), e); tube([(.12, 0, 0), (.12, 0, .16), (.12, 0, .32), (.12, 0, .46)], .03, m, e); tube([(.12, 0, .46), (.2, 0, .4), (.29, 0, .33), (.27, 0, .21)], .036, m, e)
note((-1.07, -.5, 1.22), .82, '#ffcf3a', -.22); note((-.93, -.3, 1.8), .56, '#35d0c0', .25)
bpy.ops.mesh.primitive_torus_add(major_radius=.23, minor_radius=.032, major_segments=72, minor_segments=18); o = add(bpy.context.object, mat('#ffd75a', .3, emit=1.1)); o.location = (-.31, -.36, 2.09); o.rotation_euler = (.28, .2, 0)
studio(); shoot('spiel-verrat', 480, 480, CAM, (0, 0, .98), lens=80, vivid=True)

# Keller-Galgen: Holzgalgen mit baumelnder Stoffpuppe, davor Buchstabenklötze mit einer Lücke
clear()
holz, seil = wood('#c98a4b', '#8a5428', (3, 3, 9)), mat('#e8cf9c', .85)
stahl = mat('#3b4652', .3, metal=1) if 'metal' in mat.__code__.co_varnames else mat('#3b4652', .3, coat=.6)
g = bpy.data.objects.new('g', None); sc.collection.objects.link(g); g.location = (0, .1, 0)
box((-.1, .12, .07), (1.9, .8, .14), holz, .03).parent = g
box((-.72, .12, 1.15), (.19, .19, 2.1), holz, .03).parent = g
b = box((-.1, .12, 2.12), (1.55, .19, .19), holz, .03); b.parent = g
b = box((-.45, .12, 1.84), (.68, .13, .13), holz, .02); b.rotation_euler = (0, -.785, 0); b.parent = g
for x, z in ((-.72, 2.12), (-.72, 1.58), (-.2, 2.12), (-.72, .24)): ball((x, .0, z), .045, stahl, (1, .5, 1), g)
# Puppe: Kopf und Körper aus Stoff, Knopfaugen, Nähte, Flicken; hängt am Hosenträger
p = bpy.data.objects.new('p', None); sc.collection.objects.link(p); p.location = (.38, .1, 2.04); p.rotation_euler = (0, .13, 0)
stoff, hemd, hose, faden, knopf = mat('#f0c48a', .9), mat('#ff6a2b', .85), mat('#2fbf71', .85), mat('#5a3418', .7), mat('#14121c', .1, coat=1)
tube([(0, .06, .02), (0, .1, -.2), (0, .14, -.6), (0, .16, -.9)], .03, seil, p)
ball((0, 0, -.56), .33, stoff, (1.06, .92, 1), p)
ball((0, .02, -1.1), .29, hemd, (.95, .75, 1.1), p)
ball((0, .02, -1.3), .26, hose, (1.02, .8, .72), p)
for s in (-1, 1):
    tube([(s * .2, 0, -.96), (s * .4, -.04, -.9), (s * .56, -.06, -.7)], .085, hemd, p); ball((s * .58, -.06, -.66), .11, stoff, parent=p)
    tube([(s * .12, 0, -1.38), (s * .17, -.05, -1.56), (s * .2, -.1, -1.68)], .095, hose, p); ball((s * .21, -.15, -1.73), .12, mat('#7b3fa8', .5), (1, 1.35, .8), p)
    tube([(s * .13, -.2, -.93), (s * .12, -.235, -1.08), (s * .12, -.22, -1.26)], .026, mat('#ffcf3a', .6), p)
ball((-.125, -.285, -.53), .085, knopf, (1, .45, 1), p); ball((.13, -.285, -.53), .07, knopf, (1, .45, 1), p)
for x, r in ((-.125, .02), (.13, .017)):
    for a, c in ((-1, -1), (1, 1)): ball((x + a * r, -.325, -.53 + c * r), .012, mat('#fff6e3', .5), parent=p)
tube([(-.13, -.28, -.7), (-.05, -.305, -.745), (.05, -.305, -.745), (.14, -.28, -.68)], .014, faden, p)
for x, z in ((-.08, -.727), (0, -.745), (.085, -.722)): tube([(x, -.31, z - .03), (x, -.31, z + .03)], .009, faden, p)
for k in range(7): a = -1.2 + k * .4; tube([(0, .02, -.28), (math.sin(a) * .1, -.02, -.2), (math.sin(a) * .22, -.05, -.21 - abs(a) * .06)], .026, mat('#c93422', .8), p)
# Buchstabenklötze, einer fehlt noch
def klotz(x, s, c, kipp):
    e = bpy.data.objects.new('k', None); sc.collection.objects.link(e); e.location = (x, -.72, .21); e.rotation_euler = (0, 0, kipp)
    box((0, 0, 0), (.42, .42, .42), mat(c, .35, coat=.5), .05).parent = e; word(s, .36, mat('#fff8ea', .3), (0, -.215, 0), depth=.015, bevel=.006, parent=e)
klotz(-.72, 'K', '#12805a', .1); klotz(-.24, 'E', '#12805a', -.06); klotz(.24, '?', '#ff7a1a', .08); klotz(.72, 'L', '#12805a', -.1)
studio(); shoot('spiel-galgen', 480, 480, CAM, (0, 0, 1.06), lens=84, vivid=True)

# Keller-Karten: Figur hält grinsend einen Fächer aus vier Karten, eine fünfte liegt schon davor
clear()
pawn(0, .25, 1.45, '#ff7a1a', None, 'open', 0, (0, 0))
def zeichen(art, e, y):
    m = mat('#fff8ea', .3, coat=.4)
    if art in '27': word(art, .5, m, (0, y, 0), depth=.012, bevel=.006, parent=e)
    elif art == '+': word('+2', .42, m, (0, y, 0), depth=.012, bevel=.006, parent=e)
    else:
        for s in (-1, 1): tube([(s * -.15, y, s * .07), (s * .02, y, s * .15), (s * .15, y, s * .06), (s * .1, y, s * -.02)], .032, m, e)
def spielkarte(p, rot, c, art):
    e = bpy.data.objects.new('k', None); sc.collection.objects.link(e); e.location = p; e.rotation_euler = rot
    box((0, .012, 0), (.66, .03, .96), mat('#14202a', .3, coat=.6), .05).parent = e
    box((0, -.01, 0), (.57, .03, .87), mat(c, .22, coat=1), .04).parent = e
    zeichen(art, e, -.035)
    for s in (-1, 1): ball((s * .2, -.03, s * .34), .04, mat('#fff8ea', .3), (1, .3, 1), e)
for i, (c, art) in enumerate((('#1f6fe0', '7'), ('#14a862', 'd'), ('#ffb300', '2'), ('#e0352b', '+'))):
    a = (i - 1.5) * .37
    spielkarte((math.sin(a) * 1.3, -.62 - i * .035, .1 + math.cos(a) * .62), (0, a, 0), c, art)
for s in (-1, 1): ball((s * .3, -.82, .22), .12, mat('#ff7a1a', .35, coat=.6))
studio(); shoot('spiel-karten', 480, 480, CAM, (0, 0, .84), lens=78, vivid=True)

"""The furry hopper of Pogo Jump: body, snout and green suit as one picture for the 2D game.

blender -b --factory-startup -P tools/models/hopper.py -- renderer/assets/sprites/hopper.webp

The game draws the legs, boots, board, spring and pupils itself. The script prints the place of the eyes for EYES in
renderer/games/pogo-cloud-jump/looks.js; VIEW must match HOPPER in renderer/core/sprites.js.
"""
import bpy, math, sys
import numpy as np
from mathutils import Matrix, Vector as V

VIEW = dict(w=2.5, h=2.1, x=.3, y=.7)      # part shown, in units of the model, seen from the middle of the hips
PIXELS = 700                               # width of the picture
HIP = 2.05                                 # height of the hips in the model
TURN = -40                                 # degrees: the face turns a little towards the viewer
STRANDS, LENGTH, THICK = 30000, .2, .0125
SUIT_TOP = 2.56                            # fur above, suit below
SNOUT, SNOUT_R = [(.25, 0, 3.0), (.86, 0, 2.95), (1.5, 0, 3.04)], [.31, .15, .2]
FUR, FUR_TIP = '#f8c81c', '#fff0a0'
SUIT = ('#2f8f3a', '#79c84a')              # stripes
LIP, LIP_INSIDE = '#e79a1d', '#4a2c12'
EYES = [(.455, -.205, 3.36), (.455, .205, 3.36)]; EYE = .135  # middles; alike on both sides of the snout


def col(h): return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)) + (1,)


def mat(c, rough=.45, coat=0.):
    m = bpy.data.materials.new('m'); m.use_nodes = True; i = m.node_tree.nodes['Principled BSDF'].inputs
    i['Base Color'].default_value = col(c); i['Roughness'].default_value = rough; i['Coat Weight'].default_value = coat; return m


def add(o, m, parent):
    o.data.materials.clear(); o.data.materials.append(m); o.parent = parent; o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return o


def half_width(z):
    """Radius of the body at the height z: a dome, and a rounded barrel below it."""
    d = z - 2.92; return .62 * math.sqrt(max(0, 1 - (d / .62) ** 2)) if d > 0 else .62 * math.sqrt(max(0, 1 - (-d / 1.07) ** 6))


def lathe(name, rings, flat=.9):
    n, vs, fs = 96, [], []
    for r, z in rings: vs += [(r * math.cos(k / n * math.tau), flat * r * math.sin(k / n * math.tau), z) for k in range(n)]
    for j in range(len(rings) - 1): fs += [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for k in range(n)]
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o


def colours(me, values, name='c'):
    a = me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[values, np.ones(len(values))].ravel())


def vertex_colour(rough):
    m = mat('#ffffff', rough); t = m.node_tree; n = t.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'c'; p = t.nodes['Principled BSDF']; t.links.new(n.outputs[0], p.inputs['Base Color']); p.inputs['Specular IOR Level'].default_value = .2; return m


def body():
    o = lathe('body', [(half_width(z), z) for z in np.r_[np.linspace(1.851, 2.92, 40), 2.92 + .62 * np.sin(np.linspace(.04, math.pi / 2 - .01, 30))]])
    c = bpy.data.curves.new('s', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1; c.bevel_resolution = 10; c.use_fill_caps = True; c.resolution_u = 20; s = c.splines.new('BEZIER'); s.bezier_points.add(len(SNOUT) - 1)
    for b, p, r in zip(s.bezier_points, SNOUT, SNOUT_R): b.co = p; b.radius = r; b.handle_left_type = b.handle_right_type = 'AUTO'
    t = bpy.data.objects.new('s', c); bpy.context.collection.objects.link(t); bpy.ops.object.select_all(action='DESELECT'); t.select_set(True); bpy.context.view_layer.objects.active = t; bpy.ops.object.convert(target='MESH')
    o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.fill_holes(sides=0); bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.join()
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .035; q = o.modifiers.new('q', 'SMOOTH'); q.iterations = 10; q.factor = .6
    for m in ('r', 'q'): bpy.ops.object.modifier_apply(modifier=m)
    return o


def suit(parent):
    """A ribbed suit in two greens over the lower part, with a thick collar edge."""
    rings, cs = [], []
    for z in np.linspace(1.853, SUIT_TOP, 200):
        t = (z - 1.853) / (SUIT_TOP - 1.853); band = int(t * 5 - 1e-6); u = t * 5 - band; rings.append((half_width(z) + .055 + .018 * math.sin(math.pi * u) ** .5, z)); cs.append(np.array(col(SUIT[band % 2])[:3]))
    rings.append((half_width(SUIT_TOP) - .05, SUIT_TOP + .01)); cs.append(cs[-1]); o = lathe('suit', rings); colours(o.data, np.repeat(cs, 96, 0)); add(o, vertex_colour(.75), parent)


def fur(o, holes, parent):
    rng = np.random.default_rng(4); me = o.data; me.calc_loop_triangles(); co = np.array([v.co[:] for v in me.vertices]); nr = np.array([v.normal[:] for v in me.vertices]); T = np.array([t.vertices[:] for t in me.loop_triangles])
    a, b, c = co[T[:, 0]], co[T[:, 1]], co[T[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1); i = rng.choice(len(T), STRANDS, p=ar / ar.sum()); u, v = rng.random((2, STRANDS)); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; w = 1 - u - v
    mix = lambda X: (X[T[i, 0]].T * w + X[T[i, 1]].T * u + X[T[i, 2]].T * v).T
    tip = np.array(SNOUT[-1]); axis = tip - np.array(SNOUT[-2]); axis /= np.linalg.norm(axis)
    p, q = mix(co), mix(nr); ok = ((p - tip) @ axis < -.02) & (p[:, 2] > SUIT_TOP - .03)
    p, q = p[ok], q[ok]; n = len(p); on = np.clip((p[:, 0] - .5) / .35, 0, 1)
    flow = np.stack([-.15 + on * 1.1, np.zeros(n), -.95 + on * .75], 1) + rng.normal(0, .17, (n, 3)); d = q * .6 + flow * (1 - np.clip(q[:, 2:3], 0, 1) * .35); d /= np.linalg.norm(d, axis=1)[:, None]
    ln = LENGTH * (1 - .45 * on) * rng.uniform(.65, 1.2, n); free = np.ones(n, bool)
    for h in holes:
        for t in (0, .35, .7, 1): free &= np.linalg.norm(p + d * (ln * t)[:, None] - np.array(h), axis=1) > EYE * 1.03
    # nothing may hang in front of an eye in the picture
    a = math.radians(TURN); side, deep = np.array([math.cos(a), -math.sin(a), 0]), np.array([math.sin(a), math.cos(a), 0])
    for h in holes:
        for t in (0, .5, 1): g = p + d * (ln * t)[:, None] - np.array(h); free &= (np.hypot(g @ side, g[:, 2]) > EYE * .97) | (g @ deep > 0)
    p, q, on, d, ln = p[free], q[free], on[free], d[free], ln[free]; n = len(p); wd = THICK * rng.uniform(.8, 1.25, n); s = np.cross(q, d); s /= np.linalg.norm(s, axis=1)[:, None] + 1e-9; m = np.cross(s, d); down = np.array([0, 0, 1])
    C = np.array(col(FUR)[:3]) * rng.uniform(.8, 1.15, (n, 1)); E = C * .68 + np.array(col(FUR_TIP)[:3]) * .32; P, K = [], []
    for t, k in ((0, 1), (.5, .8)):
        mid = p + d * (ln * t)[:, None] + q * .03 * t - down * (.03 * t * t)
        for an in (0, 2.094, 4.189): P.append(mid + (s * math.cos(an) + m * math.sin(an)) * (wd * k)[:, None]); K.append(C * (.5 if t == 0 else .95))
    P.append(p + d * ln[:, None] + q * .01 - down * .05); K.append(E); F = np.array([(0, 1, 4), (0, 4, 3), (1, 2, 5), (1, 5, 4), (2, 0, 3), (2, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6)])
    me = bpy.data.meshes.new('fur'); me.from_pydata(np.stack(P, 1).reshape(-1, 3).tolist(), [], (np.arange(n)[:, None, None] * 7 + F[None]).reshape(-1, 3).tolist()); colours(me, np.stack(K, 1).reshape(-1, 3))
    h = bpy.data.objects.new('fur', me); bpy.context.collection.objects.link(h); add(h, vertex_colour(.7), parent)


def light(p, e, size, c):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = size; l.color = c; o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = (V((0, 0, 2.7)) - V(p)).to_track_quat('-Z', 'Y').to_euler()


bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; R = S.render; R.engine = 'BLENDER_EEVEE'; R.film_transparent = True; R.resolution_x = PIXELS; R.resolution_y = round(PIXELS * VIEW['h'] / VIEW['w']); S.eevee.taa_render_samples = 64; S.view_settings.view_transform = 'Standard'
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; B = S.world.node_tree.nodes['Background']; B.inputs[0].default_value = (.7, .82, 1, 1); B.inputs[1].default_value = .7
light((-4, -6, 7.5), 880, 3, (1, .95, .86)); light((6, -4, 3), 260, 4, (.8, .9, 1)); light((3, 5, 6), 800, 2, (1, .92, .78))
root = bpy.data.objects.new('root', None); S.collection.objects.link(root); o = body(); add(o, mat(FUR, .9), root); suit(root); fur(o, EYES, root)
turn = Matrix.Rotation(math.radians(TURN), 4, 'Z')
for c in map(V, EYES):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=EYE, location=c); add(bpy.context.object, mat('#ffffff', .15, 1), root); s = turn @ c; print('EYE', round(s.x, 3), round(s.z - HIP, 3), EYE)
a, b = V(SNOUT[-2]), V(SNOUT[-1]); t = (b - a).normalized(); e = t.to_track_quat('Z', 'Y').to_euler()
bpy.ops.mesh.primitive_torus_add(major_segments=96, minor_segments=24, major_radius=.18, minor_radius=.042, location=b - t * .01, rotation=e); add(bpy.context.object, mat(LIP, .45, .4), root)
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=.17, depth=.06, location=b + t * .005, rotation=e); add(bpy.context.object, mat(LIP_INSIDE, .6), root)
root.rotation_euler = (0, 0, math.radians(TURN)); cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = VIEW['w']; c = bpy.data.objects.new('c', cam); S.collection.objects.link(c); S.camera = c; c.location = (VIEW['x'], -12, HIP + VIEW['y']); c.rotation_euler = (math.pi / 2, 0, 0)
R.image_settings.file_format = 'WEBP'; R.image_settings.color_mode = 'RGBA'; R.image_settings.quality = 93; R.filepath = bpy.path.abspath(sys.argv[sys.argv.index('--') + 1]); R.use_file_extension = False; bpy.ops.render.render(write_still=True)

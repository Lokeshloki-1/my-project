"""Models and renders the Thangam Gold product pictures with Blender.
Setup: pip install bpy==5.2.6 fonttools brotli skia-pathops   (Python 3.13)
Usage: python render_products.py OUT_DIR SIZE SAMPLES [name ...]   e.g. out 840 96 p3
Add "turn=30" before the names to render that many views of one full turn, for drag to rotate.
Writes PNG files; convert them to WebP for images/."""
import bpy, bmesh, sys, os, math, random, tempfile
from math import sin, cos, pi, radians as rad
from mathutils import Vector, Matrix, Euler
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont, OverlapMode
HERE = tempfile.mkdtemp()   # Blender needs fixed-weight .ttf files, made here from the site's fonts
for name, weight in (("fraunces", 700), ("inter-ext", 520), ("inter", 700)):
    font = TTFont(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../fonts", name + ".woff2"))
    font = instantiateVariableFont(font, {"wght": weight}, overlap=OverlapMode.REMOVE); font.flavor = None; font.save(os.path.join(HERE, name + ".ttf"))
OUT, SIZE, SPP = os.path.abspath(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
WANT = [a for a in sys.argv[4:] if "=" not in a]
TURN = next((int(a[5:]) for a in sys.argv[4:] if a.startswith("turn=")), 0)
M = {}

# ---------- materials ----------
def mat(name, color, metal=0, rough=.1, trans=0, ior=1.5, coat=0, bump=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree; b = n.nodes["Principled BSDF"]
    for k, v in {"Base Color":(*color, 1), "Metallic":metal, "Roughness":rough, "Transmission Weight":trans, "IOR":ior, "Coat Weight":coat}.items(): b.inputs[k].default_value = v
    if bump:
        t = n.nodes.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = 260 if name == "floor" else 9; t.inputs["Detail"].default_value = 6
        c = n.nodes.new("ShaderNodeTexCoord"); n.links.new(c.outputs["Object"], t.inputs["Vector"])
        u = n.nodes.new("ShaderNodeBump"); u.inputs["Strength"].default_value = bump; u.inputs["Distance"].default_value = .01
        n.links.new(t.outputs[0], u.inputs["Height"]); n.links.new(u.outputs[0], b.inputs["Normal"])
    M[name] = m
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); M.clear(); _ball.clear()
    mat("gold", (.95, .58, .17), 1, .13, bump=.02); mat("satin", (.93, .56, .16), 1, .3)
    mat("coin", (1, .62, .16), 1, .24, bump=.02)
    mat("diamond", (1, 1, 1), 0, 0, 1, 2.42); mat("ruby", (.72, .004, .03), 0, 0, 1, 1.77)
    mat("rubycab", (.35, .002, .015), 0, .04, .35, 1.77, 1); mat("pearl", (.72, .64, .53), 0, .2, 0, 1.6, .8)
    mat("floor", (.74, .62, .46), 0, .62, bump=.12)

# ---------- mesh helpers ----------
def add(verts, faces, m, smooth=True, parent=None, loc=(0,0,0), rot=(0,0,0), scale=1):
    me = bpy.data.meshes.new("m"); me.from_pydata(verts, [], faces); me.update()
    me.materials.append(M[m])
    if smooth: me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return link(bpy.data.objects.new("o", me), parent, loc, rot, scale)
def link(o, parent=None, loc=(0,0,0), rot=(0,0,0), scale=1):
    bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    o.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale; o.parent = parent
    return o
def empty(**k): return link(bpy.data.objects.new("e", None), **k)
def grid(fn, nu, nv, cu=True, cv=True):
    vs = [fn(i / nu if cu else i / (nu - 1), j / nv if cv else j / (nv - 1)) for i in range(nu) for j in range(nv)]
    fs = [(i*nv+j, ((i+1) % nu)*nv+j, ((i+1) % nu)*nv+(j+1) % nv, i*nv+(j+1) % nv) for i in range(nu - (not cu)) for j in range(nv - (not cv))]
    return vs, fs
_ball = {}
def ball(r, loc, m="gold", parent=None, scale=(1,1,1)):
    key = m
    if key not in _ball or _ball[key][1] != id(M[m]):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=1)
        me = bpy.data.meshes.new("ball"); bm.to_mesh(me); bm.free(); me.materials.append(M[m])
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); _ball[key] = (me, id(M[m]))
    return link(bpy.data.objects.new("b", _ball[key][0]), parent, loc, scale=tuple(r * s for s in scale))
def torus(R, r, m="gold", nu=160, nv=28, sx=1, **k):
    def f(u, v):
        a, b = u*2*pi, v*2*pi; q = R + r*cos(b); return (q*cos(a)*sx, q*sin(a), r*sin(b))
    return add(*grid(f, nu, nv), m, **k)
def lathe(prof, m="gold", n=180, mod=None, **k):
    """prof: list of (radius, z). mod(angle_index, j, r) may change the radius."""
    vs, fs = grid(lambda u, v: (0,0,0), n, len(prof), True, False)
    vs = []
    for i in range(n):
        a = i/n*2*pi
        for j, (r, z) in enumerate(prof):
            q = mod(i, j, r) if mod else r; vs.append((q*cos(a), q*sin(a), z))
    return add(vs, fs, m, **k)
def tube(pts, r, m="gold", parent=None, cyclic=False, **k):
    c = bpy.data.curves.new("c", "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = 6; c.resolution_u = 16; c.use_fill_caps = True
    s = c.splines.new("BEZIER"); s.bezier_points.add(len(pts) - 1); s.use_cyclic_u = cyclic
    for p, q in zip(s.bezier_points, pts): p.co = q; p.handle_left_type = p.handle_right_type = "AUTO"
    c.materials.append(M[m]); return link(bpy.data.objects.new("t", c), parent, **k)
def hull(pts, m, **k):
    bm = bmesh.new(); [bm.verts.new(p) for p in pts]
    bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.dissolve_limit(bm, angle_limit=.002, verts=bm.verts, edges=bm.edges)
    me = bpy.data.meshes.new("gem"); bm.to_mesh(me); bm.free(); me.materials.append(M[m])
    return link(bpy.data.objects.new("gem", me), **k)
def gem(m="diamond", outline=None, depth=1, **k):
    o = outline or (lambda a: (cos(a), sin(a))); p = []
    def ringp(n, r, z, off=0):
        for i in range(n): x, y = o((i + off)/n*2*pi); p.append((x*r, y*r, z*depth))
    ringp(8, .56, .34); ringp(8, .8, .2, .5); ringp(16, 1, .02); ringp(16, 1, -.03); ringp(8, .42, -.55, .5); p.append((0, 0, -.88*depth))
    return hull(p, m, **k)
def petal(L, W, H, m="gold", **k):
    def f(u, v):
        w = W * sin(pi * min(1, u)**.75)**.8 if 0 < u < 1 else 0; s = v*2 - 1
        return (s*w, u*L, H*(sin(pi*u)**.5 if 0 < u < 1 else 0)*((1 - s*s)**.6 + .18*math.exp(-(s*7)**2)))
    return add(*grid(f, 36, 25, False, False), m, **k)
def text(s, size, font, depth=.012, m="coin", parent=None, loc=(0,0,0), rot=(0,0,0)):
    c = bpy.data.curves.new("t", "FONT"); c.body = s; c.size = size; c.extrude = depth; c.bevel_depth = size*.018; c.bevel_resolution = 3
    c.font = bpy.data.fonts.load(os.path.join(HERE, font + ".ttf"), check_existing=True); c.align_x = "CENTER"; c.offset_y = -.36*size
    c.materials.append(M[m]); return link(bpy.data.objects.new("t", c), parent, loc, rot)
def flower(parent, loc, rot, r, n=8, center="rubycab"):
    e = empty(parent=parent, loc=loc, rot=rot)
    for i in range(n): petal(r, r*.42, r*.24, parent=e, rot=(0, 0, i/n*2*pi))
    torus(r*.33, r*.06, parent=e, loc=(0, 0, r*.22), nu=40, nv=12); ball(r*.3, (0, 0, r*.2), center, e, (1, 1, .75))
    return e

# ---------- products ----------
def coin_body(e, blank=False):
    R, h = 1, .055
    prof = [(0, h), (.3, h), (.85, h), (.86, h), (.875, h+.004), (.89, h+.03), (.905, h+.036), (.97, h+.036), (.99, h+.028), (1, h+.01), (1, -h-.01), (.99, -h-.028), (.97, -h-.036), (.905, -h-.036), (.875, -h), (0, -h)]
    lathe(prof, "coin", 720, lambda i, j, r: r - (.011 if i % 4 < 2 and j in (9, 10) else 0), parent=e)
    if not blank:
        for i in range(90): a = i/90*2*pi; ball(.0135, (.835*cos(a), .835*sin(a), h), "coin", e)
def arc(e, s, r, size, mid=90, step=8.2, flip=False, font="fraunces"):
    for i, ch in enumerate(s):
        off = (i - (len(s) - 1)/2)*step; a = rad(mid + off if flip else mid - off)
        text(ch, size, font, parent=e, loc=(r*cos(a), r*sin(a), .058), rot=(0, 0, a + pi/2 if flip else a - pi/2))
def rupee(e, body=True):
    if body: coin_body(e)
    text("\u20b9", .92, "inter-ext", .03, parent=e, loc=(0, 0, .058))
    arc(e, "THANGAM GOLD", .68, .185, step=10.5); arc(e, "24K 999.9", .69, .16, 270, 9, True, "inter")
def lotus(e, body=True):
    if body: coin_body(e)
    b = empty(parent=e, loc=(0, -.13, .05))
    for n, L, W, sp, z in ((7, .56, .13, 78, 0), (6, .52, .125, 58, .012), (5, .47, .12, 40, .024), (3, .4, .11, 17, .036)):
        for i in range(n): petal(L, W, .045, "coin", parent=b, loc=(0, 0, z), rot=(0, 0, rad(-sp + 2*sp*i/(n-1))))
    for i in range(5): petal(.2, .075, .04, "coin", parent=b, loc=(0, .02, .03), rot=(0, 0, rad(120 + 30*i)))
    for k in range(1): tube([(x/10*(.42-.1*k), -.24 + .012*sin(x*1.6), 0) for x in range(-10, 11)], .011, "coin", b)
    arc(e, "24K 999.9", .69, .16, 270, 9, True, "inter")
def stand(t, z=0, x=0, y=0): return empty(loc=(x, y, 1*sin(rad(t)) + .07*cos(rad(t))), rot=(rad(t), 0, rad(z)))
def p1():
    c = stand(80 if TURN else 66, 16); lotus(c); rupee(empty(parent=c, rot=(0, pi, 0)), False)
    if not TURN: rupee(empty(loc=(-.75, .85, .092), rot=(0, 0, .5)))
    cam((.3, -5.2, 2.35), (-.04, .05, .84), 62, key=(2.6, 250))
def p2():
    c = stand(80 if TURN else 66, -16); rupee(c); lotus(empty(parent=c, rot=(0, pi, 0)), False)
    for i, (x, y) in enumerate(() if TURN else ((.72, .95), (.77, .9))): rupee(empty(loc=(x, y, .092 + .184*i), rot=(0, 0, i*2)))
    cam((-.3, -5.2, 2.35), (.06, .05, .84), 62, key=(-2.6, 250))
def band(R, w, th, n=300, taper=None, **k):
    def f(u, v):
        a, b = u*2*pi, v*2*pi; s = taper(a) if taper else 1
        c, d = cos(b), sin(b); c = abs(c)**.8*(1 if c > 0 else -1); q = R + th*c*(1 if c > 0 else .5)
        return (q*cos(a), q*sin(a), w*s*d)
    return add(*grid(f, n, 40), "gold", **k)
def p3():
    e = empty(loc=(0, 0, 1.075), rot=(rad(90), 0, rad(28)))   # ring stands up; its +Y is up
    band(1, .15, .075, taper=lambda a: 1 - .38*max(0, sin(a))**6, parent=e)
    h = empty(parent=e, loc=(0, 1.42, 0), rot=(rad(-90), 0, 0)); gr = .44
    gem(parent=h, scale=gr, rot=(0, 0, .2))
    torus(.24, .026, parent=h, loc=(0, 0, -.25), nu=80); torus(.15, .03, parent=h, loc=(0, 0, -.37), nu=80)
    for i in range(6):
        a = i/6*2*pi + .3; P = lambda r, z: (r*cos(a), r*sin(a), z)
        tube([P(.13, -.38), P(.26, -.24), P(.43, -.04), P(.455, .05), P(.41, .1)], .031, parent=h); ball(.036, P(.408, .1), parent=h)
    cam((.5, -6.6, 2.7), (.02, 0, 1.22), 60)
def p8():
    e = empty(loc=(0, 0, 1.09), rot=(rad(90), 0, rad(38)))
    def f(u, v):
        a = u*2*pi; s = v*2 - 1; tri = lambda x: abs((x % 1)*2 - 1)
        return ((1.05 + .022*(tri(u*36 + abs(s)*.9)) - .02*s*s)*cos(a), (1.05 + .022*(tri(u*36 + abs(s)*.9)) - .02*s*s)*sin(a), .2*s)
    add(*grid(f, 1080, 41, True, False), "gold", parent=e); band(1.0, .275, .055, parent=e)
    for z in (-.232, .232):
        for i in range(110): a = i/110*2*pi; ball(.029, (1.05*cos(a), 1.05*sin(a), z), parent=e)
    cam((.4, -6, 2.5), (0, 0, 1), 66)
def p5():
    def one(e):
        h = .2; band(1.5, h, .05, 400, parent=e)
        for z in (-h*.9, h*.9):
            torus(1.545, .022, parent=e, loc=(0, 0, z), nu=300, nv=14)
            for i in range(150): a = i/150*2*pi; ball(.027, (1.56*cos(a), 1.56*sin(a), z*.76), parent=e)
        for i in range(20):
            a = i/20*2*pi
            flower(e, (1.545*cos(a), 1.545*sin(a), 0), Euler((rad(90), 0, a + pi/2)), .125)
            b = a + pi/20
            for z in (-.06, 0, .06): ball(.03 if z == 0 else .02, (1.565*cos(b), 1.565*sin(b), z), parent=e)
    one(empty(loc=(-.1, -.1, .21))); one(empty(loc=(.1, .16, .63), rot=(0, 0, .13)))
    cam((.3, -6.6, 3.7), (0, 0, .36), 60)
def p6():
    tube([(-3, 0, 3.32), (0, 0, 3.32), (3, 0, 3.32)], .045, "satin")["fixed"] = 1
    for x, ry in ((-.72, .25), (.72, -.2)):
        e = empty(loc=(x, 0, 0), rot=(0, 0, ry))
        tube([(0, .09, 3.0), (0, .1, 3.25), (0, 0, 3.39), (0, -.1, 3.25), (0, -.1, 2.78)], .02, parent=e)
        flower(e, (0, -.1, 2.68), (rad(90), 0, 0), .33, 10)
        for i in range(20): a = i/20*2*pi; ball(.032, (.37*cos(a), -.1, 2.68 + .37*sin(a)), parent=e)
        torus(.37, .018, parent=e, loc=(0, -.09, 2.68), rot=(rad(90), 0, 0))
        torus(.06, .016, parent=e, loc=(0, -.08, 2.25), rot=(rad(90), 0, 0), nu=40); ball(.075, (0, -.05, 2.13), parent=e)
        # bell: ribbed dome with a double wall
        dome = [(.05, 2.1), (.1, 2.07), (.13, 2.03)] + [(.13 + .47*sin(t/14*pi/2), 1.55 + .48*cos(t/14*pi/2)) for t in range(1, 15)] + [(.62, 1.5), (.64, 1.46), (.6, 1.45), (.56, 1.52), (.4, 1.8), (.02, 1.95)]
        lathe(dome, "gold", 288, lambda i, j, r: r + (.016*abs(sin(i/288*pi*18)) if 4 < j < 17 else 0), parent=e, loc=(0, -.05, 0))
        for R, z, n, r in ((.655, 1.47, 46, .042), (.612, 1.6, 54, .03), (.2, 2.005, 20, .028)):
            for i in range(n): a = i/n*2*pi; ball(r, (R*cos(a), R*sin(a) - .05, z), parent=e)
        for i in range(12):
            a = i/12*2*pi; ball(.05, (.6*cos(a), .6*sin(a) - .05, 1.735), "rubycab", e); torus(.055, .012, parent=e, loc=(.59*cos(a), .59*sin(a) - .05, 1.735), rot=(rad(65), 0, a + pi/2), nu=28, nv=10)
        for i in range(18):
            a = i/18*2*pi; X, Y = .62*cos(a), .62*sin(a) - .05
            torus(.03, .009, parent=e, loc=(X, Y, 1.4), rot=(rad(90), 0, a), nu=24, nv=8); ball(.068, (X, Y, 1.305), "pearl", e, (1, 1, 1.12)); ball(.02, (X, Y, 1.22), parent=e)
    cam((.1, -7.6, 2.35), (0, 0, 2.27), 72, wall=1.6, f=9)
def links(pts, r, step, m="gold", parent=None):
    """Cable chain: links laid along a polyline, turned 90 degrees one after another."""
    P = [Vector(p) for p in pts]; d = 0; out = []; nxt = 0
    for a, b in zip(P, P[1:]):
        L = (b - a).length
        while nxt <= d + L: out.append((a.lerp(b, (nxt - d)/L), (b - a).normalized())); nxt += step
        d += L
    for i, (c, t) in enumerate(out):
        q = t.to_track_quat("X", "Z").to_matrix() @ Matrix.Rotation(rad(40 if i % 2 else -45), 3, "X")
        torus(r, r*.27, sx=1.45, loc=c, rot=q.to_euler(), nu=28, nv=10, m=m, parent=parent)
def p7():
    pear = lambda a: (sin(a)*abs(sin(a/2))**.75*.98, -cos(a)*1.12 + .0)
    root = empty(loc=(0, 0, 2.2), rot=(rad(90), 0, 0)); e = empty(parent=root, loc=(0, -.62, 0))
    gem("ruby", pear, .85, parent=e, scale=.62)
    def rim(s, z, r, m="gold"):
        n = 220; vs = [Vector((*pear(i/n*2*pi), 0))*s for i in range(n)]
        c = bpy.data.curves.new("c", "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = 6; sp = c.splines.new("POLY"); sp.points.add(n - 1); sp.use_cyclic_u = True
        for p, v in zip(sp.points, vs): p.co = (v.x, v.y, z, 1)
        c.materials.append(M[m]); link(bpy.data.objects.new("rim", c), e)
    rim(.635, 0, .032); rim(.74, -.06, .075); rim(.85, -.04, .028); rim(.6, -.2, .06)
    N = 30; dense = [Vector(pear(i/2000*2*pi))*.745 for i in range(2001)]; cum = [0]
    for a, b in zip(dense, dense[1:]): cum.append(cum[-1] + (b - a).length)
    for i in range(N):
        g = (i + .5)/N*cum[-1]; k = next(j for j, c in enumerate(cum) if c >= g); v = dense[k]
        gem(parent=e, loc=(v.x, v.y, .025), scale=.06, rot=(0, 0, i)); 
        w = dense[min(2000, next(j for j, c in enumerate(cum) if c >= min(cum[-1], (i + 1)/N*cum[-1])))]; ball(.02, (w.x*1.06, w.y*1.06, .035), parent=e); ball(.02, (w.x*.94, w.y*.94, .035), parent=e)
    torus(.09, .026, parent=e, loc=(0, 1.02, 0), rot=(0, rad(35), 0), nu=50); band(.13, .075, .025, 80, parent=e, loc=(0, 1.2, .03), rot=(0, rad(90), 0))
    for s in (-1, 1): links([(s*x, y, 0) for i, (x, y) in enumerate(((.0, .6), (.13, .82), (.3, 1.1), (.52, 1.5), (.78, 2.0), (1.0, 2.6), (1.15, 3.4), (1.2, 4.4)))], .05, .104, parent=root)
    cam((.9, -7, 2.3), (0, 0, 1.82), 84, wall=1.6, f=9)
def p4():
    n = 6000; path = []
    for i in range(n + 1):
        a = i/n*2*pi; r = 1.42 + .13*sin(3*a + .6) + .07*sin(5*a); path.append(Vector((r*cos(a)*1.0, r*sin(a)*1.12, .057)))
    d = 0; nxt = 0; k = 0
    for a, b in zip(path, path[1:]):
        L = (b - a).length
        if d >= nxt:
            r = .056 if k % 6 else .076; p = a.copy(); p.z = r + .002
            if k % 6: ball(r, p)
            else:
                t = (b - a).to_track_quat("Z", "Y"); e = empty(loc=p, rot=t.to_euler(), scale=.56)
                lathe([(.02, -.16), (.07, -.15), (.11, -.1), (.135, 0), (.11, .1), (.07, .15), (.02, .16)], "gold", 60, lambda i, j, r: r*(1 - .09*(i % 6 < 3)), parent=e, smooth=False)
            nxt = d + (.137 if (k + 1) % 6 == 0 or k % 6 == 0 else .112); k += 1
        d += L
    tube([(p.x, p.y, .057) for p in path[::150][:-1]], .012, cyclic=True)
    cam((.5, -4.9, 4.6), (0, -.08, .05), 68, f=8)
def coin():
    rupee(empty(rot=(rad(80), 0, rad(-14)))); cam((0, -6, .5), (0, 0, 0), 85, floor=False)
def stacks():
    random.seed(4)
    for x, n in ((-2.4, 4), (0, 5), (2.4, 6)):
        for i in range(n): coin_body(empty(loc=(x + random.uniform(-.05, .05), random.uniform(-.05, .05), .092 + .184*i), rot=(0, 0, random.random()*6)), True)
        rupee(empty(loc=(x, 0, .092 + .184*n)))
    cam((0, -11, 3.6), (0, 0, .55), 50, floor=False); bpy.context.scene.render.resolution_y = int(SIZE*.36)

def silk(x, y):
    """Height of the draped cloth at a point."""
    w = x*.8 + y*.55 + .5*sin(y*.7 + .4) + .3*sin(x*.9)
    return .2*sin(w*1.5) + .1*sin(w*3.1 + .8*sin(y*.8)) + .05*sin(x*2.3 - y*1.7) + .03*sin(w*7 + x)
def cover():
    """Wide page background: jewellery and coins around the edges of golden silk."""
    mat("silk", (.93, .87, .76), .04, .4); M["silk"].node_tree.nodes["Principled BSDF"].inputs["Sheen Weight"].default_value = .5
    add(*grid(lambda u, v: ((u*2 - 1)*9, (v*2 - 1)*6, silk((u*2 - 1)*9, (v*2 - 1)*6)), 700, 460, False, False), "silk")
    random.seed(11)
    for x, y, s in ((5.2, 2.6, .62), (4.1, 3.1, .5), (6, 1.5, .5), (5.6, -2.7, .66), (4.4, -3.1, .5), (6.2, -1.6, .48), (-5.7, -3, .6), (-4.6, -3.3, .46), (-6, 2.9, .55), (-4.9, 3.35, .42), (.3, -3.4, .46), (1.1, 3.4, .44)):
        n = Vector((silk(x - .4, y) - silk(x + .4, y), silk(x, y - .4) - silk(x, y + .4), .8)).normalized()
        e = empty(loc=(x, y, max(silk(x + a, y + b) for a in (-.4, 0, .4) for b in (-.4, 0, .4)) + .04), rot=n.to_track_quat("Z", "Y").to_euler(), scale=s)
        (rupee if random.random() < .6 else lotus)(empty(parent=e, rot=(0, 0, random.uniform(-.6, .6))))
    for i in range(150):   # a string of gold beads down the right side
        t = i/149; x = 3.5 + 1.1*sin(t*5.2) + .5*t; y = 4.2 - 8.4*t; ball(.062, (x, y, silk(x, y) + .06))
    cam((0, 0, 18), (0, 0, 0), 50, floor=False, key=(-3, 0)); r = bpy.context.scene.render; r.film_transparent = False; r.resolution_y = int(SIZE*.5625)
    light((-9, 3, 5), (0, 0, 0), 3, 700, (1, .93, .8), 8); light((3, 0, 20), (3, 0, 0), 15, 1300, (1, .93, .82), 13)
def spin():
    """Sixteen frames of half a turn; both faces match, so it loops as a full spin."""
    e = empty(); rupee(e); rupee(empty(parent=e, rot=(0, pi, 0)), False); e.rotation_euler = (rad(90), 0, 0)
    turn = empty(rot=(rad(-9), rad(8), 0)); e.parent = turn
    cam((0, -6, .3), (0, 0, 0), 84, floor=False); light((6, -6, 2), (0, 0, 0), 5, 260, (1, .93, .8)); light((-7, -3, 1), (0, 0, 0), 4, 200, (1, .9, .75)); bpy.context.scene.world.node_tree.nodes["Background"].inputs[1].default_value = 2.2
    r = bpy.context.scene.render; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
    for i in range(16):
        e.rotation_euler = (rad(90), 0, i/16*pi); r.filepath = os.path.join(OUT, f"spin{i:02}.png"); bpy.ops.render.render(write_still=True)

# ---------- studio ----------
def light(loc, at, size, power, color=(1, 1, 1), sy=None):
    l = bpy.data.lights.new("l", "AREA"); l.energy = power; l.color = color; l.shape = "RECTANGLE"; l.size = size; l.size_y = sy or size
    o = link(bpy.data.objects.new("l", l)); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
def cam(loc, at, lens, floor=True, wall=5, f=11, key=(-2.2, 420)):
    sc = bpy.context.scene; c = bpy.data.cameras.new("c"); c.lens = lens; o = link(bpy.data.objects.new("c", c)); o.location = loc
    o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); sc.camera = o
    c.dof.use_dof = floor; c.dof.focus_distance = (Vector(at) - Vector(loc)).length - .4; c.dof.aperture_fstop = f/16
    if floor:   # seamless paper sweep
        prof = [(-14, 0), (wall, 0)] + [(wall + 2*sin(t/12*pi/2), 2 - 2*cos(t/12*pi/2)) for t in range(1, 13)] + [(wall + 2, 14)]
        add([(x, y, z) for x in (-16, 16) for y, z in prof], [(i, i + 1, i + 1 + len(prof), i + len(prof)) for i in range(len(prof) - 1)], "floor")["fixed"] = 1
    sc.render.film_transparent = not floor
    light((key[0], -9, 5), at, 6, key[1], (1, .95, .86), 5)
    light((-4, -2.5, 6), at, 3, 420, (1, .95, .87)); light((5, -1, 3.5), at, .9, 170, (1, .98, .95), 5); light((-1, 5, 6), at, 4, 230, (1, .9, .75), 1.2)
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; n = w.node_tree
    hdr = [os.path.join(bpy.utils.resource_path("LOCAL"), "datafiles/studiolights/world/studio.exr")]
    t = n.nodes.new("ShaderNodeTexEnvironment"); t.image = bpy.data.images.load(hdr[0]); n.links.new(t.outputs[0], n.nodes["Background"].inputs[0]); n.nodes["Background"].inputs[1].default_value = .75
def render(name):
    reset(); sc = bpy.context.scene; r = sc.render; r.engine = "CYCLES"; r.resolution_x = r.resolution_y = SIZE; r.resolution_percentage = 100
    c = sc.cycles; c.device = "CPU"; c.samples = SPP; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.max_bounces = 16; c.transmission_bounces = 14; c.glossy_bounces = 8; c.sample_clamp_indirect = 6; c.adaptive_threshold = .015
    sc.view_settings.view_transform = "Khronos PBR Neutral"
    globals()[name](); r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"; r.filepath = os.path.join(OUT, name + ".png")
    if not TURN: bpy.ops.render.render(write_still=True); return
    r.use_persistent_data = True; parts = [o for o in sc.objects if not o.parent and o.type not in ("CAMERA", "LIGHT") and "fixed" not in o]
    pivots = []
    for o in parts:
        p = empty(loc=(o.location.x, o.location.y, 0) if name == "p6" else (0, 0, 0)); o.location -= p.location; o.parent = p; pivots.append(p)
    # The solitaire ring looks the same after half a turn, so half the views are enough.
    for i in range(TURN // 2 if name == "p3" else TURN):
        for p in pivots: p.rotation_euler.z = i/TURN*2*pi
        r.filepath = os.path.join(OUT, f"{name}_{i:02}.png"); bpy.ops.render.render(write_still=True)
for n in WANT or ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "coin", "stacks"]: render(n)

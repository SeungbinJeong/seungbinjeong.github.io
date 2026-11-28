"""Blender 5.3 asset pipeline for SeungbinJeong Jelly & Vessels portfolio:
1. Processes & normalizes photorealistic CC0 Poly Haven vessels into clean, centered,
   y=0-grounded self-contained .glb files in assets/vessels/:
     - brass_goblet.glb    (from Poly Haven brass_goblets, isolated hero chalice)
     - ceramic_pot.glb     (from Poly Haven ceramic_pot)
     - wooden_bucket.glb   (from Poly Haven wooden_bucket_01, handle folded down cleanly so gummies drop in!)
     - wicker_basket.glb   (from Poly Haven wicker_basket_01)
2. Sculpts an ultra-realistic thick-bottomed optical studio drinking glass:
     - glass_cup.glb       (96-segment precision double-walled crystal tumbler with heavy glass base)
3. Builds an authentic voxel-stepped Minecraft Wooden Bowl with crisp 16x16 pixel oak texture:
     - minecraft_bowl.glb
4. Sculpts a chubby, adorable, high-detail Haribo Gummy Bear for real-time 3D soft-body physics:
     - assets/models/gummy_bear.glb

Run with:
  blender --background --python blender-make-jelly-assets.py
"""
import math
import random
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

ROOT = Path(__file__).parent
RAW_DIR = ROOT / "assets" / "raw_polyhaven"
VESSEL_DIR = ROOT / "assets" / "vessels"
MODEL_DIR = ROOT / "assets" / "models"
VESSEL_DIR.mkdir(parents=True, exist_ok=True)
MODEL_DIR.mkdir(parents=True, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def export_selection_glb(filepath, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=str(filepath),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=88,
    )
    print(f"Exported {filepath.name}: {filepath.stat().st_size:,} bytes")


def normalize_and_export_polyhaven(gltf_path, out_name, keep_names=None, target_height=None, target_width=None, fold_handle=False):
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(gltf_path))

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if keep_names is not None:
        selected = [o for o in meshes if o.name in keep_names]
        for o in meshes:
            if o not in selected:
                bpy.data.objects.remove(o, do_unlink=True)
        meshes = selected

    # Apply existing parent transforms so bounding boxes & centering are exact
    for o in meshes:
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Fold bucket handle cleanly down along the side so gummy bears fall freely into the open mouth!
    if fold_handle:
        for o in meshes:
            if "handle" in o.name.lower():
                # Pivot near handle attachment height
                bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
                min_z = min(v.z for v in bb)
                pivot = Vector((0.0, 0.0, min_z + 0.015))
                mat_rot = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(78.0), 4, "X") @ Matrix.Translation(-pivot)
                o.data.transform(o.matrix_world)
                o.matrix_world.identity()
                o.data.transform(mat_rot)
                o.data.update()

    # Compute combined world bbox (using main body for centering if handle exists)
    body_meshes = [o for o in meshes if "handle" not in o.name.lower()] or meshes
    pts = [o.matrix_world @ v.co for o in body_meshes for v in o.data.vertices]
    xs, ys, zs = [p.x for p in pts], [p.y for p in pts], [p.z for p in pts]
    cx, cy, min_z = (max(xs) + min(xs)) * 0.5, (max(ys) + min(ys)) * 0.5, min(zs)
    w_cur = max(max(xs) - min(xs), max(ys) - min(ys))
    h_cur = max(zs) - min_z

    if target_height is not None:
        scale = target_height / max(h_cur, 1e-4)
    else:
        scale = target_width / max(w_cur, 1e-4)

    for o in meshes:
        o.data.transform(o.matrix_world)
        o.matrix_world.identity()
        o.data.transform(Matrix.Translation((-cx, -cy, -min_z)))
        o.data.transform(Matrix.Scale(scale, 4))
        o.data.update()

    # Print exact normalized dimensions (in WebGL Y-up: X, Y=height, Z)
    pts2 = [v.co for o in body_meshes for v in o.data.vertices]
    xs2, ys2, zs2 = [p.x for p in pts2], [p.y for p in pts2], [p.z for p in pts2]
    print(
        f"Normalized {out_name}: radius_x={(max(xs2)-min(xs2))/2:.3f}, "
        f"radius_z={(max(ys2)-min(ys2))/2:.3f}, height={max(zs2)-min(zs2):.3f}"
    )

    export_selection_glb(VESSEL_DIR / out_name, meshes)


def build_optical_glass_cup():
    """Precision 96-segment photorealistic heavy-bottomed optical crystal drinking glass tumbler!
    Height = 2.05, outer bottom radius = 0.72, outer rim radius = 0.88, thick solid glass base = 0.30.
    """
    reset_scene()
    bm = bmesh.new()

    # Precision cross-section profile (r, z) traced counter-clockwise:
    # outer bottom center -> outer base chamfer -> tapered glass wall -> smooth rounded drinking lip ->
    # inner tapered wall -> thick smooth optical bottom concavity -> inner bottom center!
    profile = [
        (0.000, 0.014),  # Subtle real glassware bottom punt/recess
        (0.420, 0.012),
        (0.620, 0.000),  # Contact ring resting cleanly on tabletop y=0
        (0.695, 0.002),
        (0.728, 0.032),
        (0.742, 0.090),
        (0.768, 0.360),
        (0.812, 0.960),
        (0.858, 1.620),
        (0.884, 1.990),
        (0.886, 2.032),  # Outer lip bevel
        (0.874, 2.050),  # Smooth drinking rim top
        (0.852, 2.050),
        (0.838, 2.032),  # Inner lip bevel
        (0.836, 1.985),
        (0.812, 1.620),
        (0.768, 0.960),
        (0.720, 0.420),
        (0.694, 0.320),  # Thick solid glass base transition (optical refraction highlight!)
        (0.630, 0.275),
        (0.460, 0.258),
        (0.000, 0.252),  # Inner bottom center
    ]

    segs = 96
    rings = []
    for r, z in profile:
        if r < 1e-4:
            rings.append([bm.verts.new((0.0, 0.0, z))])
        else:
            ring = []
            for i in range(segs):
                a = 2.0 * math.pi * i / segs
                ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
            rings.append(ring)

    for j in range(1, len(rings)):
        r0, r1 = rings[j - 1], rings[j]
        if len(r0) == 1:
            c = r0[0]
            for i in range(segs):
                k = (i + 1) % segs
                bm.faces.new((c, r1[k], r1[i]))
        elif len(r1) == 1:
            c = r1[0]
            for i in range(segs):
                k = (i + 1) % segs
                bm.faces.new((r0[i], r0[k], c))
        else:
            for i in range(segs):
                k = (i + 1) % segs
                bm.faces.new((r0[i], r0[k], r1[k], r1[i]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new("GlassCupMesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True

    obj = bpy.data.objects.new("GlassCup", mesh)
    bpy.context.collection.objects.link(obj)

    mat = bpy.data.materials.new("OpticalCrystalGlass")
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.97, 0.99, 0.995, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.03
    bsdf.inputs["IOR"].default_value = 1.51
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 1.0
    obj.data.materials.append(mat)

    print("Built optical glass_cup: outer_rim_r=0.886, inner_rim_r=0.838, inner_base_y=0.258, height=2.050")
    export_selection_glb(VESSEL_DIR / "glass_cup.glb", [obj])


def build_minecraft_bowl():
    """Authentic stepped voxel Minecraft Wooden Bowl with crisp 16x16 pixelated oak plank texture!
    Voxel grid: 13x13x6 centered on X/Y, sitting cleanly on Z=0, total width ~2.34, height ~1.08.
    """
    reset_scene()
    rng = random.Random(42)

    # Create a crisp 64x64 (16x16 pixel blocks x 4) Minecraft oak wood plank texture!
    img = bpy.data.images.new("MinecraftOakTex", width=64, height=64)
    oak_palette = [
        (0.68, 0.50, 0.30),
        (0.63, 0.45, 0.26),
        (0.73, 0.55, 0.34),
        (0.56, 0.39, 0.22),
        (0.51, 0.35, 0.19),
        (0.76, 0.59, 0.37),
    ]
    pixels = [0.0] * (64 * 64 * 4)
    # 16x16 logical oak wood pixel grid with horizontal plank grain seams!
    grid_cols = [[None] * 16 for _ in range(16)]
    for py in range(16):
        is_seam = py in (0, 4, 8, 12)
        for px in range(16):
            if is_seam:
                c = oak_palette[4] if (px + py) % 3 != 0 else oak_palette[3]
            elif (py == 1 and px == 7) or (py == 9 and px == 13) or (py == 5 and px == 3):
                c = oak_palette[4]
            else:
                c = rng.choice(oak_palette[:4] + [oak_palette[5]])
            grid_cols[py][px] = c

    for y in range(64):
        for x in range(64):
            c = grid_cols[y // 4][x // 4]
            idx = (y * 64 + x) * 4
            pixels[idx] = c[0]
            pixels[idx + 1] = c[1]
            pixels[idx + 2] = c[2]
            pixels[idx + 3] = 1.0
    img.pixels = pixels
    img.pack()

    # Build classic hollow stepped Minecraft bowl voxels!
    # Coordinate grid: ix, iy in [-6..6], iz in [0..5]
    voxels = set()
    for iz in range(6):
        for ix in range(-6, 7):
            for iy in range(-6, 7):
                ax, ay = abs(ix), abs(iy)
                cheb = max(ax, ay)
                manh = ax + ay
                if iz == 0:
                    # Solid base pedestal
                    if cheb <= 3 and manh <= 5:
                        voxels.add((ix, iy, iz))
                elif iz == 1:
                    # Widening lower floor + stepped wall
                    if cheb <= 4 and manh <= 7:
                        voxels.add((ix, iy, iz))
                elif iz == 2:
                    # Hollow interior begins: ring wall thickness 1-2
                    in_outer = cheb <= 5 and manh <= 8
                    in_inner = cheb <= 3 and manh <= 5
                    if in_outer and not in_inner:
                        voxels.add((ix, iy, iz))
                elif iz == 3:
                    in_outer = cheb <= 6 and manh <= 9
                    in_inner = cheb <= 4 and manh <= 7
                    if in_outer and not in_inner:
                        voxels.add((ix, iy, iz))
                elif iz in (4, 5):
                    # Crisp square-octagonal upper Minecraft rim wall!
                    in_outer = cheb <= 6 and manh <= 10
                    in_inner = cheb <= 5 and manh <= 8
                    if in_outer and not in_inner:
                        voxels.add((ix, iy, iz))

    voxel_size = 0.195
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Emit ONLY exposed voxel faces (zero internal hidden faces!) with per-voxel crisp pixel UV!
    face_defs = [
        ((1, 0, 0), ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1))),
        ((-1, 0, 0), ((0, 1, 0), (0, 0, 0), (0, 0, 1), (0, 1, 1))),
        ((0, 1, 0), ((1, 1, 0), (0, 1, 0), (0, 1, 1), (1, 1, 1))),
        ((0, -1, 0), ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1))),
        ((0, 0, 1), ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1))),
        ((0, 0, -1), ((0, 1, 0), (1, 1, 0), (1, 0, 0), (0, 0, 0))),
    ]

    for (ix, iy, iz) in sorted(voxels):
        ox = (ix - 0.5) * voxel_size
        oy = (iy - 0.5) * voxel_size
        oz = iz * voxel_size
        for (dx, dy, dz), corners in face_defs:
            if (ix + dx, iy + dy, iz + dz) in voxels:
                continue
            verts = [bm.verts.new((ox + cx * voxel_size, oy + cy * voxel_size, oz + cz * voxel_size)) for cx, cy, cz in corners]
            f = bm.faces.new(verts)
            f.smooth = False
            # Crisp 4x4 pixel tile per voxel face
            u0 = ((ix * 3 + iz * 5) % 12) / 16.0
            v0 = ((iy * 3 + iz * 7) % 12) / 16.0
            du = 4.0 / 16.0
            uvs = ((u0, v0), (u0 + du, v0), (u0 + du, v0 + du), (u0, v0 + du))
            for lp, uv in zip(f.loops, uvs):
                lp[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new("MinecraftBowlMesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("MinecraftBowl", mesh)
    bpy.context.collection.objects.link(obj)

    mat = bpy.data.materials.new("MinecraftOakWood")
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Closest"  # Crisp Minecraft nearest-neighbor pixels!
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.78
    bsdf.inputs["Metallic"].default_value = 0.0
    obj.data.materials.append(mat)

    print(f"Built MinecraftBowl: {len(voxels)} voxels, width={13*voxel_size:.3f}, height={6*voxel_size:.3f}")
    export_selection_glb(VESSEL_DIR / "minecraft_bowl.glb", [obj])


def build_haribo_gummy_bear():
    """Sculpt an adorable, plump, iconic Haribo Gummy Bear via smooth anatomical metaballs!
    Centered at (0, 0, 0), height = 1.00 (scaled in Three.js so ~2 giant bears barely fit in the glass!).
    Smooth ~2,200 verts ideal for real-time 60fps 3D soft-body deformation!
    """
    reset_scene()
    mb = bpy.data.metaballs.new("GummyBearMB")
    mb.resolution = 0.022
    mb.render_resolution = 0.022
    mb.threshold = 0.50
    mb_obj = bpy.data.objects.new("GummyBear", mb)
    bpy.context.collection.objects.link(mb_obj)

    def ell(pos, rx, ry, rz, rot=(0.0, 0.0, 0.0), stiff=2.1):
        el = mb.elements.new(type="ELLIPSOID")
        el.co = Vector(pos)
        base_r = max(rx, ry, rz, 0.01)
        el.radius = base_r * 1.18
        el.size_x = rx / base_r
        el.size_y = ry / base_r
        el.size_z = rz / base_r
        el.stiffness = stiff
        el.rotation = Euler(rot, "XYZ").to_quaternion()
        return el

    # Iconic plump Haribo Gummy Bear proportions (total Z height ~1.0, facing +Y):
    # Chubby oval belly & chest
    ell((0.0, 0.00, 0.00), 0.255, 0.195, 0.270, stiff=2.0)  # Belly core
    ell((0.0, 0.04, -0.05), 0.235, 0.195, 0.220, stiff=2.0)  # Plump lower tummy
    ell((0.0, -0.02, 0.14), 0.215, 0.168, 0.160, stiff=2.1)  # Upper chest/shoulders

    # Cute round bear head + chubby cheeks + snout + button nose!
    ell((0.0, 0.01, 0.38), 0.225, 0.205, 0.205, stiff=2.2)  # Head cranium
    ell((0.0, 0.17, 0.34), 0.105, 0.105, 0.088, stiff=2.5)  # Cute bear muzzle/snout!
    ell((0.0, 0.255, 0.365), 0.036, 0.032, 0.028, stiff=2.8)  # Tiny button nose

    for s in (-1.0, 1.0):
        # Iconic round gummy bear ears!
        ell((s * 0.175, -0.01, 0.545), 0.095, 0.068, 0.095, (0.0, s * 0.22, 0.0), stiff=2.5)
        # Chubby smiling cheeks
        ell((s * 0.115, 0.12, 0.335), 0.085, 0.082, 0.075, stiff=2.3)
        # Cute stubby hugging arms reaching slightly forward!
        ell((s * 0.245, 0.085, 0.135), 0.105, 0.125, 0.095, (0.25, 0.0, -s * 0.35), stiff=2.3)
        ell((s * 0.225, 0.175, 0.115), 0.082, 0.085, 0.082, stiff=2.4)  # Rounded front paws
        # Cute chubby seated legs & round bear feet!
        ell((s * 0.155, 0.065, -0.255), 0.122, 0.135, 0.145, (0.18, 0.0, 0.0), stiff=2.2)
        ell((s * 0.160, 0.185, -0.345), 0.105, 0.135, 0.095, (0.0, 0.0, -s * 0.15), stiff=2.4)  # Plump bear feet!

    # Cute snug bear tail seamlessly fused into the lower back (zero detachment!)
    ell((0.0, -0.145, -0.21), 0.078, 0.078, 0.078, stiff=2.2)

    bpy.context.view_layer.objects.active = mb_obj
    mb_obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    bear = bpy.context.active_object
    bear.name = "GummyBear"

    rem = bear.modifiers.new("Remesh", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = 0.016
    rem.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier=rem.name)

    sm = bear.modifiers.new("Smooth", "SMOOTH")
    sm.factor = 0.55
    sm.iterations = 10
    bpy.ops.object.modifier_apply(modifier=sm.name)

    dec = bear.modifiers.new("Decimate", "DECIMATE")
    dec.ratio = 0.32
    bpy.ops.object.modifier_apply(modifier=dec.name)

    # Center at (0,0,0) and normalize exact height = 1.00!
    xs = [v.co.x for v in bear.data.vertices]
    ys = [v.co.y for v in bear.data.vertices]
    zs = [v.co.z for v in bear.data.vertices]
    cx, cy, cz = (max(xs) + min(xs)) * 0.5, (max(ys) + min(ys)) * 0.5, (max(zs) + min(zs)) * 0.5
    h = max(zs) - min(zs)
    sc = 1.0 / max(h, 1e-4)
    bear.data.transform(Matrix.Translation((-cx, -cy, -cz)))
    bear.data.transform(Matrix.Scale(sc, 4))
    bear.data.update()

    for p in bear.data.polygons:
        p.use_smooth = True

    xs2 = [v.co.x for v in bear.data.vertices]
    ys2 = [v.co.y for v in bear.data.vertices]
    zs2 = [v.co.z for v in bear.data.vertices]
    print(
        f"Sculpted GummyBear: {len(bear.data.vertices)} verts, {len(bear.data.polygons)} polys, "
        f"size=({max(xs2)-min(xs2):.3f}, {max(ys2)-min(ys2):.3f}, {max(zs2)-min(zs2):.3f})"
    )
    export_selection_glb(MODEL_DIR / "gummy_bear.glb", [bear])


def build_klein_bottle():
    """Museum-grade hand-blown borosilicate glass Klein Bottle (Acme-style topological immersion):
    - Built as one continuous C1-smooth closed loop of 48-segment circular rings with ZERO pinching
      and ZERO overlapping bottom faces:
        Part A (Revolved Lower Flask + Smooth Toroidal Bottom Mouth):
          Inner vertical stem (z=0.68, r=0.165) -> smooth trumpet flare -> flat resting base ring (z=0.0, r=0.46)
          -> outer flask heel -> wide chemistry-flask belly (z=0.58, r=0.70) -> tapering shoulder (z=1.18, r=0.42)
        Part B (Swept Swan-Neck Handle Loop + Plunging Inner Tube):
          Continues seamlessly from (0, 0, 1.18, r=0.42) with vertical +Z tangent ->
          slender neck -> generous smooth top arch (never pinches!) -> outer handle sweep (+X) ->
          pierces cleanly through flask side wall -> curves smoothly back to central axis
          at (0, 0, 0.68, r=0.165) with vertical -Z tangent, joining Part A seamlessly!
    """
    reset_scene()

    v_segs = 48

    def eval_catmull_open(pts, t_global):
        """Open Catmull-Rom spline with phantom end tangents for exact endpoint continuity."""
        n = len(pts) - 1
        f = max(0.0, min(1.0, t_global)) * n
        i1 = min(n - 1, int(math.floor(f)))
        t = f - i1
        p1 = pts[i1]
        p2 = pts[i1 + 1]
        p0 = pts[i1 - 1] if i1 > 0 else tuple(2.0 * p1[k] - p2[k] for k in range(len(p1)))
        p3 = pts[i1 + 2] if i1 + 2 <= n else tuple(2.0 * p2[k] - p1[k] for k in range(len(p1)))
        t2 = t * t
        t3 = t2 * t
        return tuple(
            0.5 * (
                (2.0 * p1[k])
                + (-p0[k] + p2[k]) * t
                + (2.0 * p0[k] - 5.0 * p1[k] + 4.0 * p2[k] - p3[k]) * t2
                + (-p0[k] + 3.0 * p1[k] - 3.0 * p2[k] + p3[k]) * t3
            )
            for k in range(len(p1))
        )

    # Part A: Pure circular rings centered at (0, 0, z) — smooth toroidal trumpet mouth + flask body!
    # Profile points: (r, z) from inner vertical stem -> trumpet lip -> z=0 resting base -> outer belly -> upper shoulder
    rev_ctrl = [
        (0.165, 0.72),  # 0: Inner stem join (vertical tangent down)
        (0.168, 0.50),  # 1: Straight descending inner tube
        (0.185, 0.28),  # 2: Beginning trumpet flare
        (0.245, 0.12),  # 3: Curved inner trumpet bell
        (0.340, 0.025), # 4: Inner lip curve
        (0.435, 0.000), # 5: Flat circular resting ring flush on tabletop z=0!
        (0.530, 0.018), # 6: Outer base heel
        (0.625, 0.130), # 7: Lower flask curve
        (0.695, 0.360), # 8: Lower belly
        (0.705, 0.620), # 9: Widest flask belly
        (0.625, 0.900), # 10: Upper flask shoulder
        (0.455, 1.180), # 11: Neck transition join (vertical-ish upward)
    ]

    # Part B: Swept circular tube centerline (x, z, r) in XZ plane from upper shoulder -> arch -> handle -> inner stem!
    # Generous arch curvature (R_curve >> tube_r) guarantees ZERO pinching anywhere along the loop!
    sweep_ctrl = [
        (0.00, 1.180, 0.455), # 0: Exact join with rev_ctrl[-1]
        (0.00, 1.440, 0.295), # 1: Slender rising neck
        (0.06, 1.720, 0.205), # 2: Neck beginning graceful right arch
        (0.24, 2.020, 0.170), # 3: Upper left arch shoulder
        (0.52, 2.180, 0.160), # 4: Generous smooth top arch apex
        (0.84, 2.080, 0.158), # 5: Upper outer handle curve
        (1.04, 1.800, 0.156), # 6: Outer handle extreme (+X)
        (0.98, 1.460, 0.155), # 7: Handle sweeping smoothly back inward
        (0.72, 1.210, 0.155), # 8: Approaching flask side wall
        (0.36, 1.060, 0.156), # 9: Piercing cleanly through the flask side wall!
        (0.10, 0.940, 0.160), # 10: Curving cleanly downward onto central axis
        (0.00, 0.820, 0.165), # 11: Vertical entry onto central axis (C1 vertical tangent!)
        (0.00, 0.720, 0.165), # 12: Exact join with rev_ctrl[0]!
    ]

    # Sample all ring center/basis/radius frames continuously around the closed Klein loop!
    # Convention for every ring:
    #   ring_verts[iv] = center + (n_x * cos(a) + (0,1,0) * sin(a)) * rad
    # Notice: for Part A (horizontal rings centered at (0, 0, z)), n_x = (+1, 0, 0) everywhere!
    # For Part B:
    #   - At start (s=0, going UP +Z): tan = (0, 0, +1) -> n_xz = (tan.z, 0, -tan.x) = (+1, 0, 0) -> MATCHES Part A!
    #   - At end (s=1, going DOWN -Z): tan = (0, 0, -1) -> n_xz = (tan.z, 0, -tan.x) = (-1, 0, 0) -> exact 180° Klein flip!
    #   (Matching the closing seam handles this reflection automatically with zero twist!)
    ring_specs = []  # list of (center_vec, n_xz_vec, rad)

    rev_steps = 64
    for i in range(rev_steps):
        t = i / rev_steps
        rad, z = eval_catmull_open(rev_ctrl, t)
        ring_specs.append((Vector((0.0, 0.0, z)), Vector((1.0, 0.0, 0.0)), max(0.05, rad)))

    sweep_steps = 88
    sweep_pts = [eval_catmull_open(sweep_ctrl, i / sweep_steps) for i in range(sweep_steps + 1)]
    # Include the final endpoint ring (i == sweep_steps) as its OWN un-welded vertex ring!
    # Because a Klein bottle is non-orientable, welding the closing seam averages opposite normals
    # (+N + -N = 0) and creates a visible dark ring crack. Keeping two coincident un-welded end rings
    # preserves exact full-length radial normals (+N on Part A, -N on Part B), which are 100% identical
    # under |dot(N, V)| double-sided optical glass shading -> ZERO visible seam!
    for i in range(sweep_steps + 1):
        cx, cz, rad = sweep_pts[i]
        if i == 0:
            tan = Vector((0.0, 0.0, 1.0))
        elif i == sweep_steps:
            tan = Vector((0.0, 0.0, -1.0))
        else:
            px, pz, _ = sweep_pts[i - 1]
            nx, nz, _ = sweep_pts[i + 1]
            tan = Vector((nx - px, 0.0, nz - pz))
            tan = tan.normalized() if tan.length > 1e-6 else Vector((0.0, 0.0, 1.0))
        n_xz = Vector((tan.z, 0.0, -tan.x)).normalized()
        ring_specs.append((Vector((cx, 0.0, cz)), n_xz, max(0.05, rad)))

    bm = bmesh.new()
    rings = []
    b_y = Vector((0.0, 1.0, 0.0))
    for center, n_xz, rad in ring_specs:
        ring = []
        for iv in range(v_segs):
            ang = 2.0 * math.pi * iv / v_segs
            pt = center + (n_xz * math.cos(ang) + b_y * math.sin(ang)) * rad
            ring.append(bm.verts.new(pt))
        rings.append(ring)

    # Connect consecutive rings continuously from start of Part A through end of Part B
    # (no welded closing face across the normal-inversion seam -> zero normal cancellation!).
    n_rings = len(rings)
    for iu in range(n_rings - 1):
        r0 = rings[iu]
        r1 = rings[iu + 1]
        for iv in range(v_segs):
            iv2 = (iv + 1) % v_segs
            bm.faces.new((r0[iv], r0[iv2], r1[iv2], r1[iv]))

    verts_all = bm.verts[:]
    min_z = min(v.co.z for v in verts_all)
    cx_shift = 0.17
    for v in verts_all:
        v.co.x -= cx_shift
        v.co.z -= min_z

    mesh = bpy.data.meshes.new("KleinBottleMesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True

    obj = bpy.data.objects.new("KleinBottle", mesh)
    bpy.context.collection.objects.link(obj)

    mat = bpy.data.materials.new("BorosilicateKleinGlass")
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.95, 0.99, 1.0, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.02
    bsdf.inputs["IOR"].default_value = 1.47
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 1.0
    obj.data.materials.append(mat)

    xs = [v.co.x for v in mesh.vertices]
    ys = [v.co.y for v in mesh.vertices]
    zs = [v.co.z for v in mesh.vertices]
    print(
        f"Built KleinBottle: {len(mesh.vertices)} verts, {len(mesh.polygons)} polys, "
        f"x=[{min(xs):.3f},{max(xs):.3f}], y=[{min(ys):.3f},{max(ys):.3f}], z=[{min(zs):.3f},{max(zs):.3f}]"
    )
    export_selection_glb(VESSEL_DIR / "klein_bottle.glb", [obj])


def main():
    # 1. Optical crystal drinking glass
    build_optical_glass_cup()
    # 2. Borosilicate glass Klein Bottle (pro vessel!)
    build_klein_bottle()
    # 2. Classic Minecraft oak wooden bowl
    build_minecraft_bowl()
    # 3. Photorealistic Poly Haven CC0 unusual vessels for the user to inspect & choose!
    normalize_and_export_polyhaven(
        RAW_DIR / "brass_goblets" / "brass_goblets_1k.gltf",
        "brass_goblet.glb",
        keep_names={"brass_goblet_01"},
        target_height=2.35,
    )
    normalize_and_export_polyhaven(
        RAW_DIR / "ceramic_pot" / "ceramic_pot_1k.gltf",
        "ceramic_pot.glb",
        target_height=1.65,
    )
    normalize_and_export_polyhaven(
        RAW_DIR / "wooden_bucket_01" / "wooden_bucket_01_1k.gltf",
        "wooden_bucket.glb",
        target_height=2.05,
        fold_handle=True,
    )
    normalize_and_export_polyhaven(
        RAW_DIR / "wicker_basket_01" / "wicker_basket_01_1k.gltf",
        "wicker_basket.glb",
        target_width=2.70,
    )
    # 4. Iconic chubby Haribo Gummy Bear
    build_haribo_gummy_bear()


if __name__ == "__main__":
    main()

"""Blender 5.3 headless script: sculpt & texture 4 photorealistic 3D Suika Game fruits
centered at (0, 0, 0) with exact unit radius (R = 1.0) so rigid-body sphere/ellipsoid
physics matches the rendered silhouette to the millimeter:
  - assets/fruits/apple.glb       (Glossy crimson-blush apple with stem + leaf)
  - assets/fruits/pear.glb        (Golden-green pear with subtle russet freckles + stem)
  - assets/fruits/melon.glb       (Japanese netted musk melon with raised-look netting + T-stem)
  - assets/fruits/watermelon.glb  (Classic dark-emerald wavy-striped watermelon + vine stem)

Run with:
  blender --background --python blender-make-fruits.py
"""
import math
import random
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector, Euler, Matrix, noise

ROOT = Path(__file__).parent
OUT_DIR = ROOT / "assets" / "fruits"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def clamp(x, a, b):
    return max(a, min(b, x))


def mix3(a, b, t):
    t = clamp(t, 0.0, 1.0)
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def make_uv_sphere(name, u_segs, v_segs, deform_fn):
    """Build a clean UV-mapped smooth sphere deformed by deform_fn(theta, phi) -> (x, y, z)
    where theta in [0, 2pi], phi in [0, pi] (0 = top pole +Z, pi = bottom pole -Z).
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    grid = []
    for j in range(v_segs + 1):
        v = j / v_segs
        phi = v * math.pi
        row = []
        for i in range(u_segs + 1):
            u = i / u_segs
            theta = u * 2.0 * math.pi
            co = deform_fn(theta, phi)
            row.append((bm.verts.new(co), u, 1.0 - v))
        grid.append(row)

    for j in range(v_segs):
        for i in range(u_segs):
            v00, u00, w00 = grid[j][i]
            v10, u10, w10 = grid[j][i + 1]
            v11, u11, w11 = grid[j + 1][i + 1]
            v01, u01, w01 = grid[j + 1][i]
            try:
                f = bm.faces.new((v00, v01, v11, v10))
                f.smooth = True
                for lp, uv in zip(f.loops, ((u00, w00), (u01, w01), (u11, w11), (u10, w10))):
                    lp[uv_layer].uv = uv
            except ValueError:
                pass

    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name + "Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def make_stem(name, points, radii, col_rgb, roughness=0.78):
    bm = bmesh.new()
    sides = 8
    rings = []
    for j, (pt, rad) in enumerate(zip(points, radii)):
        p = Vector(pt)
        p0 = Vector(points[max(0, j - 1)])
        p1 = Vector(points[min(len(points) - 1, j + 1)])
        tan = (p1 - p0).normalized()
        up = Vector((0, 0, 1)) if abs(tan.z) < 0.9 else Vector((1, 0, 0))
        sx = tan.cross(up).normalized()
        sy = tan.cross(sx).normalized()
        ring = []
        for i in range(sides):
            a = 2.0 * math.pi * i / sides
            ring.append(bm.verts.new(p + (sx * math.cos(a) + sy * math.sin(a)) * rad))
        rings.append(ring)
    for j in range(1, len(rings)):
        r0, r1 = rings[j - 1], rings[j]
        for i in range(sides):
            k = (i + 1) % sides
            f = bm.faces.new((r0[i], r0[k], r1[k], r1[i]))
            f.smooth = True
    # Cap top
    top_c = bm.verts.new(Vector(points[-1]))
    for i in range(sides):
        k = (i + 1) % sides
        bm.faces.new((rings[-1][i], rings[-1][k], top_c))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name + "Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    mat = bpy.data.materials.new(name + "Mat")
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*col_rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    obj.data.materials.append(mat)
    return obj


def make_leaf(name, origin, dir_vec, length, width):
    bm = bmesh.new()
    o = Vector(origin)
    d = Vector(dir_vec).normalized()
    side = d.cross(Vector((0, 0, 1))).normalized()
    up = side.cross(d).normalized()
    pts = [
        o,
        o + d * (length * 0.35) + side * (width * 0.48) + up * (width * 0.14),
        o + d * (length * 0.35) - side * (width * 0.48) + up * (width * 0.14),
        o + d * (length * 0.72) + side * (width * 0.36) + up * (width * 0.04),
        o + d * (length * 0.72) - side * (width * 0.36) + up * (width * 0.04),
        o + d * length - up * (width * 0.10),
    ]
    vs = [bm.verts.new(p) for p in pts]
    for tri in ((0, 1, 2), (1, 3, 2), (2, 3, 4), (3, 5, 4)):
        f = bm.faces.new([vs[i] for i in tri])
        f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name + "Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mat = bpy.data.materials.new(name + "Mat")
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.20, 0.48, 0.17, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.42
    obj.data.materials.append(mat)
    return obj


def build_pbr_texture_material(mat_name, w, h, pixel_fn, roughness=0.35, clearcoat=0.0):
    img = bpy.data.images.new(mat_name + "Tex", width=w, height=h)
    pixels = [0.0] * (w * h * 4)
    for y in range(h):
        v = y / max(1, h - 1)
        for x in range(w):
            u = x / max(1, w - 1)
            r, g, b = pixel_fn(u, v)
            idx = (y * w + x) * 4
            pixels[idx] = clamp(r, 0.0, 1.0)
            pixels[idx + 1] = clamp(g, 0.0, 1.0)
            pixels[idx + 2] = clamp(b, 0.0, 1.0)
            pixels[idx + 3] = 1.0
    img.pixels = pixels
    img.pack()

    mat = bpy.data.materials.new(mat_name)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if clearcoat > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
        bsdf.inputs["Coat Roughness"].default_value = 0.14
    return mat


def export_fruit(filepath, objs):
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
        export_jpeg_quality=90,
    )
    print(f"Exported {filepath.name}: {filepath.stat().st_size:,} bytes")


# ==============================================================================
# 1. APPLE (Stage 0): Crisp realistic Fuji/Red apple with dimpled poles, blush & leaf
# ==============================================================================
def build_apple():
    reset_scene()

    def deform(theta, phi):
        sp, cp = math.sin(phi), math.cos(phi)
        # Classic subtle 5-lobe apple profile + top/bottom calyx dimple!
        lobe = 1.0 + 0.022 * math.cos(5.0 * theta + 0.4)
        top_dimple = 0.24 * math.exp(-((phi / 0.42) ** 2))
        bot_dimple = 0.16 * math.exp(-(((math.pi - phi) / 0.46) ** 2))
        # Slightly broader upper shoulder tapering gently to base
        shoulder = 1.02 + 0.07 * math.sin(phi * 1.15) - 0.06 * (phi / math.pi)
        r = sp * shoulder * lobe
        z = cp * 0.93 - top_dimple + bot_dimple
        return (r * math.cos(theta), r * math.sin(theta), z)

    body = make_uv_sphere("AppleBody", 48, 32, deform)

    def apple_px(u, v):
        # Spherical coords for seamless noise (no seam at u=0/1!)
        a = u * 2.0 * math.pi
        p = Vector((math.cos(a) * 1.6, math.sin(a) * 1.6, v * 2.6))
        n1 = noise.noise(p * 1.2)
        n2 = noise.noise(p * 4.5 + Vector((3.1, 1.7, 0.8)))
        stripe = 0.5 + 0.5 * math.sin(a * 14.0 + n1 * 4.5)
        # Rich realistic Fuji crimson + warm golden-yellow crown blush + fine pale lenticels!
        deep_red = (0.58, 0.055, 0.055)
        bright_red = (0.82, 0.11, 0.09)
        gold_blush = (0.86, 0.66, 0.24)
        col = mix3(deep_red, bright_red, 0.45 + 0.35 * stripe + 0.20 * n1)
        # Subtle warm golden blush near stem cavity & sunlit patches
        crown = clamp((v - 0.72) * 3.2 + n1 * 0.35, 0.0, 1.0)
        col = mix3(col, gold_blush, crown * 0.52)
        # Tiny pale natural apple speckles
        speck = 1.0 if noise.noise(p * 18.0) > 0.56 else 0.0
        col = mix3(col, (0.94, 0.84, 0.56), speck * 0.38)
        return col

    body.data.materials.append(build_pbr_texture_material("AppleMat", 256, 256, apple_px, roughness=0.22, clearcoat=0.65))
    stem = make_stem("AppleStem", [(0, 0, 0.68), (0.03, 0.01, 0.90), (0.10, 0.04, 1.08)], [0.052, 0.040, 0.034], (0.28, 0.17, 0.09))
    leaf = make_leaf("AppleLeaf", (0.04, 0.01, 0.94), (0.85, 0.35, 0.32), 0.42, 0.24)
    export_fruit(OUT_DIR / "apple.glb", [body, stem, leaf])


# ==============================================================================
# 2. ASIAN PEAR (Stage 1 — 동양 배 / 신고배): Plump round golden-russet Korean pear!
# ==============================================================================
def build_pear():
    reset_scene()

    def deform(theta, phi):
        sp, cp = math.sin(phi), math.cos(phi)
        # Classic round, slightly oblate Korean Nashi pear (신고배) with soft pole dimples!
        lobe = 1.0 + 0.015 * math.cos(4.0 * theta + 0.6)
        top_dimple = 0.16 * math.exp(-((phi / 0.36) ** 2))
        bot_dimple = 0.12 * math.exp(-(((math.pi - phi) / 0.40) ** 2))
        r = sp * 1.03 * lobe
        z = cp * 0.94 - top_dimple + bot_dimple
        return (r * math.cos(theta), r * math.sin(theta), z)

    body = make_uv_sphere("PearBody", 48, 32, deform)

    def pear_px(u, v):
        a = u * 2.0 * math.pi
        sp = math.sin(v * math.pi)
        p = Vector((math.cos(a) * sp * 2.2, math.sin(a) * sp * 2.2, math.cos(v * math.pi) * 2.2))
        n1 = noise.noise(p * 1.4 + Vector((2.0, -1.0, 0.5)))
        n2 = noise.noise(p * 5.0)
        # Authentic Korean Shingo pear: warm golden-ochre / honey-russet skin with pale cream lenticels!
        honey_gold = (0.76, 0.58, 0.28)
        warm_tan = (0.64, 0.46, 0.21)
        sun_gold = (0.85, 0.69, 0.35)
        col = mix3(warm_tan, honey_gold, clamp(0.50 + 0.42 * n1 + 0.14 * n2, 0.0, 1.0))
        col = mix3(col, sun_gold, clamp(0.28 + 0.30 * math.sin(a + 0.7) + 0.18 * n1, 0.0, 1.0) * 0.45)
        # Signature dense pale-tan/ivory Asian pear speckles (lenticels!)
        dot_val = noise.noise(p * 17.5 + Vector((4.2, 1.9, -2.3)))
        speck = clamp((dot_val - 0.34) * 5.5, 0.0, 1.0)
        col = mix3(col, (0.94, 0.86, 0.64), speck * 0.55)
        # Slight darker woody russet inside stem/bottom dimple
        pole = clamp(max(v - 0.86, 0.10 - v) * 7.0, 0.0, 1.0)
        col = mix3(col, (0.42, 0.29, 0.14), pole * 0.55)
        return col

    body.data.materials.append(build_pbr_texture_material("PearMat", 320, 320, pear_px, roughness=0.46, clearcoat=0.14))
    stem = make_stem("PearStem", [(0, 0, 0.74), (0.03, -0.01, 0.94), (0.09, -0.03, 1.08)], [0.052, 0.042, 0.036], (0.31, 0.19, 0.10))
    export_fruit(OUT_DIR / "pear.glb", [body, stem])


# ==============================================================================
# 3. MELON (Stage 2): Photorealistic Japanese Netted Musk Melon + iconic T-stem!
# ==============================================================================
def build_melon():
    reset_scene()

    def deform(theta, phi):
        sp, cp = math.sin(phi), math.cos(phi)
        # Subtle cantaloupe/musk-melon gentle vertical ribs
        rib = 1.0 + 0.012 * math.cos(10.0 * theta) * (sp ** 1.4)
        return (sp * rib * math.cos(theta), sp * rib * math.sin(theta), cp * 0.98)

    body = make_uv_sphere("MelonBody", 48, 34, deform)

    def melon_px(u, v):
        a = u * 2.0 * math.pi
        sp = math.sin(v * math.pi)
        p = Vector((math.cos(a) * sp * 2.4, math.sin(a) * sp * 2.4, math.cos(v * math.pi) * 2.4))
        # Realistic raised corky cream netting lattice over sage-green melon rind!
        sage_dark = (0.44, 0.56, 0.36)
        sage_mid = (0.56, 0.67, 0.46)
        net_cream = (0.86, 0.83, 0.71)
        base = mix3(sage_dark, sage_mid, 0.5 + 0.45 * noise.noise(p * 1.4))
        # Ridged cellular netting via abs(noise) zero-crossings!
        n_a = abs(noise.noise(p * 4.8 + Vector((1.2, 3.4, 2.1))))
        n_b = abs(noise.noise(p * 5.6 + Vector((-2.7, 0.9, -1.8))))
        net1 = clamp(1.0 - n_a * 7.2, 0.0, 1.0)
        net2 = clamp(1.0 - n_b * 7.8, 0.0, 1.0)
        net = max(net1, net2) * (0.25 + 0.75 * sp)
        col = mix3(base, net_cream, net * 0.88)
        return col

    body.data.materials.append(build_pbr_texture_material("MelonMat", 320, 320, melon_px, roughness=0.68, clearcoat=0.0))
    # Iconic Japanese luxury musk-melon T-shaped green stem!
    stem_v = make_stem("MelonStemV", [(0, 0, 0.92), (0, 0, 1.08), (0, 0, 1.16)], [0.075, 0.056, 0.048], (0.36, 0.48, 0.22), 0.72)
    stem_h = make_stem("MelonStemH", [(-0.24, 0, 1.15), (0, 0, 1.16), (0.24, 0, 1.15)], [0.044, 0.050, 0.044], (0.36, 0.48, 0.22), 0.72)
    export_fruit(OUT_DIR / "melon.glb", [body, stem_v, stem_h])


# ==============================================================================
# 4. WATERMELON (Stage 3): Iconic glossy dark-emerald wavy-striped watermelon!
# ==============================================================================
def build_watermelon():
    reset_scene()

    def deform(theta, phi):
        sp, cp = math.sin(phi), math.cos(phi)
        rib = 1.0 + 0.010 * math.cos(12.0 * theta) * (sp ** 1.6)
        return (sp * rib * math.cos(theta), sp * rib * math.sin(theta), cp * 0.97)

    body = make_uv_sphere("WatermelonBody", 56, 36, deform)

    def wm_px(u, v):
        a = u * 2.0 * math.pi
        sp = math.sin(v * math.pi)
        p = Vector((math.cos(a) * sp * 2.0, math.sin(a) * sp * 2.0, math.cos(v * math.pi) * 2.0))
        n1 = noise.noise(p * 2.4)
        n2 = noise.noise(p * 6.5 + Vector((2.2, -1.4, 3.1)))
        # Classic 12 wavy jagged dark-emerald watermelon stripes over bright jade rind!
        wave = math.sin(a * 12.0 + n1 * 2.2 + n2 * 0.85)
        stripe = clamp((wave + 0.12) * 3.6, 0.0, 1.0)
        jade_light = (0.38, 0.64, 0.25)
        emerald_dark = (0.055, 0.22, 0.085)
        col = mix3(emerald_dark, jade_light, stripe)
        # Subtle mottled rind variation
        col = mix3(col, (0.24, 0.46, 0.16), 0.18 * (0.5 + 0.5 * n2))
        # Pale warm field-spot subtly near bottom
        spot = clamp((0.16 - v) * 5.0 + n1 * 0.2, 0.0, 1.0)
        col = mix3(col, (0.76, 0.74, 0.42), spot * 0.35)
        return col

    body.data.materials.append(build_pbr_texture_material("WatermelonMat", 320, 320, wm_px, roughness=0.20, clearcoat=0.55))
    stem = make_stem("WatermelonStem", [(0, 0, 0.93), (0.04, 0.02, 1.04), (0.14, 0.07, 1.09)], [0.055, 0.036, 0.024], (0.22, 0.32, 0.13), 0.70)
    export_fruit(OUT_DIR / "watermelon.glb", [body, stem])


def build_green_apple():
    """Rare 5% Easter Egg (청사과 / Granny Smith): Crisp glossy emerald-lime apple!"""
    reset_scene()

    def deform(theta, phi):
        sp, cp = math.sin(phi), math.cos(phi)
        lobe = 1.0 + 0.022 * math.cos(5.0 * theta + 0.4)
        top_dimple = 0.24 * math.exp(-((phi / 0.42) ** 2))
        bot_dimple = 0.16 * math.exp(-(((math.pi - phi) / 0.46) ** 2))
        shoulder = 1.02 + 0.07 * math.sin(phi * 1.15) - 0.06 * (phi / math.pi)
        r = sp * shoulder * lobe
        z = cp * 0.93 - top_dimple + bot_dimple
        return (r * math.cos(theta), r * math.sin(theta), z)

    body = make_uv_sphere("GreenAppleBody", 48, 32, deform)

    def green_px(u, v):
        a = u * 2.0 * math.pi
        p = Vector((math.cos(a) * 1.6, math.sin(a) * 1.6, v * 2.6))
        n1 = noise.noise(p * 1.3 + Vector((1.7, 2.3, -0.9)))
        n2 = noise.noise(p * 5.0)
        deep_lime = (0.24, 0.56, 0.11)
        bright_granny = (0.48, 0.78, 0.16)
        sun_chartreuse = (0.70, 0.86, 0.26)
        col = mix3(deep_lime, bright_granny, clamp(0.48 + 0.36 * n1 + 0.14 * n2, 0.0, 1.0))
        crown = clamp((v - 0.68) * 2.6 + n1 * 0.30, 0.0, 1.0)
        col = mix3(col, sun_chartreuse, crown * 0.44)
        speck = 1.0 if noise.noise(p * 18.0) > 0.50 else 0.0
        col = mix3(col, (0.90, 0.96, 0.72), speck * 0.48)
        return col

    body.data.materials.append(build_pbr_texture_material("GreenAppleMat", 256, 256, green_px, roughness=0.20, clearcoat=0.72))
    stem = make_stem("GreenAppleStem", [(0, 0, 0.68), (0.03, 0.01, 0.90), (0.10, 0.04, 1.08)], [0.052, 0.040, 0.034], (0.28, 0.17, 0.09))
    leaf = make_leaf("GreenAppleLeaf", (0.04, 0.01, 0.94), (0.85, 0.35, 0.32), 0.42, 0.24)
    export_fruit(OUT_DIR / "green_apple.glb", [body, stem, leaf])


def build_western_pear():
    """Rare 5% Easter Egg (서양 배 / Bartlett Pear): Classic elongated bell-shaped Western pear!"""
    reset_scene()

    def deform(theta, phi):
        sp, cp = math.sin(phi), math.cos(phi)
        t = phi / math.pi  # 0 = top, 1 = bottom
        belly = 0.85 + 0.24 * math.exp(-(((t - 0.69) / 0.27) ** 2))
        neck = 1.0 - 0.38 * math.exp(-(((t - 0.24) / 0.21) ** 2))
        dimple_b = 0.08 * math.exp(-(((1.0 - t) / 0.14) ** 2))
        r = sp * belly * neck * (1.0 + 0.018 * math.cos(3.0 * theta))
        z = cp * 1.08 + dimple_b - 0.04
        return (r * math.cos(theta), r * math.sin(theta), z)

    body = make_uv_sphere("WesternPearBody", 48, 32, deform)

    def wpear_px(u, v):
        a = u * 2.0 * math.pi
        p = Vector((math.cos(a) * 1.8, math.sin(a) * 1.8, v * 2.8))
        n1 = noise.noise(p * 1.3 + Vector((2.0, -1.0, 0.5)))
        chartreuse = (0.56, 0.69, 0.20)
        warm_yellow = (0.84, 0.76, 0.26)
        rosy_blush = (0.82, 0.38, 0.22)
        col = mix3(chartreuse, warm_yellow, clamp(0.45 + 0.42 * n1 + 0.18 * (1.0 - v), 0.0, 1.0))
        cheek = clamp(math.sin(a) * 0.60 + n1 * 0.32 - abs(v - 0.44) * 1.2, 0.0, 1.0)
        col = mix3(col, rosy_blush, cheek * 0.42)
        freck = 1.0 if noise.noise(p * 19.0) > 0.48 else 0.0
        col = mix3(col, (0.46, 0.32, 0.15), freck * 0.40 + max(0.0, v - 0.86) * 2.0)
        return col

    body.data.materials.append(build_pbr_texture_material("WesternPearMat", 256, 256, wpear_px, roughness=0.32, clearcoat=0.28))
    stem = make_stem("WesternPearStem", [(0, 0, 0.98), (0.04, -0.02, 1.15), (0.12, -0.04, 1.27)], [0.048, 0.038, 0.030], (0.30, 0.19, 0.10))
    export_fruit(OUT_DIR / "western_pear.glb", [body, stem])


def build_chamoe():
    """Rare 5% Melon Easter Egg (참외 / Korean Melon): Bright golden-yellow oval melon with 10 crisp white furrows!"""
    reset_scene()

    def deform(theta, phi):
        sp, cp = math.sin(phi), math.cos(phi)
        # 10 iconic shallow vertical flutes along the golden skin
        flute = 0.042 * (0.5 - 0.5 * math.cos(10.0 * theta)) ** 2.2 * (sp ** 1.15)
        # Subtle plump oval Korean Chamoe silhouette (slightly fuller toward bottom)
        t = phi / math.pi
        taper = 0.87 + 0.05 * math.sin(t * math.pi) - 0.04 * (0.5 - t)
        r = sp * (taper - flute)
        z = cp * 1.12
        return (r * math.cos(theta), r * math.sin(theta), z)

    body = make_uv_sphere("ChamoeBody", 72, 38, deform)

    def chamoe_px(u, v):
        a = u * 2.0 * math.pi
        sp = math.sin(v * math.pi)
        p = Vector((math.cos(a) * sp * 2.0, math.sin(a) * sp * 2.0, math.cos(v * math.pi) * 2.0))
        n1 = noise.noise(p * 2.6 + Vector((1.4, -0.7, 2.2)))
        n2 = noise.noise(p * 8.0)

        # Vivid golden-yellow Chamoe rind
        gold_rich = (0.94, 0.72, 0.05)
        gold_sun = (0.99, 0.85, 0.16)
        col = mix3(gold_rich, gold_sun, clamp(0.45 + 0.35 * n1 + 0.15 * n2, 0.0, 1.0))

        # 10 crisp creamy-white vertical stripes nestled inside the 10 flutes!
        groove = (0.5 - 0.5 * math.cos(10.0 * a)) ** 5.5
        pole_fade = clamp((sp - 0.12) * 3.8, 0.0, 1.0)
        stripe = clamp(groove * pole_fade * 1.15, 0.0, 1.0)
        cream_white = (0.97, 0.96, 0.87)
        col = mix3(col, cream_white, stripe * 0.92)

        # Subtle pale-green stem ring right around top & bottom caps
        cap = clamp((0.09 - v) * 10.0, 0.0, 1.0) + clamp((v - 0.92) * 10.0, 0.0, 1.0)
        col = mix3(col, (0.64, 0.70, 0.28), clamp(cap, 0.0, 1.0) * 0.55)
        return col

    body.data.materials.append(build_pbr_texture_material("ChamoeMat", 320, 256, chamoe_px, roughness=0.22, clearcoat=0.62))
    stem = make_stem("ChamoeStem", [(0, 0, 1.08), (0.02, 0.01, 1.19), (0.08, 0.03, 1.24)], [0.065, 0.042, 0.026], (0.34, 0.42, 0.16), 0.75)
    export_fruit(OUT_DIR / "chamoe.glb", [body, stem])


def build_cube_watermelon():
    """Rare 5% Watermelon Easter Egg (정육면체 수박 / Impossible Cube Watermelon):
    Crisp flat-faced beveled cube (6-face subdivided superellipsoid) with distortion-free 3D watermelon stripes!
    """
    reset_scene()

    # 6 faces mapped to a clean 3x2 UV atlas (zero pole pinching, razor-sharp stripes on all 6 faces!)
    # Each face: (normal, u_axis, v_axis, atlas_col, atlas_row)
    faces_spec = [
        (Vector((1, 0, 0)),  Vector((0, 1, 0)),  Vector((0, 0, 1)),  0, 0),  # +X
        (Vector((-1, 0, 0)), Vector((0, -1, 0)), Vector((0, 0, 1)),  1, 0),  # -X
        (Vector((0, 1, 0)),  Vector((-1, 0, 0)), Vector((0, 0, 1)),  2, 0),  # +Y
        (Vector((0, -1, 0)), Vector((1, 0, 0)),  Vector((0, 0, 1)),  0, 1),  # -Y
        (Vector((0, 0, 1)),  Vector((1, 0, 0)),  Vector((0, 1, 0)),  1, 1),  # +Z (top)
        (Vector((0, 0, -1)), Vector((1, 0, 0)),  Vector((0, -1, 0)), 2, 1),  # -Z (bottom)
    ]

    half_ext = 0.79  # Equal volume to unit sphere (R=1.0), crisp beveled cube silhouette!
    power = 14.0
    subdiv = 16

    def project_supercube(v3):
        # Project cube surface point smoothly onto p=14 superellipsoid (crisp flat faces + organic rounded edges!)
        ax, ay, az = abs(v3.x), abs(v3.y), abs(v3.z)
        d = (ax ** power + ay ** power + az ** power) ** (1.0 / power)
        return (v3 / max(d, 1e-6)) * half_ext

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    pad = 0.015  # Slight atlas tile padding to prevent mipmap bleed

    for nrm, u_ax, v_ax, acol, arow in faces_spec:
        grid = []
        for j in range(subdiv + 1):
            tv = j / subdiv
            sv = tv * 2.0 - 1.0
            row = []
            for i in range(subdiv + 1):
                tu = i / subdiv
                su = tu * 2.0 - 1.0
                co = project_supercube(nrm + u_ax * su + v_ax * sv)
                au = (acol + pad + tu * (1.0 - 2.0 * pad)) / 3.0
                av = (arow + pad + tv * (1.0 - 2.0 * pad)) / 2.0
                row.append((bm.verts.new(co), au, av))
            grid.append(row)

        for j in range(subdiv):
            for i in range(subdiv):
                v00, u00, w00 = grid[j][i]
                v10, u10, w10 = grid[j][i + 1]
                v11, u11, w11 = grid[j + 1][i + 1]
                v01, u01, w01 = grid[j + 1][i]
                f = bm.faces.new((v00, v10, v11, v01))
                f.smooth = True
                for lp, uv in zip(f.loops, ((u00, w00), (u10, w10), (u11, w11), (u01, w01))):
                    lp[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new("CubeWatermelonBodyMesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    body = bpy.data.objects.new("CubeWatermelonBody", mesh)
    bpy.context.collection.objects.link(body)

    # Paint distortion-free 3x2 atlas (384x256) using true 3D surface coordinates on each cube face!
    tw, th = 384, 256
    img = bpy.data.images.new("CubeWatermelonMat_Tex", width=tw, height=th)
    pixels = [0.0] * (tw * th * 4)
    tile_w = tw // 3
    tile_h = th // 2

    for nrm, u_ax, v_ax, acol, arow in faces_spec:
        x0, y0 = acol * tile_w, arow * tile_h
        for py in range(tile_h):
            tv_raw = (py + 0.5) / tile_h
            tv = clamp((tv_raw - pad) / (1.0 - 2.0 * pad), 0.0, 1.0)
            sv = tv * 2.0 - 1.0
            for px in range(tile_w):
                tu_raw = (px + 0.5) / tile_w
                tu = clamp((tu_raw - pad) / (1.0 - 2.0 * pad), 0.0, 1.0)
                su = tu * 2.0 - 1.0

                p3 = project_supercube(nrm + u_ax * su + v_ax * sv)
                pn = p3.normalized()
                a = math.atan2(pn.y, pn.x)
                n1 = noise.noise(pn * 4.4)
                n2 = noise.noise(pn * 11.5 + Vector((2.2, -1.4, 3.1)))

                # Classic 12 jagged dark-emerald watermelon stripes converging cleanly to top & bottom centers!
                r_xy = math.hypot(pn.x, pn.y)
                wave = math.sin(a * 12.0 + n1 * 2.1 + n2 * 0.78)
                stripe = clamp((wave + 0.12) * 3.8, 0.0, 1.0)
                jade_light = (0.37, 0.65, 0.24)
                emerald_dark = (0.05, 0.21, 0.08)
                col = mix3(emerald_dark, jade_light, stripe)
                col = mix3(col, (0.22, 0.45, 0.15), 0.18 * (0.5 + 0.5 * n2))

                # Subtle dark star convergence right at top stem pole & warm pale belly on bottom face
                if pn.z > 0.85 and r_xy < 0.20:
                    col = mix3(col, emerald_dark, clamp((0.20 - r_xy) * 4.0, 0.0, 1.0) * 0.65)
                if pn.z < -0.82:
                    spot = clamp((0.42 - r_xy) * 2.6 + n1 * 0.2, 0.0, 1.0)
                    col = mix3(col, (0.76, 0.74, 0.42), spot * 0.36)

                idx = ((y0 + py) * tw + (x0 + px)) * 4
                pixels[idx] = col[0]
                pixels[idx + 1] = col[1]
                pixels[idx + 2] = col[2]
                pixels[idx + 3] = 1.0

    img.pixels = pixels
    img.pack()

    mat = bpy.data.materials.new("CubeWatermelonMat")
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.20
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.55
        bsdf.inputs["Coat Roughness"].default_value = 0.14
    body.data.materials.append(mat)

    stem = make_stem("CubeWatermelonStem", [(0, 0, 0.77), (0.03, 0.02, 0.89), (0.13, 0.07, 0.94)], [0.055, 0.036, 0.024], (0.22, 0.32, 0.13), 0.70)
    export_fruit(OUT_DIR / "cube_watermelon.glb", [body, stem])


def main():
    build_apple()
    build_green_apple()
    build_pear()
    build_western_pear()
    build_melon()
    build_chamoe()
    build_watermelon()
    build_cube_watermelon()


if __name__ == "__main__":
    main()

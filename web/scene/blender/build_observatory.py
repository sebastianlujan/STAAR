import math
import random
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

WEB_DIR = Path(__file__).resolve().parents[2]
BUILD_DIR = WEB_DIR / "scene" / "build"
PUBLIC_DIR = WEB_DIR / "public" / "scene"
RAW_GLB = BUILD_DIR / "observatory.raw.glb"
BLEND_FILE = BUILD_DIR / "observatory.blend"
POSTER = PUBLIC_DIR / "poster.webp"
POSTER_SMALL = PUBLIC_DIR / "poster-1280.webp"

BG = "#051e25"
SURFACE = "#092b33"
ICE = "#b5e2ec"
COPPER = "#e2a575"
INK = "#f2efe6"

FPS = 30
LAST_FRAME = 7 * FPS
POSTER_SIZE = (2560, 1440)
POSTER_SMALL_WIDTH = 1280
WEBP_QUALITY = 90

TILE_SIZE = 0.5
TILE_PIXELS = 128
GROUT_PIXELS = 5

HALL_HALF_WIDTH = 6.0
HALL_LENGTH = 24.0
HALL_HEIGHT = 9.0
WALL_THICKNESS = 0.4
TERRACE = ((-10.0, 0.0), (18.0, 30.0))
SLAB_DEPTH = 0.6

PORTAL = {"center": (0.0, 0.0), "radius": 2.6, "spring": 4.6, "thickness": 0.6, "depth": 1.0}
ARCHES = {
    "Arch_Portal": PORTAL,
    "Arch_Gate": {"center": (9.0, 20.0), "radius": 7.0, "spring": 7.0, "thickness": 1.4, "depth": 2.0},
    "Arch_Far_1": {"center": (-3.5, 22.0), "radius": 1.0, "spring": 2.2, "thickness": 0.35, "depth": 0.6},
    "Arch_Far_2": {"center": (-0.5, 24.0), "radius": 0.8, "spring": 1.8, "thickness": 0.3, "depth": 0.5},
}

STAIR_START = (4.0, 8.5, 0.0)
STAIR_COUNT = 14
STAIR_RUN = 0.9
STAIR_RISE = 0.5
STAIR_WIDTH = 2.4

PLANET_CENTER = (163.0, 84.0, -73.0)
PLANET_RADIUS = 123.0
MOON_CENTER = (58.0, 97.0, 40.5)
MOON_RADIUS = 2.5

RIBBON_POINTS = (
    (0.0, -1.0, 0.03), (1.2, 2.0, 0.03), (-0.6, 5.0, 0.03), (1.6, 8.0, 0.03),
    (3.5, 11.0, 0.4), (5.5, 15.0, 1.6), (8.0, 22.0, 3.2), (11.0, 30.0, 4.4),
    (14.0, 38.0, 5.6), (17.0, 46.0, 6.8),
)
RIBBON_WIDTH = 0.28
RIBBON_THICKNESS = 0.04
RIBBON_STEPS = 24

HERO_CAMERA = (-3.0, 1.5, 1.2)
HERO_ANCHOR = (10.0, 40.0, 7.0)
CAMERA_KEYS = (
    (0.0, (0.0, -21.0, 1.7), (0.0, 0.0, 3.8)),
    (1.5, (0.0, -10.0, 1.8), (0.0, 10.0, 3.6)),
    (3.5, (0.0, 1.5, 2.0), (3.0, 30.0, 4.0)),
    (5.5, (-2.0, 1.8, 1.5), (8.0, 40.0, 6.0)),
    (7.0, HERO_CAMERA, HERO_ANCHOR),
)
CAMERA_LENS = 26.0

STAR_COUNT = 1200
STAR_DISTANCE = 700.0
ORBITS = ((1.25, 50.0, 116.0), (1.5, 38.0, 100.0))

CONTRACT_NODES = ("IntroCam", "HeroAnchor", "Tiles", "Stairs", "Planet", "Moon", "Ribbon", "RibbonEnd")


def srgb(hex_color):
    return tuple(int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5))


def linear(hex_color):
    channels = (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb(hex_color))
    return (*channels, 1.0)


def mix(a, b, t):
    return "#" + "".join(f"{round(255 * (x + (y - x) * t)):02x}" for x, y in zip(srgb(a), srgb(b)))


TILE_COLOR = mix(SURFACE, ICE, 0.18)
GROUT_COLOR = BG
STONE_COLOR = mix(SURFACE, ICE, 0.22)
PLANET_COLOR = mix(BG, ICE, 0.2)
MOON_COLOR = mix(INK, SURFACE, 0.25)
COPPER_SHADE = mix(COPPER, BG, 0.3)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start = 0
    scene.frame_end = LAST_FRAME
    return scene


def new_collection(scene, name):
    collection = bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    return collection


def pbr(name, color, roughness, metallic=0.0, glow=0.0, texture=None):
    material = bpy.data.materials.new(name)
    material.use_backface_culling = True
    bsdf = material.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = linear(color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Emission Color"].default_value = linear(color)
    bsdf.inputs["Emission Strength"].default_value = glow
    if texture:
        image_node = material.node_tree.nodes.new("ShaderNodeTexImage")
        image_node.image = texture
        material.node_tree.links.new(image_node.outputs["Color"], bsdf.inputs["Base Color"])
    return material


def glow_material(name, color, strength):
    material = bpy.data.materials.new(name)
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.remove(nodes["Principled BSDF"])
    emission = nodes.new("ShaderNodeEmission")
    emission.inputs["Color"].default_value = linear(color)
    emission.inputs["Strength"].default_value = strength
    links.new(emission.outputs[0], nodes["Material Output"].inputs["Surface"])
    return material


def rim_material(name, color, strength, falloff):
    material = glow_material(name, color, strength)
    material.surface_render_method = "BLENDED"
    nodes, links = material.node_tree.nodes, material.node_tree.links
    facing = nodes.new("ShaderNodeLayerWeight")
    power = nodes.new("ShaderNodeMath")
    power.operation = "POWER"
    power.inputs[1].default_value = falloff
    blend = nodes.new("ShaderNodeMixShader")
    links.new(facing.outputs["Facing"], power.inputs[0])
    links.new(power.outputs[0], blend.inputs["Fac"])
    links.new(nodes.new("ShaderNodeBsdfTransparent").outputs[0], blend.inputs[1])
    links.new(nodes["Emission"].outputs[0], blend.inputs[2])
    links.new(blend.outputs[0], nodes["Material Output"].inputs["Surface"])
    return material


def tile_image():
    pixels = np.empty((TILE_PIXELS, TILE_PIXELS, 4), dtype=np.float32)
    pixels[...] = (*srgb(TILE_COLOR), 1.0)
    grout = np.zeros(TILE_PIXELS, bool)
    grout[:GROUT_PIXELS] = True
    # Grout on two edges only: repeat wrapping closes the grid.
    pixels[grout[:, None] | grout[None, :], :3] = srgb(GROUT_COLOR)
    image = bpy.data.images.new("TileGrid", TILE_PIXELS, TILE_PIXELS)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image


def mesh_object(name, bm, material, collection, location=(0.0, 0.0, 0.0), smooth=False):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    if smooth:
        mesh.shade_smooth()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    collection.objects.link(obj)
    return obj


def empty_object(name, location, collection):
    obj = bpy.data.objects.new(name, None)
    obj.location = location
    obj.empty_display_size = 0.5
    collection.objects.link(obj)
    return obj


def add_box(bm, low, high):
    center = (Vector(low) + Vector(high)) / 2
    size = Vector(high) - Vector(low)
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.LocRotScale(center, None, size))


def box_project_uvs(bm, tile_size):
    uv_layer = bm.loops.layers.uv.verify()
    bm.normal_update()
    for face in bm.faces:
        normal_axis = max(range(3), key=lambda i: abs(face.normal[i]))
        u_axis, v_axis = (i for i in range(3) if i != normal_axis)
        for loop in face.loops:
            loop[uv_layer].uv = (loop.vert.co[u_axis] / tile_size, loop.vert.co[v_axis] / tile_size)


def arch_outline(radius, spring, samples=48):
    crown = [math.pi * i / samples for i in range(samples + 1)]
    points = [(-radius, 0.0)] + [(-radius * math.cos(a), spring + radius * math.sin(a)) for a in crown] + [(radius, 0.0)]
    normals = [(-1.0, 0.0)] + [(-math.cos(a), math.sin(a)) for a in crown] + [(1.0, 0.0)]
    return points, normals


def sweep_box(bm, path, sides, ups, side_span, up_span):
    corners = ((side_span[0], up_span[0]), (side_span[1], up_span[0]), (side_span[1], up_span[1]), (side_span[0], up_span[1]))
    rings = [[bm.verts.new(p + s * a + u * b) for a, b in corners] for p, s, u in zip(path, sides, ups)]
    for ring, following in zip(rings, rings[1:]):
        for i in range(4):
            bm.faces.new((ring[i], ring[(i + 1) % 4], following[(i + 1) % 4], following[i]))
    bm.faces.new(rings[0])
    bm.faces.new(reversed(rings[-1]))
    return rings


def build_arch(name, spec, material, collection):
    x, y = spec["center"]
    points, normals = arch_outline(spec["radius"], spec["spring"])
    path = [Vector((x + px, y, pz)) for px, pz in points]
    sides = [Vector((nx, 0.0, nz)) for nx, nz in normals]
    ups = [Vector((0.0, 1.0, 0.0))] * len(path)
    bm = bmesh.new()
    half_depth = spec["depth"] / 2
    sweep_box(bm, path, sides, ups, (0.0, spec["thickness"]), (-half_depth, half_depth))
    return mesh_object(name, bm, material, collection)


def opening_prism(spec, y_low, y_high):
    points, _ = arch_outline(spec["radius"], spec["spring"])
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((px, y_low, pz - 0.01)) for px, pz in points])
    extruded = bmesh.ops.extrude_face_region(bm, geom=[face])
    moved = [g for g in extruded["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=moved, vec=(0.0, y_high - y_low, 0.0))
    return bm


def carve(target_bm, cutter_bm, collection):
    material = bpy.data.materials.new("Scratch")
    target = mesh_object("CarveTarget", target_bm, material, collection)
    cutter = mesh_object("CarveCutter", cutter_bm, material, collection)
    modifier = target.modifiers.new("Opening", "BOOLEAN")
    modifier.operation = "DIFFERENCE"
    modifier.solver = "EXACT"
    modifier.object = cutter
    depsgraph = bpy.context.evaluated_depsgraph_get()
    carved = bpy.data.meshes.new_from_object(target.evaluated_get(depsgraph))
    result = bmesh.new()
    result.from_mesh(carved)
    for obj in (target, cutter):
        mesh = obj.data
        bpy.data.objects.remove(obj)
        bpy.data.meshes.remove(mesh)
    bpy.data.meshes.remove(carved)
    bpy.data.materials.remove(material)
    return result


def portal_wall(collection):
    wall = bmesh.new()
    add_box(wall, (-HALL_HALF_WIDTH - WALL_THICKNESS, -WALL_THICKNESS, 0.0), (HALL_HALF_WIDTH + WALL_THICKNESS, 0.0, HALL_HEIGHT))
    return carve(wall, opening_prism(PORTAL, -1.0, 1.0), collection)


def build_hall(material, collection):
    bm = portal_wall(collection)
    (tx0, ty0), (tx1, ty1) = TERRACE
    add_box(bm, (-HALL_HALF_WIDTH, -HALL_LENGTH, -SLAB_DEPTH), (HALL_HALF_WIDTH, 0.0, 0.0))
    add_box(bm, (tx0, ty0, -SLAB_DEPTH), (tx1, ty1, 0.0))
    for side in (-1, 1):
        inner = side * HALL_HALF_WIDTH
        add_box(bm, (min(inner, inner + side * WALL_THICKNESS), -HALL_LENGTH, 0.0), (max(inner, inner + side * WALL_THICKNESS), 0.0, HALL_HEIGHT))
    add_box(bm, (-HALL_HALF_WIDTH, -HALL_LENGTH, HALL_HEIGHT), (HALL_HALF_WIDTH, 0.0, HALL_HEIGHT + WALL_THICKNESS))
    box_project_uvs(bm, TILE_SIZE)
    return mesh_object("Tiles", bm, material, collection)


def build_stairs(material, collection):
    bm = bmesh.new()
    x, y, z = STAIR_START
    for step in range(STAIR_COUNT):
        low = (x + step * STAIR_RUN, y, z + step * STAIR_RISE)
        add_box(bm, low, (low[0] + STAIR_RUN, y + STAIR_WIDTH, low[2] + STAIR_RISE))
    return mesh_object("Stairs", bm, material, collection)


def build_sphere(name, center, radius, segments, material, collection):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=segments // 2, radius=radius)
    return mesh_object(name, bm, material, collection, location=center, smooth=True)


def catmull_rom(points, steps):
    padded = [points[0]] + list(points) + [points[-1]]
    curve = []
    for p0, p1, p2, p3 in zip(padded, padded[1:], padded[2:], padded[3:]):
        for k in range(steps):
            t = k / steps
            curve.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    curve.append(points[-1])
    return curve


def build_ribbon(material, collection):
    path = catmull_rom([Vector(p) for p in RIBBON_POINTS], RIBBON_STEPS)
    tangents = [(b - a).normalized() for a, b in zip(path, path[1:])]
    tangents.append(tangents[-1])
    sides = [t.cross(Vector((0.0, 0.0, 1.0))).normalized() for t in tangents]
    ups = [s.cross(t).normalized() for s, t in zip(sides, tangents)]
    bm = bmesh.new()
    half = RIBBON_WIDTH / 2
    rings = sweep_box(bm, path, sides, ups, (-half, half), (0.0, RIBBON_THICKNESS))
    # U runs 0..1 along the path so the runtime can unspool it regardless of vertex order.
    progress = {v: i / (len(rings) - 1) for i, ring in enumerate(rings) for v in ring}
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            loop[uv_layer].uv = (progress[loop.vert], 0.5)
    return mesh_object("Ribbon", bm, material, collection)


def look_rotation(position, target):
    return (Vector(target) - Vector(position)).to_track_quat("-Z", "Y")


def build_camera(collection):
    data = bpy.data.cameras.new("IntroCam")
    data.lens = CAMERA_LENS
    data.clip_start = 0.1
    data.clip_end = 2000.0
    camera = bpy.data.objects.new("IntroCam", data)
    collection.objects.link(camera)
    camera.rotation_mode = "QUATERNION"
    previous = None
    for seconds, position, target in CAMERA_KEYS:
        rotation = look_rotation(position, target)
        if previous:
            rotation.make_compatible(previous)
        camera.location = position
        camera.rotation_quaternion = rotation
        camera.keyframe_insert("location", frame=round(seconds * FPS))
        camera.keyframe_insert("rotation_quaternion", frame=round(seconds * FPS))
        previous = rotation
    camera.animation_data.action.name = "Intro"
    return camera


def build_starfield(material, collection):
    rng = random.Random(11)
    bm = bmesh.new()
    while len(bm.verts) < STAR_COUNT * 12:
        direction = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized()
        if direction.z < -0.15 or direction.y < -0.3:
            continue
        size = rng.uniform(0.25, 1.0)
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=size, matrix=Matrix.Translation(direction * STAR_DISTANCE))
    return mesh_object("Starfield", bm, material, collection)


def build_orbits(material, collection):
    center = Vector(PLANET_CENTER)
    for index, (scale, tilt, yaw) in enumerate(ORBITS):
        curve = bpy.data.curves.new(f"Orbit_{index}", "CURVE")
        curve.dimensions = "3D"
        curve.bevel_depth = 0.06
        spline = curve.splines.new("POLY")
        spline.use_cyclic_u = True
        spline.points.add(255)
        rotation = Matrix.Rotation(math.radians(yaw), 4, "Z") @ Matrix.Rotation(math.radians(tilt), 4, "X")
        for i, point in enumerate(spline.points):
            angle = 2 * math.pi * i / len(spline.points)
            offset = rotation @ Vector((math.cos(angle), math.sin(angle), 0.0)) * PLANET_RADIUS * scale
            point.co = (*(center + offset), 1.0)
        curve.materials.append(material)
        collection.objects.link(bpy.data.objects.new(curve.name, curve))


def add_light(name, kind, energy, color, location, target, collection, size=1.0):
    light = bpy.data.lights.new(name, kind)
    light.energy = energy
    light.color = linear(color)[:3]
    if kind == "SUN":
        light.angle = math.radians(2.0)
    else:
        light.shadow_soft_size = size
    obj = bpy.data.objects.new(name, light)
    obj.location = location
    obj.rotation_euler = look_rotation(location, target).to_euler()
    collection.objects.link(obj)


def light_scene(scene, collection):
    # Backlight from beyond the planet so its visible face falls dark and the limb reads as a crescent.
    add_light("Sun", "SUN", 3.0, INK, (0.0, 400.0, 150.0), PLANET_CENTER, collection)
    add_light("Fill", "SUN", 0.4, ICE, HERO_CAMERA, HERO_ANCHOR, collection)
    add_light("StairGlow", "POINT", 400.0, COPPER, (9.0, 6.0, 3.0), STAIR_START, collection, size=1.5)
    world = bpy.data.worlds.new("Void")
    world.node_tree.nodes["Background"].inputs["Color"].default_value = linear(BG)
    scene.world = world


def configure_render(scene, camera):
    scene.camera = camera
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 64
    scene.eevee.use_raytracing = True
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = POSTER_SIZE
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = WEBP_QUALITY


def build_scene(scene):
    observatory = new_collection(scene, "Observatory")
    poster_only = new_collection(scene, "PosterOnly")
    stone = pbr("Stone", STONE_COLOR, 0.8)
    build_hall(pbr("Tile", TILE_COLOR, 0.25, texture=tile_image()), observatory)
    for name, spec in ARCHES.items():
        build_arch(name, spec, stone, observatory)
    build_stairs(pbr("Copper", COPPER_SHADE, 0.35, metallic=0.8, glow=0.04), observatory)
    build_sphere("Planet", PLANET_CENTER, PLANET_RADIUS, 96, pbr("PlanetSurface", PLANET_COLOR, 0.6), observatory)
    build_sphere("Moon", MOON_CENTER, MOON_RADIUS, 32, pbr("MoonSurface", MOON_COLOR, 0.9), observatory)
    build_ribbon(pbr("Ivory", INK, 0.35, glow=0.15), observatory)
    empty_object("RibbonEnd", RIBBON_POINTS[-1], observatory)
    empty_object("HeroAnchor", HERO_ANCHOR, observatory)
    camera = build_camera(observatory)
    build_starfield(glow_material("Starlight", INK, 6.0), poster_only)
    build_orbits(glow_material("OrbitLine", COPPER, 1.5), poster_only)
    atmosphere = build_sphere("Atmosphere", PLANET_CENTER, PLANET_RADIUS * 1.025, 128, rim_material("AtmosphereRim", ICE, 6.0, 14.0), poster_only)
    atmosphere.visible_shadow = False
    light_scene(scene, poster_only)
    configure_render(scene, camera)
    return observatory


def check_contract(collection):
    names = {obj.name for obj in collection.objects}
    missing = [name for name in CONTRACT_NODES if name not in names]
    assert not missing, f"missing contract nodes: {missing}"
    assert any(name.startswith("Arch_") for name in names), "missing Arch_* nodes"


def export_glb(collection):
    bpy.ops.export_scene.gltf(
        filepath=str(RAW_GLB),
        export_format="GLB",
        collection=collection.name,
        export_cameras=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_extras=True,
        export_yup=True,
        export_apply=True,
        export_lights=False,
    )


def render_posters(scene):
    scene.frame_set(LAST_FRAME)
    scene.render.filepath = str(POSTER)
    bpy.ops.render.render(write_still=True)
    small = bpy.data.images.load(str(POSTER))
    width, height = POSTER_SIZE
    small.scale(POSTER_SMALL_WIDTH, POSTER_SMALL_WIDTH * height // width)
    small.file_format = "WEBP"
    small.save(filepath=str(POSTER_SMALL), quality=WEBP_QUALITY)


def main():
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    scene = reset_scene()
    observatory = build_scene(scene)
    check_contract(observatory)
    export_glb(observatory)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_FILE))
    render_posters(scene)


if __name__ == "__main__":
    main()

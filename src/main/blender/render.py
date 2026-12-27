import bpy
import json
import math
import os
import sys
import traceback

def argument(name):
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return args[args.index(name) + 1]

with open(argument("--spec"), "r", encoding="utf-8") as handle:
    spec = json.load(handle)

def material(name, color):
    rgb = tuple(int(color[i:i + 2], 16) / 255.0 for i in (1, 3, 5))
    mat = bpy.data.materials.new(name=name + " Material")
    mat.diffuse_color = (*rgb, 1.0)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.42
    return mat

def make_object(item):
    shape = item["shape"]
    if shape == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16)
    elif shape == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(vertices=32)
    elif shape == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=32)
    elif shape == "torus":
        bpy.ops.mesh.primitive_torus_add(major_segments=48, minor_segments=12)
    else:
        bpy.ops.mesh.primitive_cube_add()
    obj = bpy.context.object
    obj.name = item["name"]
    obj.scale = item["scale"]
    obj.location = item["start"]
    obj.data.materials.append(material(item["name"], item["color"]))
    obj.keyframe_insert(data_path="location", frame=1)
    obj.location = item["end"]
    obj.keyframe_insert(data_path="location", frame=spec["seconds"] * spec["fps"])
    if obj.animation_data and obj.animation_data.action:
        for curve in obj.animation_data.action.fcurves:
            for key in curve.keyframe_points:
                key.interpolation = "BEZIER"
    return obj

try:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    scene = bpy.context.scene
    try:\n        scene.render.engine = "BLENDER_EEVEE_NEXT"\n    except Exception:\n        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = spec["width"]
    scene.render.resolution_y = spec["height"]
    scene.render.resolution_percentage = 100
    scene.render.fps = spec["fps"]
    scene.frame_start = 1
    scene.frame_end = spec["seconds"] * spec["fps"]
    scene.world.color = (0.018, 0.025, 0.045)

    for item in spec["objects"]:
        make_object(item)

    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -1.4))
    floor = bpy.context.object
    floor.name = "Studio Floor"
    floor.data.materials.append(material("Studio Floor", "#172235"))

    bpy.ops.object.camera_add(location=(9, -13, 8))
    camera = bpy.context.object
    camera.name = "Golem Camera"
    direction = -camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera
    camera.data.lens = 48

    bpy.ops.object.light_add(type="AREA", location=(1, -5, 9))
    key_light = bpy.context.object
    key_light.name = "Key Light"
    key_light.data.energy = 1600
    key_light.data.shape = "DISK"
    key_light.data.size = 7

    bpy.ops.object.light_add(type="AREA", location=(-7, 2, 4))
    fill_light = bpy.context.object
    fill_light.name = "Fill Light"
    fill_light.data.energy = 900
    fill_light.data.size = 6

    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "preview.png")
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.getcwd(), "scene.blend"))
    bpy.ops.render.render(write_still=True)

    video_ok = False
    try:
        scene.render.image_settings.file_format = "FFMPEG"
        scene.render.ffmpeg.format = "MPEG4"
        scene.render.ffmpeg.codec = "H264"
        scene.render.filepath = os.path.join(os.getcwd(), "animation")
        bpy.ops.render.render(animation=True)
        video_ok = os.path.exists(os.path.join(os.getcwd(), "animation.mp4"))
    except Exception:
        with open(os.path.join(os.getcwd(), "video-export-error.txt"), "w", encoding="utf-8") as handle:
            handle.write(traceback.format_exc())

    glb_ok = False
    try:
        bpy.ops.export_scene.gltf(filepath=os.path.join(os.getcwd(), "scene.glb"), export_format="GLB")
        glb_ok = os.path.exists(os.path.join(os.getcwd(), "scene.glb"))
    except Exception:
        with open(os.path.join(os.getcwd(), "glb-export-error.txt"), "w", encoding="utf-8") as handle:
            handle.write(traceback.format_exc())

    with open(os.path.join(os.getcwd(), "blender-result.json"), "w", encoding="utf-8") as handle:
        json.dump({"video": video_ok, "glb": glb_ok}, handle)
except Exception:
    traceback.print_exc()
    raise

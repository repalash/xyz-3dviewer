# The .blend for the store screenshots: blender -b --factory-startup --python make-blend.py -- <out.blend> <model.glb>
# (the CC0 ToyCar from the Khronos glTF samples), imported, textures packed, saved with a three-quarter viewport.
import bpy, math, sys
from mathutils import Vector, Euler
out = sys.argv[sys.argv.index('--') + 1]
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[sys.argv.index('--') + 2])
bpy.ops.file.pack_all()
pts = [o.matrix_world @ Vector(c) for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box]
lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
center = (lo + hi) / 2; radius = (hi - lo).length / 2
scr = bpy.data.screens['Layout']
a = max([a for a in scr.areas if a.type == 'VIEW_3D'], key=lambda a: a.width * a.height)
sp = a.spaces.active; r3 = sp.region_3d
sp.lens = 50; sp.overlay.show_overlays = True
r3.view_perspective = 'PERSP'
# a three-quarter view from the front left, 22 degrees above: Blender's view rotation looks along -Z of the rotated frame
r3.view_rotation = Euler((math.radians(68), 0, math.radians(-38)), 'XYZ').to_quaternion()
r3.view_location = center
# far enough that the whole model fits a portrait phone: Blender fits its 36 mm sensor (zoom 2) to the longer side,
# so the narrow side spans about 36 degrees there
r3.view_distance = radius / math.sin(math.radians(36 / 2)) * 0.82
print('bounds', tuple(round(x, 3) for x in lo), tuple(round(x, 3) for x in hi), 'radius', round(radius, 3), 'distance', round(r3.view_distance, 3))
bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
print('saved', out)

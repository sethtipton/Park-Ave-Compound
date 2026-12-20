"""Create a generic scale model in an empty background process. No source file."""
import bpy, math, sys
from pathlib import Path

dest = Path(sys.argv[-1])
assert dest.name == 'sample.glb' and not dest.exists()
dest.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

def block(name, location, size, color, pitch=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    obj.rotation_euler.x = pitch
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    obj.data.materials.append(mat)

block('Lawn', (0,0,-.12), (18,16,.24), (.22,.38,.19))
block('Walk', (0,-5,.01), (1.6,6,.04), (.54,.52,.45))
block('House', (0,0,1.5), (8,5,3), (.85,.72,.53))
block('Door', (0,-2.55,1.1), (1.15,.15,2.2), (.43,.09,.04))
for side in (-1,1):
    block('Roof', (0,side*1.4,3.65), (8.65,3.24,.19), (.065,.10,.14), -side*math.atan(.55))
    block('Window glass', (side*2.4,-2.54,1.63), (1.55,.12,1.3), (.2,.3,.4))
    block('Window glass', (side*4,0,1.63), (.12,1.55,1.3), (.2,.3,.4))
mesh = bpy.data.meshes.new("Gable")
mesh.from_pydata([(x,y,z) for x in (-4,4) for y,z in [(-2.5,3),(2.5,3),(0,4.35)]], [], [(2,1,0),(3,4,5)])
bpy.context.collection.objects.link(bpy.data.objects.new("Gable", mesh))
mesh.materials.append(bpy.data.materials["House"])
assert 'FINISHED' in bpy.ops.export_scene.gltf(filepath=str(dest), export_format='GLB')

"""Export one active variant in a disposable Blender process. Never save the source."""
import bpy, json, struct, sys
from pathlib import Path
from mathutils import Matrix

name, path = sys.argv[-2:]
dest = Path(path)
temp = dest.with_suffix('.next.glb')
win = bpy.context.window
context = name == 'Site | Surroundings'
if context:
    assert bpy.data.collections[name]['site'] == sys.argv[-3]
scene = win.scene if context else bpy.data.scenes['Scene']
win.scene = scene
layer = win.view_layer = scene.view_layers['ViewLayer' if context else name]
layer.use = True
layer.update()
assets = list(bpy.data.collections[name].all_objects)
if context:
    # Let artists disable a backdrop collection without deleting placements.
    assets=[o for o in assets if o.visible_get(view_layer=layer) and not o.hide_render]
    assert all(not o.library and o.type in {'MESH','EMPTY'} for o in assets)
unit=1 if context or scene.get('ferguson_revision') else .0254
assert abs(scene.unit_settings.scale_length - unit) < 1e-7
ids = {obj['twin_id'] for obj in assets}
assert assets and len(ids) == len(assets)
bpy.ops.object.select_all(action='DESELECT')
if context:
    # Browser sampling uses the current terrain, including later slider edits.
    for obj in assets:
        if 'preview_grade_m' in obj:
            obj.delta_location.z -= obj['preview_grade_m']
    layer.update()
for obj in assets:
    assert obj.visible_get(view_layer=layer) and not obj.hide_render
    assert not obj.parent or obj.parent in assets
    if not obj.parent:
        obj.matrix_world = Matrix.Scale(unit,4) @ obj.matrix_world
    if obj.type == 'LIGHT':
        light = obj.data
        power = light.energy
        light.animation_data_clear()
        light.energy = power * unit**2
    if obj.get('bulb_spacing_inches'):
        array = next(m for m in obj.modifiers if m.type=='ARRAY')
        x,y,z = array.constant_offset_displace
        obj['step_xyz'] = [x,z,-y]
        obj['bulbs'] = array.count
    obj.select_set(True)
layer.update()
assert bpy.ops.export_scene.gltf(filepath=str(temp),use_selection=True,use_active_scene=True,
    export_animations=False,export_extras=True,export_lights=True,export_apply=not context)=={'FINISHED'}
with temp.open('rb') as file:
    magic, version, total, size, kind = struct.unpack('<4sIII4s',file.read(20))
    assert magic==b'glTF' and version==2 and kind==b'JSON' and total==temp.stat().st_size
    g = json.loads(file.read(size))
assert {n['extras']['twin_id'] for n in g['nodes']} == ids
assert all({'POSITION','NORMAL'} <= p['attributes'].keys() for m in g['meshes'] for p in m['primitives'])
temp.replace(dest)
print(f"{name} · {len(ids)} nodes · {total} bytes")

"""Assembled subset of the 447 study exporter. Only writes a derived GLB."""
import hashlib
import json
from pathlib import Path
import struct, sys
import bpy
from mathutils import Matrix

data = bpy.data
window = bpy.context.window
scene = window.scene = data.scenes['Scene']
window.view_layer = scene.view_layers['ViewLayer']
scene.frame_set(2)
ferguson=sys.argv[-1]=='ferguson'
unit=1 if ferguson else .0254
assert abs(scene.unit_settings.scale_length-unit)<1e-7, 'Unexpected source units'
if ferguson and not scene.get("ferguson_revision"):
    import runpy
    runpy.run_path(str(Path(__file__).with_name('ferguson.py')))['prepare'](scene)
graph = bpy.context.evaluated_depsgraph_get()
roots = {obj.name: root.name for root in scene.collection.children for obj in root.all_objects}
meshes, placements = {}, {}
def simplify_canopy(mesh):
    # Each broadleaf card is a curved 5x5 grid. Sample its 3x3 control points
    # on this disposable copy only. Same branches, card count, UVs and IDs.
    size=len(mesh.vertices)
    if size%25 or len(mesh.polygons)!=size//25*32 or not mesh.uv_layers.active:
        return
    indices=[2,5,9,11,12,14,21,22,24]
    verts=[];faces=[];tex=[]
    layer=mesh.uv_layers.active.data
    for start in range(0,size,25):
        base=len(verts)
        uv={mesh.loops[i].vertex_index-start:layer[i].uv[:] for i in range(start//25*96,(start//25+1)*96)}
        if set(uv)!=set(range(25)):
            return
        for k in indices:
            verts.append(mesh.vertices[start+k].co[:])
            tex.append(uv[k])
        for j in (0,1,3,4):
            a=base+j
            faces.extend([(a+4,a+1,a),(a+3,a+4,a)])
    mesh.clear_geometry()
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    layer=mesh.uv_layers.active or mesh.uv_layers.new()
    for loop in mesh.loops:
        layer.data[loop.index].uv=tex[loop.vertex_index]
    for face in mesh.polygons:
        face.use_smooth=True

for item in graph.object_instances:
    evaluated = item.object
    if evaluated.type != 'MESH' or evaluated.hide_render:
        continue
    obj = evaluated.original
    owner = item.parent.original if item.is_instance else obj
    root = roots.get(owner.name, '')
    if not owner.visible_get() or owner.hide_render or not root or root.startswith('Site |'):
        continue
    if obj.name.startswith('Porch exterior placeholder'):
        continue
    key = obj['twin_id']
    if item.is_instance:
        key = owner['twin_id'] + '/' + key
    assert key not in placements, f"Duplicate placement {key}"
    pointer = evaluated.data.as_pointer()
    if pointer not in meshes:
        meshes[pointer] = data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=graph)
        if ferguson and obj.name.startswith('Broadleaf | Canopy '):
            simplify_canopy(meshes[pointer])
    placements[key] = (meshes[pointer], item.matrix_world.copy(), obj['twin_id'])

if not ferguson:
    import runpy
    runpy.run_path(str(Path(__file__).with_name('garage.py')))['finish'](placements)

# Only edit in-memory datablocks in this disposable background process.
seen = {}
for mat in data.materials:
    if not mat.use_nodes:
        continue
    nodes = mat.node_tree.nodes
    for node in nodes:
        if node.type == 'TEX_IMAGE' and node.image and node.image.packed_file:
            image = node.image
            identity = (hashlib.sha256(image.packed_file.data).digest(), image.colorspace_settings.name, image.alpha_mode)
            node.image = seen.setdefault(identity, image)
    if any(n.type == 'TEX_NOISE' for n in nodes):
        for n in nodes:
            if n.type == 'BSDF_PRINCIPLED':
                for field in ['Base Color','Normal','Roughness']:
                    for link in list(n.inputs[field].links):
                        mat.node_tree.links.remove(link)
                n.inputs['Base Color'].default_value = mat.diffuse_color

target = window.scene = data.scenes.new('Assembled derivative')
for key, (mesh, matrix, source_id) in placements.items():
    part = data.objects.new('part_' + key, mesh)
    target.collection.objects.link(part)
    part.matrix_world = Matrix.Scale(unit, 4) @ matrix
    part['twin_id'] = source_id
    part['key'] = key
    if ferguson and scene.get('ferguson_revision',0)>=8 and 'HOVER ' in mesh.name: part['shell']=True
    if ferguson and mesh.name.startswith('Ferguson | Presentation ground'):
        part['ground']=True
        if scene.get('ferguson_revision',0)>=8:
            import runpy
            bake=runpy.run_path(str(Path(__file__).with_name('contact.py')))['contact_field']
            part['contactVolume']=bake(placements)
        if scene.get('ferguson_revision',0)>=5:
            part['lakeLevel']=data.objects['8113 | Pond | Approximate shoreline'].matrix_world.translation.z
bpy.context.view_layer.update()
output = Path(sys.argv[sys.argv.index('--') + 1])
temp = output.with_suffix('.next.glb')
status = bpy.ops.export_scene.gltf(filepath=str(temp), use_active_scene=True, export_extras=True,
    export_yup=True, export_format='GLB', export_animations=False, export_image_format='AUTO')
assert 'FINISHED' in status
with temp.open('rb') as stream:
    magic, version, total, length, chunk = struct.unpack('<4sIII4s', stream.read(20))
    assert magic == b'glTF' and version == 2 and total == temp.stat().st_size and chunk == b'JSON'
    model = json.loads(stream.read(length))
    assert placements and {n['extras']['key'] for n in model['nodes']} == set(placements)
temp.replace(output)
print(f"Verified {len(placements)} placements, {len(model.get('images',[]))} images, {total} bytes")

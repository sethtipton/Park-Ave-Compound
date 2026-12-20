"""In-memory presentation pass for 8113_V1. Imported HOVER faces have one material."""
import bpy, bmesh, uuid, math
from mathutils import Matrix

def prepare(scene):
    objects={o.name:o for o in scene.objects if o.type=='MESH' and o.name.startswith('obj')}
    assert set(objects)=={'obj'+str(i) for i in range(1,476)}, 'Expected original 8113_V1 surface set'
    # Flatten the importer orientation. HOVER p.5 gives 87 ft 6 in across 139.5 scene units.
    scale=87.5*.3048/139.5
    transform=(Matrix.Scale(scale,4) @ Matrix.Translation((9.7,10,-.45)) @
               Matrix.Rotation(math.radians(180-20.65),4,'Z') @ Matrix.Rotation(-math.pi/2,4,'X'))
    def finish(label,rgb):
        mat=bpy.data.materials.new('Ferguson | '+label)
        mat.diffuse_color=(*rgb,1)
        mat.roughness=.8
        return mat
    siding=finish('Warm ivory',(.79,.73,.61))
    trim=finish('Trim',(.97,.93,.83))
    roof=finish('Slate',(.062,.082,.102))
    glass=finish('Window glass',(.09,.16,.23))
    oak=finish('Door',(.36,.14,.047))
    garage=finish('Garage',(.58,.55,.49))
    brick=finish('Brick',(.28,.095,.05))
    # These source surfaces are perimeter rings with empty openings. Use only
    # their own inner boundary vertices to shade the center in the derivative.
    def panel(mesh,material):
        bm=bmesh.new()
        bm.from_mesh(mesh)
        rims=[e for e in bm.edges if e.is_boundary]
        faces=bmesh.ops.holes_fill(bm,edges=rims,sides=0)['faces']
        if len(faces)!=2:raise ValueError('Unexpected trim topology on '+mesh.name)
        inner,outer=sorted(faces,key=lambda f:f.calc_area())
        bm.faces.remove(outer)
        mesh.materials.append(material)
        inner.material_index=1
        bm.to_mesh(mesh)
        bm.free()
    for label,o in objects.items():
        i=int(label[3:])
        o['twin_id']=str(uuid.uuid5(uuid.NAMESPACE_URL,'ferguson/8113_V1/'+label))
        mesh=o.data
        mesh.transform(transform @ o.matrix_world)
        o.matrix_world=Matrix.Identity(4)
        mesh.update()
        mat=siding
        if i>=64 and i<434:mat=trim
        if i in (15,64,65,66,67,68,69,70,72,74,77,79,80,81,84,86,103,114,143,174,470,471):mat=roof
        if i in (154,187,199) or 460<=i<=464:mat=brick
        if len(mesh.polygons)==8 and len(mesh.vertices)==8 and i<434:mat=trim
        mesh.materials.clear()
        mesh.materials.append(mat)
        if (100<=i<434 or i==473) and len(mesh.polygons)==8 and len(mesh.vertices)==8:
            panel(mesh,oak if i in (109,111) else glass)
        if i in (76,92):panel(mesh,garage if i==76 else oak)
        if i==51:panel(mesh,glass)
    scene.objects['Cube'].hide_render=True
    # Plain shadow receiver at the garage threshold, not surveyed terrain.
    mesh=bpy.data.meshes.new('Ferguson | Presentation ground')
    mesh.from_pydata([(-275,-275,0),(275,-275,0),(275,275,0),(-275,275,0)],[],[(0,1,2,3)])
    mesh.materials.append(finish('Meadow',(.19,.275,.137)))
    ground=bpy.data.objects.new('Ferguson | Presentation ground',mesh)
    scene.collection.children[0].objects.link(ground)
    ground['twin_id']=str(uuid.uuid5(uuid.NAMESPACE_URL,'ferguson/presentation-ground'))
    bpy.context.view_layer.update()

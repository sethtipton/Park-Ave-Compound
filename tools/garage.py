"""Build filtered garage finishes on the disposable Park export only."""
import bpy
import numpy as np
from mathutils import Matrix,Vector

def finish(placements):
    by_id={o.get('twin_id'):o for o in bpy.data.objects}
    objects={key:by_id[key] for key in placements if key in by_id}
    def matching(prefix):
        return [key for key,o in objects.items() if o.name.startswith(prefix)]
    if not matching('441 | Cedar door board '):
        return
    def corners(key):
        mesh,world,_=placements[key]
        return [world@v.co for v in mesh.vertices]
    def texture(name,pixels,rough):
        h,w,_=pixels.shape
        image=bpy.data.images.new(name,width=w,height=h,alpha=False)
        # Non-float generated images store sRGB texels.
        pixels[:,:,:3]=np.where(pixels[:,:,:3]<=.0031308,pixels[:,:,:3]*12.92,1.055*pixels[:,:,:3]**(1/2.4)-.055)
        image.pixels.foreach_set(pixels.ravel())
        image.update()
        image.pack()
        mat=bpy.data.materials.new(name)
        mat.use_nodes=True
        nodes=mat.node_tree.nodes
        node=nodes.new('ShaderNodeTexImage')
        node.image=image
        bsdf=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
        bsdf.inputs['Roughness'].default_value=rough
        mat.node_tree.links.new(node.outputs['Color'],bsdf.inputs['Base Color'])
        return mat
    def uv(mesh,coords):
        layer=mesh.uv_layers.active or mesh.uv_layers.new()
        for loop in mesh.loops:layer.data[loop.index].uv=coords[loop.vertex_index]
    # Project the 108 cells of the first source module into panel space.
    # All seven copies use the same pitch, UVs and mip chain.
    for prefix,row in [('447 | PV upper ','447 | Solid row'),('447 | PV eave ','447 | Glass row')]:
        cells,=matching(row)
        modules=sorted(matching(prefix),key=lambda k:objects[k].name)
        assert len(modules)==7
        def project(p):return (p.y,p.x*.64278761+p.z*.76604444)
        def coords(module):
            pts=np.array([project(v) for v in corners(module)])
            return pts.min(0),np.ptp(pts,axis=0)
        origin,size=coords(modules[0])
        pixels=np.ones((512,1024,4),np.float32)
        pixels[:,:,:3]=[.13,.22,.29] if 'eave' in prefix else [.07,.115,.16]
        color=objects[cells].active_material.diffuse_color[:3]
        pts=np.array([project(p) for p in corners(cells)[:864]]).reshape(108,8,2)
        for part in pts:
            x,y=np.rint((part.min(0)-origin)/size*[1024,512]).astype(int)
            X,Y=np.rint((part.max(0)-origin)/size*[1024,512]).astype(int)
            assert 0<=x<X<=1024 and 0<=y<Y<=512
            pixels[y:Y,x:X,:3]=color
        mat=texture(prefix+'filtered cells',pixels,.43)
        for key in modules:
            mesh=placements[key][0]
            start,extent=coords(key)
            uv(mesh,[(np.array(project(p))-start)/extent for p in corners(key)])
            mesh.materials.clear()
            mesh.materials.append(mat)
        del placements[cells]
    # Merge only the thin board facing. Backing, hardware and windows remain.
    for prefix in ['447 | Cedar board ','441 | Cedar door board ','441 | Rear cedar course ']:
        groups={}
        for key in matching(prefix):
            pts=corners(key)
            groups.setdefault(round(min(v.x for v in pts),2),[]).append(key)
        for boards in groups.values():
            assert len(boards)==12
            pts=[p for key in boards for p in corners(key)]
            rear='Rear' in prefix
            x=(max if rear else min)(p.x for p in pts)
            y,Y=min(p.y for p in pts),max(p.y for p in pts)
            z,Z=min(p.z for p in pts),max(p.z for p in pts)
            pixels=np.ones((1024,8,4),np.float32)
            pixels[:,:,:3]=[.066,.031,.012]
            for key in boards:
                zs=[p.z for p in corners(key)]
                lo,hi=[round((n-z)*1024/(Z-z)) for n in (min(zs),max(zs))]
                pixels[lo:hi,:,:3]=objects[key].active_material.diffuse_color[:3]
            mat=texture(prefix+'filtered planks',pixels,.63)
            mesh=bpy.data.meshes.new(prefix+'facing')
            mesh.from_pydata([(x,y,z),(x,Y,z),(x,Y,Z),(x,y,Z)],[],[(0,1,2,3) if rear else (3,2,1,0)])
            mesh.update()
            mesh.materials.append(mat)
            uv(mesh,[(0,0),(1,0),(1,1),(0,1)])
            for key in boards:del placements[key]
            placements[boards[0]]=(mesh,Matrix.Identity(4),boards[0])
    print('Garage: 14 filtered solar panels and four cedar door faces')

"""Offline proximity shading for Ferguson. Grid axes follow Blender X, Y, Z."""
import base64,gzip
import numpy as np

def contact_field(placements):
    # The high-detail volume spans the house, deck, planting and drive.
    shape=np.array([320,240,104])
    origin=np.array([-17.6,-14.,-3.3])
    step=.11
    field=np.zeros(tuple(shape[::-1]),dtype='f')
    def stamp(points):
        p=points.astype('i')
        p=p[((p>=0)&(p<shape)).all(axis=1)]
        field[p[:,2],p[:,1],p[:,0]]=1
    def raster(t):
        # Four-way subdivision in batches. Stop sampling once the spacing is
        # less than a voxel. Clip long faces to the volume at each level.
        while len(t):
            keep=((t.max(axis=1)>=0)&(t.min(axis=1)<shape)).all(axis=1)
            t=t[keep]
            if not len(t):return
            stamp(t.mean(axis=1))
            t=t[np.max(np.ptp(t,axis=1),axis=1)>1.12]
            if not len(t):return
            if len(t)>25000:
                for i in range(0,len(t),25000):raster(t[i:i+25000])
                return
            a,b,c=t.transpose(1,0,2)
            u,v,w=(a+b)*.5,(b+c)*.5,(c+a)*.5
            t=np.concatenate([np.stack(q,axis=1) for q in [(a,u,w),(u,b,v),(w,v,c),(u,v,w)]])
    for key,(me,transform,_) in placements.items():
        if '/' in key or 'Pond |' in me.name:continue
        v=np.empty(len(me.vertices)*3,'f')
        me.vertices.foreach_get('co',v)
        m=np.array(transform)
        v=((np.einsum("ij,kj->ki",m[:3,:3],v.reshape(-1,3))+m[:3,3]-origin)/step).astype('f')
        if (v.min(axis=0)>=shape).any() or (v.max(axis=0)<0).any():continue
        tri=np.empty(len(me.loop_triangles)*3,'i')
        me.loop_triangles.foreach_get('vertices',tri)
        raster(v[tri.reshape(-1,3)])
    # Two scales of nearby geometry. Sampling a short distance off the
    # receiving surface in the shader keeps flat walls from shading themselves.
    def blur(data,r):
        for axis in range(3):
            v=np.moveaxis(data,axis,0)
            cs=np.pad(v,((r+1,r),(0,0),(0,0))).cumsum(axis=0)
            data=np.moveaxis((cs[2*r+1:]-cs[:-2*r-1])/(2*r+1),0,axis)
        return data
    small=blur(blur(field,1),1)
    broad=blur(blur(small,3),3)
    density=np.clip(small*.63+broad*.94,0,1)
    packed=gzip.compress((density*255).astype('B').tobytes(),compresslevel=4,mtime=0)
    return dict(trees=canopy(placements),size=shape.tolist(),origin=origin.tolist(),step=step,
                density=base64.b64encode(packed).decode('ascii'))

def canopy(placements):
    """Cylindrical tree coverage viewed from the house, for the window shader."""
    w,h=1024,256
    screen=np.zeros((h,w),np.float32)
    for key,(me,transform,_) in placements.items():
        if '/' not in key:continue
        m=np.array(transform)
        if np.linalg.norm(m[:2,3])<10:continue
        xyz=np.empty(3*len(me.vertices),'f')
        me.vertices.foreach_get('co',xyz)
        x,y,z=(np.einsum("ij,kj->ki",m[:3,:3],xyz.reshape(-1,3))+m[:3,3]).T
        u=((np.arctan2(-y,x)/(2*np.pi)+.5)*w).astype(int)%w
        v=((.25+(z-2)/np.maximum(1,np.hypot(x,y)))*h).astype(int)
        ok=(v>=0)&(v<h)
        np.add.at(screen,(v[ok],u[ok]),1.)
    screen=np.minimum(screen,3.)
    for axis in (0,1):
        screen=.5*screen+.25*(np.roll(screen,1,axis)+np.roll(screen,-1,axis))
    return base64.b64encode((255*(1-np.exp(-screen*1.86))).astype('B').tobytes()).decode('ascii')

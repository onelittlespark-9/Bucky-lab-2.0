#!/usr/bin/env python3
"""Acquire s1397 masks and pack a single-source chest candidate (CC BY 4.0).
Body envelope and fat are HU-derived, not independently annotated skin/fat.
Output is a review candidate; never silently replace the production atlas.
"""
from pathlib import Path
import argparse, hashlib, json, struct
import numpy as np
from scipy import ndimage as ndi
from skimage.measure import marching_cubes
from pyvista import examples

def largest(a):
    lab,n=ndi.label(a)
    if not n: raise ValueError("Empty component")
    counts=np.bincount(lab.ravel());counts[0]=0
    return lab==counts.argmax()

def main():
    ap=argparse.ArgumentParser();ap.add_argument("--out",type=Path,required=True);a=ap.parse_args()
    ds=examples.download_whole_body_ct_male(high_resolution=False)
    ct=ds["ct"];seg=ds["segmentations"]
    dims=np.asarray(ct.dimensions,dtype=int);spacing=np.asarray(ct.spacing);origin=np.asarray(ct.origin)
    direction=np.asarray(ct.direction_matrix)
    if not np.allclose(direction,np.eye(3),atol=1e-6):raise ValueError("Unexpected source direction; review coordinate registration")
    shape=tuple(dims[::-1]);hu=np.asarray(ct.active_scalars).reshape(shape)
    if hu.size!=np.prod(dims) or not np.isfinite(hu).all():raise ValueError("Invalid CT data")
    def mask(name):
        im=seg[name]
        if im is None:raise ValueError("Missing source label "+name)
        if not np.allclose(im.spacing,spacing,atol=1e-5) or not np.allclose(im.direction_matrix,direction,atol=1e-6):
            raise ValueError("Incompatible mask grid: "+name)
        offset=(np.asarray(im.origin)-origin)/spacing;idx=np.rint(offset).astype(int)
        if not np.allclose(offset,idx,atol=1e-4):raise ValueError("Noninteger mask registration "+name)
        sd=np.asarray(im.dimensions,dtype=int)
        if np.any(idx<0) or np.any(idx+sd>dims):raise ValueError("Mask outside source "+name)
        values=np.asarray(im.active_scalars).reshape(tuple(sd[::-1]))
        if not np.isin(values,[0,1]).all():raise ValueError("Expected binary mask "+name)
        full=np.zeros(shape,dtype=bool);x,y,z=idx;X,Y,Z=idx+sd
        full[z:Z,y:Y,x:X]=values.astype(bool)
        return full
    lung_names=[["lung_upper_lobe_left","lung_lower_lobe_left"],["lung_upper_lobe_right","lung_middle_lobe_right","lung_lower_lobe_right"]]
    left,right=[np.logical_or.reduce([mask(n) for n in group]) for group in lung_names]
    heart=mask("heart");spine=mask("vertebrae_T6")
    def centre(m):
        if not m.any():raise ValueError("Empty registration landmark")
        return np.asarray(ndi.center_of_mass(m))[::-1]
    # Establish axis signs from labelled anatomy rather than guessing VTK conventions.
    sx=np.sign(centre(left)[0]-centre(right)[0])
    sz=np.sign(centre(mask("lung_upper_lobe_left"))[2]-centre(mask("lung_lower_lobe_left"))[2])
    sy=np.sign(centre(heart)[1]-centre(spine)[1])
    if min(abs(sx),abs(sy),abs(sz))!=1:raise ValueError("Ambiguous anatomical orientation")
    union=left|right;zlo,ylo,xlo=np.min(np.argwhere(union),axis=0);zhi,yhi,xhi=np.max(np.argwhere(union),axis=0)
    centre_xyz=np.array([(xlo+xhi)/2,(ylo+yhi)/2,(zlo+zhi)/2])
    margin=int(np.ceil(55/spacing[2]));lo=max(0,int(zlo)-margin);hi=min(shape[0],int(zhi)+margin+1)
    sl=np.s_[lo:hi,:,:];raw=hu[sl]
    # Threshold-based outer body contour, exclude detached table and fill enclosed air.
    body=largest(raw>-350)
    body=np.stack([ndi.binary_fill_holes(ndi.binary_closing(s,iterations=2)) for s in body])
    if body[(left|right|heart)[sl]].mean()<=.94:raise ValueError("Body envelope does not contain source organs")
    records=[];triangles=[];names=[];materials=[]
    def emit(name,material,m,provenance,step=1):
        m=np.asarray(m,dtype=bool)
        if m.shape!=raw.shape or m.sum()<8:
            raise ValueError("Missing or too small region: "+name)
        # Keep closed surfaces even when coarse marching-cubes steps are used.
        padded=np.pad(m,[(step,step+(-(n+2*step-1))%step) for n in m.shape])
        verts,faces,_,_=marching_cubes(padded,.5,step_size=step,allow_degenerate=False)
        # Convert array z,y,x to physical x, superior y, anterior z.
        xyz=(verts[:,::-1]-step+np.array([0,0,lo])-centre_xyz)*spacing
        coords=xyz[:,[0,2,1]]*np.array([sx,sz,sy])
        if sx*sz*sy<0:faces=faces[:,::-1]
        layer=len(names);points=coords[faces].astype("<f4")
        arr=np.empty(len(points),dtype=[("layer","<u4"),("points","<f4",(9,))])
        arr["layer"]=layer;arr["points"]=points.reshape(-1,9)
        names.append(name);materials.append(material);triangles.append(arr)
        records.append(dict(name=name,material=material,provenance=provenance,voxels=int(m.sum()),triangles=len(faces),mask_sha256=hashlib.sha256(np.packbits(m).tobytes()).hexdigest()))
    bone_names=[n for n in seg.keys() if n.startswith(("rib_left_","rib_right_","vertebrae_T"))]+["sternum","clavicula_left","clavicula_right","scapula_left","scapula_right","humerus_left","humerus_right"]
    # Partition the source grid before triangulation. Avoid subtracting
    # superimposed organs from a lung ray merely because their projected bounds overlap.
    occupied=np.zeros(raw.shape,dtype=bool)
    for n in bone_names:
        m=mask(n)[sl]&body&~occupied
        if m.sum()>=8:
            emit(n,"bone",m,"TotalSegmentator source label, clipped to body and disjoint bone partition")
            occupied|=m
    bone_count=len(names)
    if bone_count<20:raise ValueError("Insufficient thoracic bone labels")
    emit("skin","envelope",body,"CT HU-derived body envelope (not a skin annotation)")
    for source,material,key in [("heart","soft","heart"),("trachea","airway","trachea"),("pulmonary_vein","soft","pulmonary_vessels"),("costal_cartilages","soft","costal_cartilages"),("aorta","soft","aorta")]:
        tissue=mask(source)[sl]&body&~occupied
        emit(key,material,tissue,"TotalSegmentator source label, disjoint material partition")
        occupied|=tissue
    lung_left=left[sl]&body&~occupied
    occupied|=lung_left
    lung_right=right[sl]&body&~occupied
    occupied|=lung_right
    emit("lung_l","lung",lung_left,"source left lung lobes, excluding separately labelled materials")
    emit("lung_r","lung",lung_right,"source right lung lobes, excluding separately labelled materials")
    fat=(raw>=-190)&(raw<=-30)&body&~occupied
    emit("ct_hu_fat","soft",fat,"CT HU threshold -190 to -30 outside labelled materials; not independently annotated",2)
    # Lung density subclasses replace a portion of the aerated-lung path.
    lung_tissue=lung_left|lung_right
    for name,low,high,density in [("ct_lung_intermediate",-750,-550,.35),("ct_lung_dense",-550,3072,.70)]:
        tissue=lung_tissue&(raw>=low)&(raw<high)
        if tissue.sum()<8:raise ValueError("Insufficient scan-derived lung density class "+name)
        emit(name,"soft",tissue,f"Source CT HU interval [{low},{high}), within registered lung masks; approximate relative density {density}; not a vessel segmentation",2)
    # Retain all source structure geometry in one frame. A 40 MiB local-review limit is
    # enforced rather than silently dropping labels or resizing the anatomy.
    count=sum(len(t) for t in triangles);size=16+40*count
    if size>40*1024*1024:raise ValueError(f"Packed candidate {size} exceeds local review limit")
    a.out.mkdir(parents=True,exist_ok=True)
    binary=struct.pack("<4I",0x32474d52,count,len(names),bone_count)+b"".join(t.tobytes() for t in triangles)
    (a.out/"chest.bin").write_bytes(binary)
    meta=dict(region="Chest",bones=names[:bone_count],muscles=names[bone_count:],materials=materials,source="TotalSegmentator s1397 via PyVista",licence="CC BY 4.0",sourceKind="registered-ct-candidate",materialPartitionVersion=1,referenceSex="male",displayY=[-350,350],sourceDOI="10.5281/zenodo.10047292",registrationStatus="automated checks only; clinical orientation and projection review required",lungDensityModel="HU-derived classes within source lung masks; partial volume and low-resolution source limitations apply",binarySha256=hashlib.sha256(binary).hexdigest(),sourceGrid=dict(dimensions=dims.tolist(),spacingMm=spacing.tolist(),originMm=origin.tolist(),centreVoxel=centre_xyz.tolist(),axisSigns=[int(sx),int(sz),int(sy)],cropZ=[lo,hi]),structures=records)
    (a.out/"chest.json").write_text(json.dumps(meta,indent=2))
    print("Acquired and packed",len(names),"structures,",count,"triangles,",size,"bytes")
if __name__=="__main__":main()

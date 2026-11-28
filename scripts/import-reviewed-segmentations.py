#!/usr/bin/env python3
"""Export reviewed masks from a single registered CT/MR scan, without atlas mixing.
Requires nibabel, numpy and scikit-image. Input manifest documents scan,
case, source, licence and each mask's label/material. Masks must already align.
Outputs physical RAS-mm surface NPZ and provenance JSON for registration review.
No clinical source is downloaded or asserted by this utility.
"""
import argparse, hashlib, json
from pathlib import Path
import numpy as np
import nibabel as nib
from skimage.measure import marching_cubes

MATERIALS = {"skin","fat","fat_pad","cartilage","ligament","tendon","air","bone","muscle","organ"}
def sha(p):
    h=hashlib.sha256()
    with open(p,"rb") as f:
        for b in iter(lambda:f.read(1024*1024),b""):h.update(b)
    return h.hexdigest()

def main():
    p=argparse.ArgumentParser()
    p.add_argument("manifest",type=Path);p.add_argument("out",type=Path)
    a=p.parse_args();m=json.loads(a.manifest.read_text());root=a.manifest.parent
    for k in ("case_id","source","licence","scan","masks"):
        if not m.get(k):raise ValueError("Missing provenance "+k)
    if m.get("redistribution_reviewed") is not True:
        raise ValueError("Source and mask redistribution rights must be reviewed")
    scan=root/m["scan"];ref=nib.load(scan)
    if len(ref.shape)!=3 or not np.isfinite(ref.affine).all() or abs(np.linalg.det(ref.affine[:3,:3]))<1e-8:
        raise ValueError("Invalid reference geometry")
    out=a.out;out.mkdir(parents=True,exist_ok=True);records=[];seen=set()
    for entry in m["masks"]:
        name=entry["name"];material=entry["material"];path=root/entry["path"]
        if not name or name in seen or not all(c.isalnum() or c in "_-" for c in name) or material not in MATERIALS:
            raise ValueError("Invalid/duplicate structure "+name)
        seen.add(name)
        obj=nib.load(path)
        if obj.shape!=ref.shape or not np.allclose(obj.affine,ref.affine,atol=1e-4,rtol=0):
            raise ValueError("Mask not registered to the reference: "+name)
        v=np.asarray(obj.dataobj)
        if not np.isfinite(v).all():raise ValueError("Nonfinite mask: "+name)
        label=entry.get("label",1)
        if not isinstance(label,int) or label<=0:raise ValueError("Invalid label")
        mask=v==label
        if not mask.any() or mask.all():raise ValueError("Empty or full-volume mask: "+name)
        clipped=any(np.take(mask,i,axis=j).any() for j in range(3) for i in (0,-1))
        verts,faces,_,_=marching_cubes(np.pad(mask,1),level=.5,allow_degenerate=False)
        verts=nib.affines.apply_affine(ref.affine,verts-1)
        if np.linalg.det(ref.affine[:3,:3])<0:faces=faces[:,::-1]
        dst=out/(name+".npz");np.savez_compressed(dst,vertices=verts.astype("float32"),faces=faces.astype("int32"))
        records.append(dict(name=name,material=material,mask_sha256=sha(path),surface_sha256=sha(dst),voxels=int(mask.sum()),triangles=len(faces),truncated=bool(clipped)))
    (out/"provenance.json").write_text(json.dumps(dict(case_id=m["case_id"],source=m["source"],licence=m["licence"],scan_sha256=sha(scan),affine=ref.affine.tolist(),shape=list(ref.shape),coordinates="RAS mm",status="registration review required",structures=records),indent=2))
if __name__=="__main__":main()

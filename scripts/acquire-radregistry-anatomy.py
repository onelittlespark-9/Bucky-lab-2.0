#!/usr/bin/env python3
"""Acquire original credited anatomy sources and register BodyParts3D to DVC.
No RadRegistry site assets, proprietary code or unlicensed content are fetched.
Outputs an experimental review candidate, never silently alters live anatomy.
"""
import hashlib,json,re,urllib.request,urllib.parse,time
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import trimesh
ROOT=Path("build/radregistry-source-review")
CONFIG=json.loads(Path("scripts/radregistry-anatomy-sources.json").read_text())
ROOT.mkdir(parents=True,exist_ok=True)
def sha(b):return hashlib.sha256(b).hexdigest()
def gitsha(b):return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def get(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"BuckyLab2 anatomy source audit"}),timeout=120) as r:
                return r.read()
        except Exception:
            if attempt==3:raise
            time.sleep(2**attempt)
def raw(src,path,media=False):
    host="https://media.githubusercontent.com/media/" if media else "https://raw.githubusercontent.com/"
    return get(host+src["repo"]+"/"+src["revision"]+"/"+urllib.parse.quote(path,safe="/"))
def verified(src,item,lfs=False):
    b=raw(src,item["path"])
    if gitsha(b)!=item["sha"]:raise ValueError("Git blob hash mismatch "+item["path"])
    if lfs:
        p=b.decode("ascii")
        match=re.search(r"oid sha256:([0-9a-f]{64})\nsize (\d+)",p)
        if not match:raise ValueError("Expected LFS pointer "+item["path"])
        b=raw(src,item["path"],True)
        if sha(b)!=match[1] or len(b)!=int(match[2]):raise ValueError("LFS payload mismatch "+item["path"])
    return b
records=[]
for item in CONFIG["skin"]["files"]:
    b=verified(CONFIG["skin"],item)
    dst=ROOT/"makehuman"/Path(item["path"]).name;dst.parent.mkdir(exist_ok=True);dst.write_bytes(b)
    records.append(dict(source="MakeHuman",path=item["path"],sha256=sha(b),bytes=len(b),licence=CONFIG["skin"]["licence"],status="acquired, not fitted"))
src=CONFIG["organs"]
meshes={}
with ThreadPoolExecutor(max_workers=10) as pool:
    acquired=list(pool.map(lambda item:verified(src,item,True),src["files"]))
for item,b in zip(src["files"],acquired):
    dst=ROOT/"bodyparts3d"/Path(item["path"]).name;dst.parent.mkdir(exist_ok=True);dst.write_bytes(b)
    mesh=trimesh.load(dst,force="mesh",process=False)
    if len(mesh.faces)<4 or not np.isfinite(mesh.vertices).all():raise ValueError("Invalid anatomical mesh "+str(dst))
    name=dst.stem.split("_",3)[-1]
    meshes[dst.name]=(name,mesh)
    records.append(dict(source="BodyParts3D 4.3",path=item["path"],sha256=sha(b),bytes=len(b),faces=len(mesh.faces),bounds=mesh.bounds.tolist(),licence=src["licence"]))
    print("Verified",dst.name,len(mesh.faces),flush=True)
# Use homologous bony landmarks, not independent organ-by-organ scaling.
# Fit an orientation/scale/translation between the original BP3D world and
# the DVC skeletal world; held-out rib pairs test registration error.
index_bytes=raw(CONFIG["skeleton"],"index.json")
if gitsha(index_bytes)!="0dd567ae92268daa59fb232b07467de93e9011d4":raise ValueError("DVC index integrity failure")
(ROOT/"dvc-index.json").write_bytes(index_bytes)
index=json.loads(index_bytes)["nodes"]
pairs=[]
for filename,(name,mesh) in meshes.items():
    m=re.fullmatch(r"(Left|Right) (fifth|sixth|seventh|eighth|ninth|tenth) rib",name)
    if m:
        side="l" if m[1]=="Left" else "r";node="ta2-x-"+m[2]+"-rib."+side
        box=np.asarray(index[node]["box"]).reshape(2,3)*1000
        pairs.append((name,mesh.bounds.mean(axis=0),box.mean(axis=0)))
if len(pairs)!=12:raise ValueError("Incomplete common skeletal landmarks")
fit=[p for p in pairs if "eighth" not in p[0] and "sixth" not in p[0]]
hold=[p for p in pairs if p not in [] and ("eighth" in p[0] or "sixth" in p[0])]
a=np.asarray([p[1] for p in fit]);b=np.asarray([p[2] for p in fit]);ac=a-a.mean(0);bc=b-b.mean(0)
u,s,vh=np.linalg.svd(ac.T@bc);rotation=u@vh
scale=s.sum()/np.sum(ac*ac);offset=b.mean(0)-scale*a.mean(0)@rotation
transform=lambda v:scale*v@rotation+offset
errors={p[0]:float(np.linalg.norm(transform(p[1])-p[2])) for p in pairs}
heldout_rms=float(np.sqrt(np.mean([errors[p[0]]**2 for p in hold])))
fit_rms=float(np.sqrt(np.mean([errors[p[0]]**2 for p in fit])))
report=dict(status="review only",credits=CONFIG["credits"],sources=CONFIG,registration=dict(method="common rib bounding-box centres; one global similarity transform; four held-out rib landmarks",scale=scale,rotation=rotation.tolist(),translationMm=offset.tolist(),determinant=float(np.linalg.det(rotation)),fitRmsMm=fit_rms,heldOutRmsMm=heldout_rms,errorsMm=errors,thresholdMm=20,passed=heldout_rms<=20 and fit_rms<=20),assets=records,limitations=["Original MakeHuman surface and rig are acquired, not fitted or articulated.","BP3D organ meshes are not RadRegistry's exact downstream modified assets.","No anatomical overlap, watertightness or clinical projection validation has yet been completed."])
(ROOT/"provenance.json").write_text(json.dumps(report,indent=2))
print("Registration",json.dumps(report["registration"]),flush=True)
if not report["registration"]["passed"]:raise ValueError("Held-out skeletal registration failed; no registered organs exported")
out=ROOT/"registered-organs";out.mkdir(exist_ok=True)
for filename,(name,mesh) in meshes.items():
    if re.fullmatch(r"(Left|Right) .* rib",name) or "thoracic vertebra" in name:continue
    vertices=transform(np.asarray(mesh.vertices))
    faces=np.asarray(mesh.faces)
    if np.linalg.det(rotation)<0:faces=faces[:,::-1]
    np.savez_compressed(out/(Path(filename).stem+".npz"),vertices=vertices.astype("float32"),faces=faces.astype("int32"))
print("Exported registered organ review surfaces; no clinical acceptance claimed.",flush=True)

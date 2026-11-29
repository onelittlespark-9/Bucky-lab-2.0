"""Initial rest-pose fitting of original MakeHuman body and skin weights to DVC.
Approximate bony joint landmarks, not a clinically validated skin fit.
The fitted surface is a separate review artifact and not used for attenuation.
"""
from pathlib import Path
import json, numpy as np
import trimesh
root=Path("build/radregistry-source-review")
folder=root/"makehuman"
rig=json.loads((folder/"default.mhskel").read_text())
weights=json.loads((folder/"default_weights.mhw").read_text())["weights"]
index=json.loads((root/"dvc-index.json").read_text())
nodes=index["nodes"];landmarks=index["landmarks"]
vertices=[];faces=[];group=""
for line in (folder/"base.obj").read_text().splitlines():
    parts=line.split()
    if not parts:continue
    if parts[0]=="v":vertices.append(list(map(float,parts[1:4])))
    if parts[0]=="g":group=parts[1]
    if parts[0]=="f" and group=="body":
        ids=[int(x.split("/")[0])-1 for x in parts[1:]]
        faces.extend([[ids[0],ids[i],ids[i+1]] for i in range(1,len(ids)-1)])
v=np.asarray(vertices,dtype=float);f=np.asarray(faces)
def point(b,end="head"):
    return v[rig["joints"][rig["bones"][b][end]]].mean(0)
def centre(id):return np.asarray(nodes[id]["c"])*1000
def bound(id,upper):
    b=np.asarray(nodes[id]["box"]).reshape(2,3)*1000
    return np.array([b[:,0].mean(),b[int(upper),1],b[:,2].mean()])
def reflect(p,side):
    return p*np.array([1 if side=="L" else -1,1,1])
# Approximate joint centres from independently identified source skeletal landmarks.
def target(side):
    suffix=side.lower()
    shoulder=reflect(np.mean([landmarks[str(i)]["p"] for i in [1181,1184,1185,1186,1187,1188]],axis=0)*1000,side)
    elbow=reflect(np.mean([landmarks[str(i)]["p"] for i in [1207,1209]],axis=0)*1000,side)
    wrist=np.mean([centre("ta2-"+i+"."+suffix) for i in ["1250","1252","1255"]],axis=0)
    hip=bound("ta2-1360."+suffix,True);hip[1]-=18;hip[0]*=.8
    knee=(bound("ta2-1360."+suffix,False)+bound("ta2-1397."+suffix,True))/2
    ankle=centre("ta2-1448."+suffix)
    return [shoulder,elbow,wrist,hip,knee,ankle]
def original(side):
    return [point(n+"."+side) for n in ["upperarm01","lowerarm01","wrist","upperleg01","lowerleg01","foot"]]
a=np.array([original(side) for side in ["L","R"]]);b=np.array([target(side) for side in ["L","R"]])
scale=np.mean(np.abs(b[:,0,0]))/np.mean(np.abs(a[:,0,0]))
vertical=(b[:,0,1].mean()-b[:,3,1].mean())/(a[:,0,1].mean()-a[:,3,1].mean())
torso_scale=np.array([scale,vertical,vertical]);offset=b[:,0].mean(0)-a[:,0].mean(0)*torso_scale
def torso(p):return p*torso_scale+offset
def segment(p,q,r,s):
    d=q-p;e=s-r;nd=np.linalg.norm(d);ne=np.linalg.norm(e);u=d/nd;w=e/ne
    k=np.cross(u,w);c=np.dot(u,w)
    if c<-.9999:raise ValueError("Ambiguous segment twist")
    K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]])
    R=np.eye(3)+K+K@K/(1+c)
    # Scale along long axis; use global torso scale in cross-section.
    stretch=vertical*np.eye(3)+(ne/nd-vertical)*np.outer(u,u)
    return R@stretch,r-R@stretch@p
transforms={}
for i,side in enumerate(["L","R"]):
    aa=a[i];bb=b[i]
    upper=segment(aa[0],aa[1],bb[0],bb[1]);lower=segment(aa[1],aa[2],bb[1],bb[2])
    thigh=segment(aa[3],aa[4],bb[3],bb[4]);shin=segment(aa[4],aa[5],bb[4],bb[5])
    for key in rig["bones"]:
        if not key.endswith("."+side):continue
        stem=key.split(".")[0]
        if stem.startswith("upperarm"):transforms[key]=upper
        elif stem.startswith(("lowerarm","wrist","finger","metacarpal")):transforms[key]=lower
        elif stem.startswith("upperleg"):transforms[key]=thigh
        elif stem.startswith(("lowerleg","foot","toe")):transforms[key]=shin
total=np.zeros(len(v));fitted=np.zeros_like(v)
for key,entries in weights.items():
    ix=np.asarray([row[0] for row in entries],dtype=int);w=np.asarray([row[1] for row in entries])
    if key in transforms:
        M,t=transforms[key];mapped=v[ix]@M.T+t
    else:mapped=torso(v[ix])
    np.add.at(total,ix,w);np.add.at(fitted,ix,mapped*w[:,None])
used=np.unique(f)
assert np.all(total[used]>0), "Unweighted body vertex"
fitted[used]/=total[used,None]
fitted[total==0]=torso(v[total==0])
assert np.isfinite(fitted).all()
# Only body geometry: helper mesh faces are excluded. Preserve original indices
# and weights for a future shared deformation implementation.
out=root/"makehuman-fit";out.mkdir(exist_ok=True)
np.savez_compressed(out/"rest-body.npz",vertices=fitted.astype("float32"),faces=f.astype("int32"),originalVertices=v.astype("float32"))
skin=trimesh.Trimesh(fitted,f,process=True)
skin.export(out/"rest-body.obj")
err_before=float(np.sqrt(np.mean(np.sum((torso(a)-b)**2,axis=2))))
report=dict(status="initial weighted rest-pose fit; not approved for attenuation",bodyVertices=int(len(used)),triangles=int(len(f)),sourceRigBones=len(rig["bones"]),weightedBodyVertices=int(np.count_nonzero(total[used])),limbSegmentTransforms=len(transforms),initialTorsoOnlyJointRmsMm=err_before,targetJointsMm=b.tolist(),boundsMm=skin.bounds.tolist(),watertight=bool(skin.is_watertight),limitations=["Joint centres are approximate, derived from skeletal bounds and selected landmarks.","No twist, collision, skin containment or articulation validation.","Fitted body is not used in radiography until common deformation and closed surface qualification pass."])
(out/"fit-report.json").write_text(json.dumps(report,indent=2))
print("MakeHuman weighted rest fit",json.dumps(report))

"""Pack registered source surfaces without individually scaling organs.
Use the original BP3D outer skin for the first chest review. MakeHuman is
separate until its skin and rig have been fitted to the DVC skeletal frame.
"""
from pathlib import Path
import json, numpy as np, trimesh
root=Path("build/radregistry-source-review")
provenance=json.loads((root/"provenance.json").read_text())
assert provenance["registration"]["passed"]
out=root/"chest-tissues";out.mkdir(exist_ok=True)
groups={"skin":[],"lung_l":[],"lung_r":[],"heart":[],"diaphragm":[],"trachea":[],"bronchi":[],"aorta":[],"pulmonary_vessels":[],"pulmonary_segmental_arteries":[],"pulmonary_segmental_veins":[]}
for path in sorted((root/"registered-organs").glob("*.npz")):
    name=path.stem.split("_",3)[-1]
    data=np.load(path)
    mesh=trimesh.Trimesh(data["vertices"],data["faces"],process=True)
    if name=="Skin":key="skin"
    elif name.startswith("Parenchyma of "):key="lung_l" if mesh.bounds.mean(axis=0)[0]>0 else "lung_r"
    elif name.startswith(("Wall of ","Cavity of ")):key="heart"
    elif name=="Diaphragm":key="diaphragm"
    elif name=="Trachea":key="trachea"
    elif "main bronchus" in name:key="bronchi"
    elif "aorta" in name:key="aorta"
    elif "pulmonary" in name:key="pulmonary_vessels"
    elif any(term in name.lower() for term in ("segmental artery","lingular artery")):key="pulmonary_segmental_arteries"
    elif any(term in name.lower() for term in ("segmental vein","lingular vein")):key="pulmonary_segmental_veins"
    else:continue
    # Signed crossing integration requires consistently oriented closed volumes.
    # Repair only small holes supported by the library; omit unresolved open
    # vascular pieces rather than treating an unbounded ray as blood thickness.
    if key.startswith("pulmonary_"):
        trimesh.repair.fill_holes(mesh)
        trimesh.repair.fix_normals(mesh,multibody=True)
        if not mesh.is_watertight or not mesh.is_volume:
            print("Excluded non-volume vascular source",path.name,flush=True)
            continue
    groups[key].append((name,mesh))
assert len(groups["lung_l"])>=8 and len(groups["lung_r"])>=8
assert all(groups.values()), "Required tissue group missing"
for key in ("pulmonary_segmental_arteries","pulmonary_segmental_veins"):
    # Require actual source geometry from both sides, not just hilar trunks.
    assert len(groups[key])>=12,key+" insufficient qualified source segments"
    assert sum(m.bounds.mean(axis=0)[0]>10 for _,m in groups[key])>=4,key+" left branches missing"
    assert sum(m.bounds.mean(axis=0)[0]<-10 for _,m in groups[key])>=4,key+" right branches missing"
records=[]
skin=groups["skin"][0][1]
assert skin.is_watertight, "Source skin surface is not closed"
for key,meshes in groups.items():
    raw=np.concatenate([m.vertices[m.faces] for _,m in meshes]).astype("<f4")
    assert np.isfinite(raw).all()
    bounds=np.stack([raw.reshape(-1,3).min(0),raw.reshape(-1,3).max(0)])
    if key!="skin":
        assert np.all(bounds[0]>=skin.bounds[0]-1) and np.all(bounds[1]<=skin.bounds[1]+1),key+" outside skin bounds"
    if key.startswith("lung_"):
        assert (bounds[0,0]>-10 if key=="lung_l" else bounds[1,0]<10),key+" incorrect laterality"
    (out/(key+".f32")).write_bytes(raw.tobytes())
    records.append(dict(name=key,triangles=len(raw),bounds=bounds.tolist(),sourceParts=[dict(name=n,watertight=bool(m.is_watertight),triangles=len(m.faces)) for n,m in meshes]))
(out/"tissues.json").write_text(json.dumps(records,indent=2))
print("Prepared registered chest tissue groups",[(r["name"],r["triangles"]) for r in records])

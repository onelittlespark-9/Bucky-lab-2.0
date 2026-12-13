"""Offline, same-source rigid-girdle clearance screen. No runtime pose."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree
from vtkmodules.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray
from vtkmodules.vtkCommonCore import reference, vtkPoints
from vtkmodules.vtkCommonDataModel import vtkCellArray, vtkPolyData, vtkStaticCellLocator
from vtkmodules.vtkCommonTransforms import vtkTransform
from vtkmodules.vtkFiltersModeling import vtkCollisionDetectionFilter

CHEST = Path("public/anatomy/radregistry-chest")
SOURCE = Path("public/anatomy/radregistry-source/index.json")
W,H,SID = 350,430,1800.
SIDES = ("l","r")
ORIGIN = np.array([0.,1290.,0.])
SOURCE_REV = "ac52bab01f467660d90e9d846398cba278dae59f"
INDEX_SHA = "0dd567ae92268daa59fb232b07467de93e9011d4"


def load():
    meta = json.loads((CHEST/"chest.json").read_text())
    compressed = (CHEST/"chest.meshpack.bin").read_bytes()
    if hashlib.sha256(compressed).hexdigest() != meta["transportSha256"]:
        raise ValueError("Packed asset transport SHA mismatch")
    raw = gzip.decompress(compressed)
    if hashlib.sha256(raw).hexdigest() != meta["binarySha256"]:
        raise ValueError("Packed asset SHA mismatch")
    magic,count,layers,bone_count = np.frombuffer(raw,dtype="<u4",count=4)
    names = meta["bones"]+meta["muscles"]
    if (magic,layers,bone_count, count*40+16)!=(0x32474d52,len(names),len(meta["bones"]),len(raw)):
        raise ValueError("Unexpected chest pack layout")
    records = np.frombuffer(raw[16:], dtype=[("layer","<u4"),("points","<f4",(3,3))])
    by_layer = {n: records["points"][records["layer"]==i].astype("float64") for i,n in enumerate(names)}
    index = SOURCE.read_bytes()
    if hashlib.sha1(f"blob {len(index)}\0".encode()+index).hexdigest()!=INDEX_SHA:
        raise ValueError("Anatomical landmark index SHA mismatch")
    return by_layer,json.loads(index)["landmarks"],meta["binarySha256"]


def yaw(deg):
    r = np.deg2rad(deg)
    c,s = np.cos(r),np.sin(r)
    return np.array([[c,0,-s],[0,1,0],[s,0,c]])


def tilt(deg):
    r = np.deg2rad(deg)
    c,s = np.cos(r),np.sin(r)
    return np.array([[1,0,0],[0,c,-s],[0,s,c]])


def anchors(g, landmarks, side):
    # The published atlas records ipsilateral joint endpoints on the left.
    # Snap each point to its side's actual native surface; for the right use
    # the mirrored starting estimate, not reflected left geometry.
    def closest(key, bone):
        data=landmarks[key]
        if data["bone"]!=bone+".l":
            raise ValueError("Unexpected labelled anatomical endpoint")
        p=np.array(data["p"])*1000-ORIGIN
        if side=="r":p[0]*=-1
        v=np.unique(g[bone+"."+side].reshape(-1,3),axis=0)
        dist,i=cKDTree(v).query(p)
        if dist>8:raise ValueError(f"Anchor {side}/{key}: {dist:.2f} mm from native surface")
        return v[i],float(dist)
    sc,sc_snap=closest("1170","ta2-1168")
    cl_ac,c_snap=closest("1175","ta2-1168")
    sc_ac,s_snap=closest("1153","ta2-1143")
    ac=(cl_ac+sc_ac)/2
    gh,gh_snap=closest("1181","ta2-1180")
    return sc,ac,gh,[sc_snap,c_snap,s_snap,gh_snap]


def candidate(g,side,a,clav_angle,scap_angle,scap_tilt):
    sc,ac,gh,_=a
    sign=1 if side=="l" else -1
    clav_r=yaw(sign*clav_angle)
    scap_r=yaw(sign*scap_angle) @ tilt(scap_tilt)
    ac_next=(ac-sc) @ clav_r.T + sc
    def moved(p):return (p-ac) @ scap_r.T + ac_next
    # Use the same complete transform for the humerus and its socket.
    # AC offsets remain linked to their shared anatomical attachment region.
    clav=(g["ta2-1168."+side]-sc) @ clav_r.T + sc
    scap=moved(g["ta2-1143."+side])
    hum=moved(g["ta2-1180."+side])
    return clav,scap,hum,ac_next-ac,moved(gh)-gh


def polydata(tri):
    v,idx=np.unique(tri.reshape(-1,3),axis=0,return_inverse=True)
    pts=vtkPoints();pts.SetData(numpy_to_vtk(np.ascontiguousarray(v),deep=True))
    cells=vtkCellArray()
    cells.SetData(numpy_to_vtkIdTypeArray(np.arange(0,len(idx)+1,3,dtype=np.int64),deep=True),
                  numpy_to_vtkIdTypeArray(idx.astype(np.int64),deep=True))
    data=vtkPolyData();data.SetPoints(pts);data.SetPolys(cells)
    return data


def contacts(a,b):
    f=vtkCollisionDetectionFilter()
    f.SetInputData(0,a);f.SetInputData(1,b)
    f.SetTransform(0,vtkTransform());f.SetTransform(1,vtkTransform())
    f.SetBoxTolerance(0.0);f.SetCellTolerance(0.0);f.SetCollisionModeToAllContacts()
    f.Update()
    return int(f.GetNumberOfContacts())


def mask(tri,depth_shift):
    p=tri.copy()
    p[:,:,0]*=-1;p[:,:,2]=-p[:,:,2]+depth_shift
    m=SID/(SID-p[:,:,2])
    points=np.stack((W/2+p[:,:,0]*m,H/2-p[:,:,1]*m),axis=-1)
    out=np.zeros((H,W),dtype=np.bool_)
    for a,b,c in points:
        ux,uy=b-a;vx,vy=c-a;det=ux*vy-uy*vx
        if abs(det)<1e-8:continue
        lo=np.maximum([0,0],np.ceil(np.minimum(np.minimum(a,b),c)-.5).astype(int))
        hi=np.minimum([W-1,H-1],np.floor(np.maximum(np.maximum(a,b),c)-.5).astype(int))
        if np.any(lo>hi):continue
        y,x=np.ogrid[lo[1]:hi[1]+1,lo[0]:hi[0]+1]
        dx,dy=x+.5-a[0],y+.5-a[1]
        u,v=(dx*vy-dy*vx)/det,(ux*dy-uy*dx)/det
        out[lo[1]:hi[1]+1,lo[0]:hi[0]+1] |= (u>=0)&(v>=0)&(u+v<=1)
    return out


def sample_indices(arr):
    # Reuse matched vertices for every pose; do not reselect a point only
    # because it ended inside the static skin. Include extrema explicitly.
    v=arr.reshape(-1,3)
    _,first=np.unique(v,axis=0,return_index=True)
    selected=first[np.linspace(0,len(first)-1,min(512,len(first)),dtype=int)]
    return np.unique(np.r_[selected,v.argmin(axis=0),v.argmax(axis=0)])


def outside_outer_skins(locator, points):
    # BodyParts3D is a thin coat, not a filled volume. Use the two outer
    # hits on each crossed axis as a necessary test, never as sufficiency.
    bad=np.zeros(len(points),dtype=bool)
    hit=[0.,0.,0.]; pc=[0.,0.,0.]; parameter=reference(0.); cell=reference(0)
    for i,p in enumerate(points):
        for axis in (0,2):
            a,b=p.copy(),p.copy()
            a[axis],b[axis]=-1800.,1800.
            low=locator.IntersectWithLine(a,b,1e-7,parameter,hit,pc,cell)
            inner_low=hit[axis]
            high=locator.IntersectWithLine(b,a,1e-7,parameter,hit,pc,cell)
            if not(low and high) or p[axis]<inner_low-.75 or p[axis]>hit[axis]+.75:
                bad[i]=True
                break
    return bad


def save_pgm(path, pixels):
    path.write_bytes(f"P5\n{W} {H}\n255\n".encode()+pixels.astype(np.uint8).tobytes())


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--output",type=Path,default=Path("build/pa-shoulder-motion.json"))
    cli.add_argument("--images",type=Path,help="Optional directory for neutral and posed silhouette masks")
    args=cli.parse_args()
    g,landmarks,source_sha=load()
    v=np.concatenate(list(g.values())).reshape(-1,3)
    depth=8+np.max(v[(abs(v[:,0])<100)&(abs(v[:,1])<110),2])
    lungs=[mask(g["lung_"+s],depth) for s in SIDES]
    rib=np.concatenate([v for n,v in g.items() if "-rib." in n])
    stern=np.concatenate([g[k] for k in ("ta2-1130.m","ta2-1134.m","ta2-1135.m")])
    rack,sternum=polydata(rib),polydata(stern)
    skin=vtkStaticCellLocator()
    skin.SetDataSet(polydata(g["skin"]));skin.BuildLocator()
    rib_vertices=np.unique(rib.reshape(-1,3),axis=0)
    rib_tree=cKDTree(rib_vertices)
    frames,measurers={},{}
    grid=[(0,0,0)]+[(cl,sc,til) for cl in (5,10,15,20) for sc in (10,20,30,40) for til in (-4,0,4)]
    # Refine only the low-motion area where the coarse witness kept rib proximity.
    grid+= [(cl,sc,til) for cl in (6,8,10,12) for sc in (8,12,16) for til in (-2,0,2)]
    for side,lung in zip(SIDES,lungs):
        point=anchors(g,landmarks,side)
        # Include the same robust skin/rib samples through each rigid move.
        parts=["ta2-"+code+"."+side for code in ("1168","1143","1180")]
        samples=[sample_indices(g[name]) for name in parts]
        scap_rest=g[parts[1]].reshape(-1,3)[samples[1]]
        rib_near=rib_tree.query(scap_rest)[0]
        medial=rib_near<=np.quantile(rib_near,.45)
        def report(angles,side=side,point=point,samples=samples,medial=medial,lung=lung):
            clav,scap,hum,ac_move,gh_move=candidate(g,side,point,*angles)
            cb,sb,hb=(polydata(points) for points in (clav,scap,hum))
            crossing={
                "scapula_rib":contacts(sb,rack),"humerus_rib":contacts(hb,rack),
                "clavicle_rib":contacts(cb,rack),"clavicle_sternum":contacts(cb,sternum),
                "clavicle_scapula":contacts(cb,sb),
            }
            inside=[outside_outer_skins(skin,tr.reshape(-1,3)[idx]) for tr,idx in zip((clav,scap,hum),samples)]
            rib_dist=rib_tree.query(scap.reshape(-1,3)[samples[1]][medial])[0]
            overlap=int(np.count_nonzero(lung&mask(scap,depth)))
            return crossing,inside,rib_dist,overlap,ac_move,gh_move
        base=report(grid[0])
        def measure(angles,report=report,base=base,side=side,lung=lung,samples=samples,point=point):
            crossing,outside,rib_dist,overlap,ac_move,gh_move=report(angles)
            return {"side":side,"clavicleYaw":angles[0],"scapulaYaw":angles[1],"scapulaTilt":angles[2],
                    "scapulaLungSamples":overlap,"lungSamples":int(lung.sum()),
                    "triangleContacts":crossing,
                    "addedContactGroups":[k for k in crossing if crossing[k]>base[0][k]],
                    "oldExteriorOutsideSamples":dict(zip(("clavicle","scapula","humerus"),[int(x.sum()) for x in outside])),
                    "newlyOutsideOldExterior":dict(zip(("clavicle","scapula","humerus"),[int(np.count_nonzero(x&~y)) for x,y in zip(outside,base[1])])),
                    "oldExteriorSampleCounts":[len(x) for x in samples],
                    "ribNearestVertexMedianMm":float(np.median(rib_dist)),
                    "ribMedianChangeMm":float(np.median(rib_dist)-np.median(base[2])),
                    "acForwardMm":float(ac_move[2]),"ghForwardMm":float(gh_move[2]),
                    "landmarkSnapMm":point[-1]}
        measurers[side]=measure
        frames[side]={angles:measure(angles) for angles in grid}
    guarded=[(angles,[frames[k][angles] for k in SIDES]) for angles in grid[1:]
             if all(not frames[k][angles]["addedContactGroups"] for k in SIDES)]
    zero=[(angles,rr) for angles,rr in guarded if not any(r["scapulaLungSamples"] for r in rr)]
    clearance=min(zero,key=lambda c:sum(sum(r["newlyOutsideOldExterior"].values()) for r in c[1]),default=None)
    def fit(rows,tolerance=5):
        return all(not r["addedContactGroups"] and not any(r["newlyOutsideOldExterior"].values())
                   and abs(r["ribMedianChangeMm"])<=tolerance for r in rows)
    closest_rib_clear=min(zero,key=lambda c:max(abs(r["ribMedianChangeMm"]) for r in c[1]),default=None)
    skin_guarded=[(angles,rr) for angles,rr in guarded if fit(rr)]
    path_witness=None
    paths=[]
    for end,rows in sorted(skin_guarded,key=lambda item:sum(r["scapulaLungSamples"] for r in item[1])):
        motion=[(t,[measure(tuple(t*x for x in end)) for measure in measurers.values()]) for t in (0.25,0.5,0.75)]
        trial={"end":end,"endMeasurements":rows,"intermediate":motion,
               "screenPassed":all(fit(rr) for _,rr in motion)}
        paths.append(trial)
        if trial["screenPassed"] and path_witness is None:
            path_witness=trial
    if [frames[k][grid[0]]["scapulaLungSamples"] for k in SIDES]!=[7260,7108]:
        raise ValueError("Neutral projection disagrees with the pinned acquisition witness")
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps({"sourceRevision":SOURCE_REV,"sourceSha256":source_sha,
        "bilateralAddedContactFreeCases":len(guarded),"bilateralProjectionClearCases":len(zero),
        "bestRibFitClearCase":closest_rib_clear,"leastOutsideClearCase":clearance,
        "fitCountsAtMedianTolerancesMm":{t:sum(fit(rr,t) for _,rr in guarded) for t in (3,5,8)},
        "partialPathWitness":path_witness,"testedPartialPaths":paths,"rows":[row for side in SIDES for row in frames[side].values()]},indent=2)+"\n")
    print("Neutral:", [frames[k][grid[0]] for k in SIDES])
    print("Bilateral guarded cases",len(guarded),"clear cases",len(zero),"least outside clear case", clearance)
    print("Best rib-fit clear case",closest_rib_clear)
    print("Partial path witness:",None if path_witness is None else [path_witness["end"],path_witness["endMeasurements"]])
    if args.images and clearance:
        args.images.mkdir(parents=True,exist_ok=True)
        angles=clearance[0]
        for label,setting in [("neutral",grid[0]),("linked-clear",angles)]+([("linked-partial-endpoint",paths[0]["end"])] if paths else []):
            layers=np.zeros((H,W),dtype=np.uint8)
            for side,lung in zip(SIDES,lungs):
                a=anchors(g,landmarks,side)
                _,scap,_,*_=candidate(g,side,a,*setting)
                projected=mask(scap,depth)
                layers[lung]=72
                layers[projected&~lung]=146
                layers[projected&lung]=255
            save_pgm(args.images/(label+"-scapular-projection.pgm"),layers)


if __name__=="__main__":main()

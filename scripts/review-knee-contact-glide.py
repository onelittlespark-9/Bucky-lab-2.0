"""Bounded engineering screen, not a runtime or medically fitted knee path."""
from pathlib import Path
import json
import sys
import numpy as np
from rtree.index import Index, Property
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from chest_fit_collisions import crossing_edges

ROOT = Path(sys.argv[1])
metadata = json.loads((ROOT / 'registration.json').read_text())
hinge = metadata['hinge']
pivot = np.asarray(hinge['pivot'])
axis = np.asarray(hinge['axis'])
axis /= np.linalg.norm(axis)
distal = np.asarray(hinge['distalDirection'], 'f8')
distal -= np.dot(distal, axis) * axis
distal /= np.linalg.norm(distal)
sagittal = np.cross(axis, distal)
def read(prefix):
    return [np.fromfile(ROOT / f'{prefix}-{i}.bin', '<f4').astype('f8').reshape(-1,3,3) for i in range(4)]
raw = read('raw')
fixed = np.concatenate(raw[:2])
moving = np.concatenate(raw[2:])
def rotation(angle):
    return Rotation.from_rotvec(np.deg2rad(angle) * axis)
def posed(a, r):
    return r.apply(a.reshape(-1,3)-pivot).reshape(a.shape)+pivot

# Independently verify against the exact runtime positions, up to the
# common depth offset from AP positioning (irrelevant to relative contact).
witness = read('43')
offset = witness[0][0,0] - raw[0][0,0]
for k in range(4):
    expected = raw[k] if k<2 else posed(raw[k],rotation(43))
    assert np.max(np.abs(witness[k]-expected-offset)) < 0.00015

# Neutral nearest-vertex data identify two bony contact neighbourhoods.
# These are finite mesh proximity proxies, not segmented cartilage surfaces.
fv = np.unique(raw[0].reshape(-1,3),axis=0)
tv = np.unique(raw[2].reshape(-1,3),axis=0)
y = pivot[1]
ft = fv[np.abs(fv[:,1]-y)<32]
tt = tv[np.abs(tv[:,1]-y)<32]
patches = []
for sign in [-1,1]:
    f = ft[(ft[:,0]-pivot[0])*sign>5]
    t = tt[(tt[:,0]-pivot[0])*sign>5]
    t = t[cKDTree(f).query(t)[0] < 12]
    assert len(t) >= 25 and len(f) >= 50
    tree = cKDTree(f)
    patches.append((tree,t,float(np.quantile(tree.query(t)[0],.25))))
def boxes(a):
    return np.hstack([a.min(axis=1),a.max(axis=1)])
FIX = boxes(fixed)
MIN = FIX[:,:3].min(axis=0)
MAX = FIX[:,3:].max(axis=0)
prop = Property(dimension=3)
tree = Index(((i,tuple(q),None) for i,q in enumerate(FIX)),properties=prop)
def crossings(m, details=False):
    a,b=[],[]
    bounds = boxes(m)
    eligible = np.flatnonzero(((bounds[:,:3] <= MAX) & (bounds[:,3:] >= MIN)).all(axis=1))
    for i in eligible:
        js=list(tree.intersection(tuple(bounds[i])))
        b.extend(js)
        a.extend([i]*len(js))
    if not a:
        return {} if details else False
    u,v=m[a],fixed[b]
    mask=crossing_edges(u,v)|crossing_edges(v,u)
    if not details:
        return bool(mask.any())
    return {f'{j}-{k}':int((mask & (np.asarray(b)<len(raw[0]) if j==0 else np.asarray(b)>=len(raw[0]))
                              & (np.asarray(a)<len(raw[2]) if k==2 else np.asarray(a)>=len(raw[2]))).sum())
            for j in [0,1] for k in [2,3]}

assert not crossings(moving)
assert crossings(posed(moving,rotation(43)), True)['0-2'] == 27
print(json.dumps({'patchVertices':[len(p[1]) for p in patches],
                  'neutralQ25':[p[2] for p in patches],
                  'neutralCrossings':crossings(moving,True),
                  'fixed43':crossings(posed(moving,rotation(43)),True)}),flush=True)
# Finite two-direction grid around the pose, expressed in the posed tibial frame.
# No medial/lateral departure or independent fibula movement is allowed.
grid = [(i/2,j/2) for i in range(-8,9) for j in range(-8,9) if i*i+j*j<=64]
previous = {(0.,0.)}
for angle in [0,5,10,15,20,25,30,35,40,42,43,45,50,55,60,65,70,75,80,85,90]:
    r = rotation(angle)
    base = posed(moving,r)
    shell = [posed(t,r) for _,t,_ in patches]
    u,v=r.apply([distal,sagittal])
    close, clear, reachable = 0, [], set()
    # Smoothness bound in local coefficient space: at most 0.15 mm per
    # degree, with 0.25 mm for finite grid quantization. Only samples tested.
    limit = 0.25+0.15*(angle-prev) if angle else 0.
    for a,b in grid:
        shift=a*u+b*v
        errors=[float(np.quantile(t.query(s+shift)[0],.25))-q
                for (t,_,q),s in zip(patches,shell)]
        if max(map(abs,errors))>1.5:
            continue
        close += 1
        if crossings(base+shift):
            continue
        clear.append((a,b,max(map(abs,errors))))
        if any(np.hypot(a-c,b-d)<=limit+1e-8 for c,d in previous):
            reachable.add((a,b))
    best=min(clear,key=lambda x:(np.hypot(*x[:2]),x[2]),default=None)
    print(json.dumps({'angle':angle,'proximityPass':close,'clearAndClose':len(clear),
                      'reachable':len(reachable),'minShift':best}),flush=True)
    previous,prev=reachable,angle

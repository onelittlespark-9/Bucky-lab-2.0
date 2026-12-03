"""Broad-phase AABB plus strict non-coplanar triangle crossing screen.

This is not a full collision proof: triangles sharing a vertex, coplanar
overlaps, and touching at an edge or at a vertex are deliberately excluded.
"""
import numpy as np
from rtree.index import Index, Property


def crossing_edges(vertices, triangles, epsilon=1e-7):
    """Whether any open segment intersects the strict triangle interior."""
    result = np.zeros(len(vertices), dtype=bool)
    e1 = triangles[:,1]-triangles[:,0]
    e2 = triangles[:,2]-triangles[:,0]
    for a,b in ((0,1),(1,2),(2,0)):
        segment = vertices[:,b]-vertices[:,a]
        cross = np.cross(segment,e2)
        det = np.einsum("ij,ij->i",e1,cross)
        valid = np.abs(det)>epsilon
        inv = np.divide(1,det,out=np.zeros_like(det),where=valid)
        delta = vertices[:,a]-triangles[:,0]
        u = np.einsum("ij,ij->i",delta,cross)*inv
        q = np.cross(delta,e1)
        v = np.einsum("ij,ij->i",segment,q)*inv
        t = np.einsum("ij,ij->i",e2,q)*inv
        result |= valid & (u>epsilon) & (v>epsilon) & (u+v<1-epsilon) & (t>epsilon) & (t<1-epsilon)
    return result


def find_crossings(vertices, faces):
    points = vertices[faces]
    boxes = np.hstack((points.min(axis=1),points.max(axis=1)))
    prop = Property(dimension=3)
    tree = Index(((i,tuple(box),None) for i,box in enumerate(boxes)),properties=prop)
    pairs = []
    for start in range(0,len(faces),512):
        ia,ib = [],[]
        for i in range(start,min(start+512,len(faces))):
            others = [j for j in tree.intersection(tuple(boxes[i])) if j>i]
            if not others:
                continue
            ix = np.asarray(others,dtype=int)
            neighbors = (faces[ix,:,None] == faces[i,None,:]).any(axis=(1,2))
            chosen = ix[~neighbors]
            ia.extend([i]*len(chosen))
            ib.extend(chosen)
        if ia:
            a,b = points[ia],points[ib]
            crossed = crossing_edges(a,b) | crossing_edges(b,a)
            pairs.extend(zip(np.asarray(ia)[crossed].tolist(),np.asarray(ib)[crossed].tolist(),strict=True))
    return np.asarray(pairs,dtype=int).reshape((-1,2))


def count_crossings(vertices, faces):
    return len(find_crossings(vertices, faces))


def shoulder_crossing_report(vertices, faces, rest_skin):
    pairs = find_crossings(vertices, faces)
    # Assign a crossing to the rest coordinates so a pair moved above the
    # chest by shoulder flexion still counts against that shoulder.
    anchors = rest_skin[faces].mean(axis=1)[pairs]
    def in_band(ymin,ymax):
        y = anchors[...,1]
        return (y>=ymin)&(y<ymax)
    shoulder = (in_band(1250,1510)&(np.abs(anchors[...,0])>65)).any(axis=1)
    return {"total":len(pairs),"shoulderBand":int(shoulder.sum())}

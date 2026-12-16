"""Offline topology screen; not clinical clearance or a count of internal overlaps."""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree


def crosses(edge0, edge1, triangle, eps=1e-6):
    """Finite edge strictly pierces triangle interior (no grazing/coplanar)."""
    v0 = triangle[:, 0]
    u, v = triangle[:, 1] - v0, triangle[:, 2] - v0
    d = edge1 - edge0
    p = np.cross(d, v)
    det = np.einsum("ij,ij->i", u, p)
    inv = np.divide(1., det, out=np.zeros_like(det), where=np.abs(det) > 1e-9)
    off = edge0 - v0
    a = np.einsum("ij,ij->i", off, p) * inv
    q = np.cross(off, u)
    b = np.einsum("ij,ij->i", d, q) * inv
    t = np.einsum("ij,ij->i", v, q) * inv
    return (a > eps) & (b > eps) & (a+b < 1-eps) & (t > eps) & (t < 1-eps)


def topology(tris):
    coords, ids = np.unique(tris.reshape(-1, 3).round(4), return_inverse=True, axis=0)
    ids = ids.reshape(-1, 3)
    edges = np.column_stack((ids.ravel(), np.roll(ids, -1, axis=1).ravel()))
    unique, counts = np.unique(np.sort(edges, axis=1), return_counts=True, axis=0)
    components = connected_components(
        coo_matrix((np.ones(len(unique)), (unique[:, 0], unique[:, 1])),
                   shape=(len(coords), len(coords))).tocsr(), directed=False,
        return_labels=False)
    return ids, dict(triangles=len(tris), components=components, open_edges=int(np.sum(counts == 1)),
                     nonmanifold_edges=int(np.sum(counts > 2)))


def screen(tris):
    ids, info = topology(tris)
    center = tris.mean(axis=1)
    radius = np.linalg.norm(tris-center[:, None], axis=2).max(axis=1)
    tree = cKDTree(center)
    neighbours = tree.query_ball_point(center, radius+radius.max()+1e-6)
    q = np.concatenate(neighbours)
    p = np.repeat(np.arange(len(tris)), [len(v) for v in neighbours])
    keep = (p < q) & (np.linalg.norm(center[p]-center[q], axis=1) <= radius[p]+radius[q]+1e-6)
    p, q = p[keep], q[keep]
    # AABB pruning with a conservative round-off margin. Exclude triangles
    # that share vertices: this screen only counts nonadjacent crossings.
    lo, hi = tris.min(axis=1), tris.max(axis=1)
    keep = np.all((lo[p] <= hi[q]+1e-6) & (lo[q] <= hi[p]+1e-6), axis=1)
    p, q = p[keep], q[keep]
    keep = ~np.any(ids[p, :, None] == ids[q, None, :], axis=(1, 2))
    p, q = p[keep], q[keep]
    a, b = tris[p], tris[q]
    hit = np.zeros(len(p), dtype=bool)
    for i in range(3):
        j = (i+1) % 3
        hit |= crosses(a[:, i], a[:, j], b)
        hit |= crosses(b[:, i], b[:, j], a)
    volume = np.einsum("ij,ij->i", tris[:, 0], np.cross(tris[:, 1], tris[:, 2])).sum()/6
    info.update(strict_pairs=int(hit.sum()), crossing_faces=int(len(np.unique(np.r_[p[hit], q[hit]]))),
                signed_volume_mm3=round(float(volume), 2), minimum_detector_z=round(float(lo[:, 2].min()), 3))
    return info


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("frames", type=Path)
    args = parser.parse_args()
    # Nonadjacent crossing, coplanar overlap, and boundary-only touch.
    head = [[-2., -2., 0.], [2., -2., 0.], [0., 2., 0.]]
    through = [[0., 0., -1.], [.3, .1, 1.], [.5, .3, 1.]]
    coplanar = [[0., 0., 0.], [.3, .1, 0.], [.5, .3, 0.]]
    touch = [[0., 0., 0.], [.3, .1, 1.], [.5, .3, 1.]]
    assert screen(np.asarray([head, through]))["strict_pairs"] == 1
    assert screen(np.asarray([head, coplanar]))["strict_pairs"] == 0
    assert screen(np.asarray([head, touch]))["strict_pairs"] == 0
    cases = json.loads((args.frames/"cases.json").read_text())
    for view, flexion, rotation in cases:
        result = {}
        for version in ("live", "draft50"):
            file = args.frames/f"{version}-{view}-{flexion}-{rotation}.f32"
            tris = np.fromfile(file, dtype="<f4").astype(np.float64).reshape(-1, 3, 3)
            assert len(tris)
            result[version] = screen(tris)
        print(json.dumps(dict(view=view, flexion=flexion, rotation=rotation, **result)), flush=True)


if __name__ == "__main__":
    main()

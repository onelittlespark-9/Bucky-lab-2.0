"""Offline source audit. No simulated axial acquisition or clinical thresholds."""
import hashlib
import json
from pathlib import Path

import numpy as np

from shoulder_girdle_fit import shoulder_chain

PARTS = {
    "scapula": "ta2-1143.l",
    "clavicle": "ta2-1168.l",
    "humerus": "ta2-1180.l",
    "radius": "ta2-1210.l",
    "ulna": "ta2-1230.l",
    "capsule": "ta2-x-articular-capsule-of-glenohumeral-joint.l",
}
ROOT = Path("public/anatomy/regional")
PINNED = {
    "Shoulder": "81ca56b390f56650258c9b195c41733801e8b621d90bb6e2af07b8d377ab2dfa",
    "Humerus": "83252490d5b0b26f20d14cf39d1686161e1eb688b2aa484be19a1b492356158c",
}
DTYPE = np.dtype([("id", "<u4"), ("p", "<f4", (3, 3))])


def native_pack(region):
    slug = region.lower()
    raw = (ROOT / (slug + ".bin")).read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    assert digest == PINNED[region], "Source changed; re-check landmarks and containment before re-pinning"
    meta = json.loads((ROOT / (slug + ".json")).read_text())
    header = np.frombuffer(raw[:16], dtype="<u4")
    assert meta["region"] == region and meta["licence"] == "CC BY-SA 4.0"
    assert header[0] == 0x32474d52 and header[2] == len(meta["bones"]) + len(meta["muscles"])
    assert header[3] == len(meta["bones"]) and len(raw) == 16 + 40 * header[1]
    rows = np.frombuffer(raw, dtype=DTYPE, offset=16)
    labels = meta["bones"] + meta["muscles"]
    out = {part: rows["p"][rows["id"] == labels.index(name)].astype(np.float64)
           for part, name in PARTS.items() if name in labels}
    return out, digest


def vertices(tris):
    return np.unique(tris.reshape(-1, 3), axis=0)


def closed(tris):
    p, ids = np.unique(tris.reshape(-1, 3), axis=0, return_inverse=True)
    face = ids.reshape(-1, 3)
    edges = np.sort(face[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2), axis=1)
    _, counts = np.unique(edges, axis=0, return_counts=True)
    return bool(len(p) and (counts == 2).all())


def fit_head(tris, anchor):
    pts = vertices(tris)
    # Select the medial–superior cap in this source frame, relative to the
    # native labelled capsule; do not fit the tubercles or rest of the shaft.
    q = pts[(pts[:, 0] < anchor[0]+8) & (pts[:, 1] > anchor[1]-27)]
    a = np.column_stack((2*q, np.ones(len(q))))
    v, _, rank, _ = np.linalg.lstsq(a, (q*q).sum(axis=1), rcond=None)
    assert len(q) > 250 and rank == 4
    c = v[:3]
    r = np.sqrt(v[3]+c@c)
    return c, r, float(np.percentile(np.abs(np.linalg.norm(q-c, axis=1)-r), 95)), len(q)


def contains(samples, tris, axis):
    # Positive ray along a principal axis. Restrict all triangle comparisons
    # to the target box first and perturb the transverse pair deterministically
    # to avoid exact mesh seams. Use two rays independently in the audit.
    other = [k for k in range(3) if k != axis]
    y, z = other
    a, b, c = tris.transpose(1, 0, 2)
    u, v = b-a, c-a
    det = u[:, y]*v[:, z]-u[:, z]*v[:, y]
    valid = np.abs(det) > 1e-9
    a, u, v, det = a[valid], u[valid], v[valid], det[valid]
    q = samples.copy()
    q[:, y] += 0.000139181
    q[:, z] += 0.000371739
    lo, hi = tris.min(axis=(0, 1)), tris.max(axis=(0, 1))
    candidates = np.flatnonzero(((q > lo) & (q < hi)).all(axis=1))
    out = np.zeros(len(samples), dtype=bool)
    for ids in np.array_split(candidates, max(1, (len(candidates)+127)//128)):
        yy, zz = q[ids, y, None]-a[:, y], q[ids, z, None]-a[:, z]
        f, g = (yy*v[:, z]-zz*v[:, y])/det, (u[:, y]*zz-u[:, z]*yy)/det
        hits = (f >= 0) & (g >= 0) & (f+g <= 1) & (a[:, axis]+f*u[:, axis]+g*v[:, axis] > q[ids, axis, None])
        out[ids] = (hits.sum(axis=1) % 2).astype(bool)
    return out


def crossings(samples, tris):
    a, b = contains(samples, tris, 0), contains(samples, tris, 2)
    return int((a & b).sum()), int((a ^ b).sum())


def rotate_z(data, c, degrees):
    a = np.deg2rad(degrees)
    co, si = np.cos(a), np.sin(a)
    rotation = np.array([[co, -si, 0], [si, co, 0], [0, 0, 1]])
    return (data-c)@rotation.T+c


def self_check():
    # Closed 10 mm box and known inside/outside points for both ray paths.
    p = np.array([[0,0,0],[10,0,0],[10,10,0],[0,10,0],
                  [0,0,10],[10,0,10],[10,10,10],[0,10,10]], dtype=float)
    f = [[0,1,2],[0,2,3],[4,6,5],[4,7,6],[0,4,5],[0,5,1],
         [1,5,6],[1,6,2],[2,6,7],[2,7,3],[3,7,4],[3,4,0]]
    mesh = p[f]
    samples = np.array([[5,5,5], [-1,4,3], [9.9,1.5,3], [5,11,5], [11,5,5]], dtype=float)
    assert closed(mesh) and not closed(mesh[1:])
    for axis in (0, 2):
        assert contains(samples, mesh, axis).tolist() == [True, False, True, False, False]


def run():
    self_check()
    shoulder, a_hash = native_pack("Shoulder")
    long_arm, b_hash = native_pack("Humerus")
    shared = ("scapula", "clavicle", "humerus", "capsule")
    translation = np.median(np.concatenate([shoulder[k]-long_arm[k] for k in shared]).reshape(-1, 3), axis=0)
    alignment = {k: float(np.abs(shoulder[k]-(long_arm[k]+translation)).max()) for k in shared}
    assert max(alignment.values()) < .0001
    scapula, clavicle, upper_arm = (shoulder[k] for k in ("scapula", "clavicle", "humerus"))
    assert all(closed(x) for x in (scapula, clavicle, upper_arm))
    soft_anchor = vertices(shoulder["capsule"]).mean(axis=0)
    pivot, radius, error, measured = fit_head(upper_arm, soft_anchor)
    assert 15 < radius < 35 and error < 5
    assert np.linalg.norm(pivot-soft_anchor) < 10
    shaft = upper_arm.reshape(-1, 3)
    sv, cv = vertices(scapula), vertices(clavicle)
    distal = {k: vertices(long_arm[k]+translation) for k in ("radius", "ulna")}
    neutral_distal = {k: np.linalg.norm(p[:1]-pivot) for k, p in distal.items()}
    report, coupled = [], []
    for degrees in (0, 20, 45, 60, 75, 90):
        moved = rotate_z(upper_arm, pivot, degrees)
        hv = rotate_z(vertices(upper_arm), pivot, degrees)
        for k, p in distal.items():
            delta = rotate_z(p, pivot, degrees)
            assert np.allclose(np.linalg.norm(delta[:1]-pivot), neutral_distal[k])
        assert np.allclose(np.linalg.norm(shaft-pivot, axis=1), np.linalg.norm(moved.reshape(-1, 3)-pivot, axis=1))
        report.append({"trialDeg": degrees,
                       "humerusInScapula": crossings(hv, scapula),
                       "scapulaInHumerus": crossings(sv, moved),
                       "humerusInClavicle": crossings(hv, clavicle),
                       "clavicleInHumerus": crossings(cv, moved)})
        # Reuse the chest experiment's fitted SC and AC transforms, but
        # preserve this separate lateral-abduction (Z) direction for the arm.
        # This tests compatibility rather than claiming a clinical rhythm.
        keys = {k: shoulder[part] for part, k in PARTS.items() if part in ("scapula","clavicle","humerus")}
        chain = shoulder_chain(keys, pivot, "l", degrees)
        move_s, move_c = chain[PARTS["scapula"]], chain[PARTS["clavicle"]]
        shift = move_s(pivot)-pivot
        fitted_hv, fitted_humerus = hv+shift, moved+shift
        coupled.append({"trialDeg": degrees,
                        "humerusInScapula": crossings(fitted_hv, move_s(scapula)),
                        "scapulaInHumerus": crossings(move_s(sv), fitted_humerus),
                        "humerusInClavicle": crossings(fitted_hv, move_c(clavicle)),
                        "clavicleInHumerus": crossings(move_c(cv), fitted_humerus)})
    # A conservative gate for this exact rigid trial: overlapping samples or
    # ambiguous ray parity prevent any pose claim. A zero screen does not
    # prove triangle separation or clinical joint motion.
    passed = lambda sweep: all(not any(sum(v) for k, v in row.items() if k != "trialDeg") for row in sweep)
    return {"status": "offline audit only", "releaseEligible": False,
            "fixedGirdleSampleScreen": passed(report), "coupledGirdleSampleScreen": passed(coupled),
            "assets": [a_hash, b_hash], "humerusToShoulderMm": translation.tolist(), "maxAlignmentErrorMm": alignment,
            "capVertices": measured, "fittedCentreMm": pivot.tolist(), "fitRadiusMm": radius, "fitP95ErrorMm": error,
            "fixedGirdle": report, "coupledGirdle": coupled}


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))

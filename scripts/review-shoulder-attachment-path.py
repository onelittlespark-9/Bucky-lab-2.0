"""Offline native-source shoulder tissue screen. No simulator pose is installed."""
from importlib.util import module_from_spec, spec_from_file_location
import hashlib
import json
from pathlib import Path

import numpy as np
import vtk

SPEC = spec_from_file_location("ap_shoulder", Path(__file__).with_name("review-shoulder-ap-rotation.py"))
ap = module_from_spec(SPEC)
SPEC.loader.exec_module(ap)
SCAPULA = "ta2-1143.l"
# FIPAT TA2 2457–2460, followed by the source's named joint capsule.
TISSUES = ("ta2-2457.l", "ta2-2458.l", "ta2-2459.l", "ta2-2460.l", ap.CAPSULE)


def closest(data, samples):
    locator = vtk.vtkStaticCellLocator()
    locator.SetDataSet(data)
    locator.BuildLocator()
    out = np.empty_like(samples)
    distances = np.empty(len(samples))
    cell, sub, d2 = vtk.reference(0), vtk.reference(0), vtk.reference(0.0)
    p = [0., 0., 0.]
    for i, query in enumerate(samples):
        locator.FindClosestPoint(query, p, cell, sub, d2)
        out[i], distances[i] = p, np.sqrt(float(d2))
    return out, distances


def mean(x):
    return np.round(x.mean(axis=0), 4).tolist()


def rotation(p, centre, axis, deg, w=1):
    d = p - centre
    a = np.radians(deg)*np.asarray(w)
    return (centre + d*np.cos(a)[..., None] + np.cross(axis, d)*np.sin(a)[..., None]
            + (d @ axis)[..., None]*axis*(1 - np.cos(a))[..., None])


def prepare():
    raw = (ap.ROOT / "shoulder.bin").read_bytes()
    assert hashlib.sha256(raw).hexdigest() == ap.PACK_HASH
    meta = json.loads((ap.ROOT / "shoulder.json").read_text())
    rows = np.frombuffer(raw, dtype=[("id", "<u4"), ("p", "<f4", (3, 3))], offset=16)
    n = meta["bones"]+meta["muscles"]
    parts = {k: rows["p"][rows["id"] == n.index(k)].astype(float) for k in (*meta["bones"], *TISSUES)}
    v = ap.points(parts[ap.HUMERUS])
    anchor = ap.points(parts[ap.CAPSULE]).mean(axis=0)
    cap = v[(v[:, 0] < anchor[0]+8) & (v[:, 1] > anchor[1]-27)]
    fit, _, rank, _ = np.linalg.lstsq(np.column_stack((2*cap, np.ones(len(cap)))), (cap**2).sum(axis=1), rcond=None)
    assert rank == 4 and len(cap) > 250
    centre = fit[:3]
    rings = [v[np.abs(v[:, 1]-y) < 8] for y in (-210, -180, -150, -120)]
    shaft = np.array([(s.min(axis=0)+s.max(axis=0))/2 for s in rings])
    _, _, vt = np.linalg.svd(shaft-shaft.mean(axis=0))
    axis = vt[0]*(-1 if vt[0, 1] > 0 else 1)
    return parts, meta["bones"], centre, axis


def polycut(tris, axis, lo, hi):
    al = tris @ axis
    sel = (al.min(axis=1) <= hi+1e-5) & (al.max(axis=1) >= lo-1e-5)
    return sel


def measures():
    parts, names, centre, axis = prepare()
    bones = {k: ap.polydata(parts[k]) for k in names}
    shell, digest = ap.runtime_shell()
    assert len(shell) == 207392
    base_volume = np.einsum("ij,ij->", shell[:, 0], np.cross(shell[:, 1], shell[:, 2]))/6
    assert base_volume > 0
    distance = {}
    for k in TISSUES:
        p = ap.points(parts[k])
        h, dh = closest(bones[ap.HUMERUS], p)
        s, ds = closest(bones[SCAPULA], p)
        # Source-defined close pairs only. Radius and ambiguity margin are
        # computational sampling criteria, not tendon or clinical limits.
        moving = (dh <= 2.5) & (ds > dh+1)
        fixed = (ds <= 2.5) & (dh > ds+1)
        assert moving.sum() >= 20 and fixed.sum() >= 20
        w = np.clip(((p-centre) @ axis-120)/88, 0, 1)
        w = w**2*(3-2*w)
        shift = {}
        for deg in (-60, -30, -10, 0, 10, 30, 60):
            posed = rotation(p, centre, axis, deg, w)
            goal = rotation(h, centre, axis, deg)
            e = np.linalg.norm(posed[moving]-goal[moving], axis=1)-dh[moving]
            f = np.linalg.norm(posed[fixed]-s[fixed], axis=1)-ds[fixed]
            shift[deg] = {"humerusP95AddedGapMm": round(float(np.percentile(e, 95)), 4),
                          "scapulaP95AddedGapMm": round(float(np.percentile(f, 95)), 4)}
        distance[k] = {"humerusCount": int(moving.sum()), "scapulaCount": int(fixed.sum()),
                       "humerusAnchorMeanMm": mean(h[moving]), "scapulaAnchorMeanMm": mean(s[fixed]), "result": shift}
    vox = {}
    keep = {}
    for n in names:
        along = parts[n] @ axis
        keep[n] = polycut(shell, axis, float(along.min()), float(along.max()))
    for deg in range(-60, 61, 2):
        posed = ap.blended_shell(shell, centre, axis, deg, distal=True)
        volume = np.einsum("ij,ij->", posed[:, 0], np.cross(posed[:, 1], posed[:, 2]))/6
        transform = ap.motion(centre, axis, deg)
        vox[deg] = {"exteriorPairs": {
            n: ap.contact_pairs(ap.polydata(posed[keep[n]]), bones[n],
                                transform if n == ap.HUMERUS else vtk.vtkTransform())
            for n in names},
            "signedVolumeChangePercent": round(100*(volume/base_volume-1), 5)}
    assert all(not any(s["exteriorPairs"].values()) for s in vox.values())
    assert max(abs(s["signedVolumeChangePercent"]) for s in vox.values()) < .1
    assert max(data["result"][0]["humerusP95AddedGapMm"] for data in distance.values()) == 0
    assert all(data["result"][60]["humerusP95AddedGapMm"] > 4 for data in distance.values())
    return {"status": "offline rejection; exterior-only twist does not keep tissue attachments",
            "releaseEligible": False, "sourceSha256": ap.PACK_HASH, "exteriorSha256": digest,
            "skinSamples": vox, "attachmentPairs": distance}


if __name__ == "__main__":
    print(json.dumps(measures(), indent=2))

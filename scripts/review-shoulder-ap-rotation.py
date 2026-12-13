"""Offline screen; not a clinical motion model or release qualification."""
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np
import vtk
from vtk.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray

ROOT = Path("public/anatomy/regional")
PACK_HASH = "81ca56b390f56650258c9b195c41733801e8b621d90bb6e2af07b8d377ab2dfa"
HUMERUS = "ta2-1180.l"
CAPSULE = "ta2-x-articular-capsule-of-glenohumeral-joint.l"


def points(tris):
    return np.unique(tris.reshape(-1, 3), axis=0)


def polydata(tris):
    p, ix = np.unique(tris.reshape(-1, 3), axis=0, return_inverse=True)
    data, vertices, cells = vtk.vtkPolyData(), vtk.vtkPoints(), vtk.vtkCellArray()
    vertices.SetData(numpy_to_vtk(p, deep=True))
    cells.SetData(numpy_to_vtkIdTypeArray(np.arange(0, len(ix) + 1, 3, dtype=np.int64), deep=True),
                  numpy_to_vtkIdTypeArray(ix.astype(np.int64), deep=True))
    data.SetPoints(vertices)
    data.SetPolys(cells)
    return data


def motion(centre, axis, degrees):
    p = vtk.vtkTransform()
    p.Translate(*centre)
    p.RotateWXYZ(float(degrees), *axis)
    p.Translate(*(-centre))
    return p


def contact_pairs(fixed, moved, transform):
    c = vtk.vtkCollisionDetectionFilter()
    c.SetInputData(0, fixed)
    c.SetInputData(1, moved)
    c.SetTransform(0, vtk.vtkTransform())
    c.SetTransform(1, transform)
    c.SetCollisionModeToAllContacts()
    c.SetBoxTolerance(0)
    c.SetCellTolerance(0)
    c.Update()
    return c.GetNumberOfContacts()


def runtime_shell():
    # Extract exactly the source-frame shared exterior used for both room
    # drawing and attenuation. No independently drawn surface or CT input.
    code = """
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,withRegionalEnvelope} from './src/core/regional-mesh.ts';
const root='public/anatomy/regional/shoulder';
const raw=decodeRegionalMesh(new Uint8Array(readFileSync(root+'.bin')).buffer);
const registration=JSON.parse(readFileSync(root+'.json','utf8'));
const model=withRegionalEnvelope({...raw,registration});
const shell=model.positions.subarray(raw.positions.length);
process.stdout.write(Buffer.from(shell.buffer,shell.byteOffset,shell.byteLength));
"""
    b = subprocess.check_output(["node", "--import", "tsx", "--input-type=module", "-e", code])
    return np.frombuffer(b, dtype="<f4").reshape(-1, 3, 3).astype(np.float64), hashlib.sha256(b).hexdigest()


def blended_shell(shell, centre, axis, degrees, *, distal=False):
    # A deliberately simple test, not a fitted muscle/skin motion model.
    # Transition from stationary medial torso to moving lateral arm.
    v = shell - centre
    along = v @ axis
    # Fixed-shell intersections are distal, so also test a radial twist
    # that leaves the shoulder itself still and follows the distal shaft.
    weight = np.clip((along - 120) / 88 if distal else (shell[..., 0] + 25) / 60, 0, 1)
    a = np.radians(degrees) * weight**2 * (3 - 2*weight)
    return (centre + v*np.cos(a)[..., None] + np.cross(axis, v)*np.sin(a)[..., None]
            + along[..., None]*axis*(1 - np.cos(a))[..., None])


def run():
    raw = (ROOT / "shoulder.bin").read_bytes()
    assert hashlib.sha256(raw).hexdigest() == PACK_HASH, "Recheck for source changes before re-pinning"
    meta = json.loads((ROOT / "shoulder.json").read_text())
    rows = np.frombuffer(raw, dtype=[("id", "<u4"), ("p", "<f4", (3, 3))], offset=16)
    b = {label: rows["p"][rows["id"] == i].astype(np.float64)
         for i, label in enumerate(meta["bones"] + meta["muscles"])
         if i < len(meta["bones"]) or label == CAPSULE}
    v = points(b[HUMERUS])
    anchor = points(b[CAPSULE]).mean(axis=0)
    cap = v[(v[:, 0] < anchor[0]+8) & (v[:, 1] > anchor[1]-27)]
    fit, _, rank, _ = np.linalg.lstsq(np.column_stack((2*cap, np.ones(len(cap)))), (cap**2).sum(axis=1), rcond=None)
    assert rank == 4 and len(cap) > 250
    centre = fit[:3]
    radius = np.sqrt(fit[3] + centre @ centre)
    assert 15 < radius < 35 and np.linalg.norm(centre-anchor) < 10
    rings = [v[np.abs(v[:, 1]-y) < 8] for y in (-210, -180, -150, -120)]
    shaft = np.array([(s.min(axis=0) + s.max(axis=0)) / 2 for s in rings])
    _, _, vt = np.linalg.svd(shaft - shaft.mean(axis=0))
    axis = vt[0] * (-1 if vt[0, 1] > 0 else 1)
    shell, shell_hash = runtime_shell()
    fixed_shell, humerus = polydata(shell), polydata(b[HUMERUS])
    fixed_bone = {n: polydata(b[n]) for n in meta["bones"] if n != HUMERUS}
    measurements = []
    for deg in range(-60, 61, 5):
        t = motion(centre, axis, deg)
        bones = {n: contact_pairs(data, humerus, t) for n, data in fixed_bone.items()}
        result = {"trialDegrees": deg, "bonePairs": bones, "fixedExteriorHumerusPairs": contact_pairs(fixed_shell, humerus, t)}
        if deg % 10 == 0 or abs(deg) == 45:
            w = polydata(blended_shell(shell, centre, axis, deg))
            result["blendedExteriorPairs"] = {
                **{n: contact_pairs(data, w, vtk.vtkTransform()) for n, data in fixed_bone.items()},
                HUMERUS: contact_pairs(w, humerus, t),
            }
        if deg % 10 == 0:
            w = polydata(blended_shell(shell, centre, axis, deg, distal=True))
            result["distalBlendExteriorPairs"] = {
                **{n: contact_pairs(data, w, vtk.vtkTransform()) for n, data in fixed_bone.items()},
                HUMERUS: contact_pairs(w, humerus, t),
            }
        measurements.append(result)
    base = measurements[12]
    assert base["trialDegrees"] == 0 and not any(base["blendedExteriorPairs"].values())
    assert all(not any(m["bonePairs"].values()) for m in measurements)
    assert any(m["fixedExteriorHumerusPairs"] for m in measurements)
    assert any(any(m.get("blendedExteriorPairs", {}).values()) for m in measurements)
    assert not any(any(m.get("distalBlendExteriorPairs", {}).values()) for m in measurements)
    return {"releaseEligible": False, "packSha256": PACK_HASH, "exteriorSha256": shell_hash,
            "trialCentreMm": centre.tolist(), "fittedRadiusMm": radius, "shaftAxis": axis.tolist(), "samples": measurements}


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))

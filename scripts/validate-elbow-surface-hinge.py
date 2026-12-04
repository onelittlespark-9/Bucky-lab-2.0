"""Compare epicondylar and two-section elbow axes offline, without emitting anatomy."""
import importlib.util
import json
from pathlib import Path

import numpy as np
import trimesh

from chest_elbow_surface import surface_hinge

spec = importlib.util.spec_from_file_location(
    "landmark_screen", Path(__file__).with_name("validate-lateral-elbow-flexion.py"))
landmark = importlib.util.module_from_spec(spec)
spec.loader.exec_module(landmark)


def closed_mesh(triangles):
    points = triangles.reshape(-1, 3)
    mesh = trimesh.Trimesh(points, np.arange(len(points)).reshape(-1, 3))
    if not mesh.is_watertight or not mesh.is_winding_consistent or mesh.volume <= 0:
        raise ValueError("Contact requires a closed, oriented bone")
    return mesh


def signed_clearance(mesh, points):
    _, gap, _ = mesh.nearest.on_surface(points)
    return np.where(mesh.contains(points), -gap, gap)


def measure(target, moved, neutral):
    signed = signed_clearance(target, moved)
    new = (signed < -1e-5) & (neutral >= -1e-5)
    worse = (neutral < -1e-5) & (signed < neutral - .05)
    return {"samples": len(signed), "newIntrusions": int(new.sum()),
            "worsenedNeutralIntrusions": int(worse.sum()),
            "deepestIntrusionMm": max(0., -float(signed.min())),
            "unsignedGapP05Mm": float(np.quantile(abs(signed), .05))}


def screen(humerus, forearm, axis, angles, pivot):
    """Use vertices and triangle centres in the same fixed neutral joint ROI.

    For the reverse direction we inverse-transform the humerus points, leaving
    the source forearm surface fixed. This is still a sampled check, not an
    exhaustive triangle/triangle collision test or continuous motion proof.
    """
    def samples(mesh):
        xyz = np.vstack((mesh.vertices, mesh.triangles_center))
        return xyz[np.linalg.norm(xyz - pivot, axis=1) <= 55.]

    distal, proximal = samples(forearm), samples(humerus)
    if min(len(distal), len(proximal)) < 100:
        raise ValueError("Insufficient samples near elbow")
    neutral_distal = signed_clearance(humerus, distal)
    neutral_proximal = signed_clearance(forearm, proximal)
    return {angle: {"forearmIntoHumerus": measure(humerus, axis.rotate(distal, angle), neutral_distal),
                    "humerusIntoForearm": measure(forearm, axis.rotate(proximal, -angle), neutral_proximal)}
            for angle in angles}


def run():
    root = landmark.fit.ROOT
    bones, _ = landmark.fit.read_chest()
    forearms, source = landmark.read_forearms(root / "forearm-source")
    baseline, wrists = landmark.source_hinges()
    meshes = [closed_mesh(bones["ta2-1180." + side]) for side in "lr"]
    candidate = [surface_hinge(mesh, axis, wrist, side)
                 for mesh, axis, wrist, side in zip(meshes, baseline, wrists, "lr", strict=True)]
    angles = list(range(0, 91, 5))
    direct = {key: landmark.humeral_contact(bones, forearms, axes, angles)
              for key, axes in (("epicondylar", baseline), ("twoSection", [a for a, _ in candidate]))}
    report = {"source": source, "anglesDeg": angles, "axes": {}, "allVertexContact": direct,
              "sampledContact": {"epicondylar": {}, "twoSection": {}}, "releaseEligible": False}
    for i, side in enumerate("lr"):
        hinge, sections = candidate[i]
        old = baseline[i]
        report["axes"][side] = {
            "sections": sections, "pivotMm": hinge.pivot.tolist(), "axis": hinge.axis.tolist(),
            "pivotShiftMm": float(np.linalg.norm(hinge.pivot-old.pivot)),
            "axisChangeDeg": float(np.degrees(np.arccos(np.clip(np.dot(hinge.axis, old.axis), -1., 1.)))),
            "slicePerturbations": [{"shiftMm": shift, "sections":
                                    surface_hinge(meshes[i], old, wrists[i], side, shift)[1]}
                                   for shift in (-1, 1)],
        }
        for name, xyz in forearms.items():
            if name.endswith("." + side):
                forearm = closed_mesh(xyz)
                for key, axis in (("epicondylar", old), ("twoSection", hinge)):
                    report["sampledContact"][key][name] = screen(meshes[i], forearm, axis, angles, old.pivot)
    sampled = report["sampledContact"]["twoSection"]
    clear = (all(not row["newIntrusions"] and not row["worsenedNeutralIntrusions"]
                 for bone in sampled.values() for angle in bone.values() for row in angle.values())
             and all(not row["newIntrudingVertices"]
                     for angle in direct["twoSection"].values() for row in angle.values()))
    report["candidateClearsSampledContact"] = clear
    out = root / "elbow-surface-hinge.json"
    out.write_text(json.dumps(report, indent=2) + "\n")
    print(out)
    return clear


if __name__ == "__main__":
    raise SystemExit(0 if run() else 2)

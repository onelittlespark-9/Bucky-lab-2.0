"""Research-only scan of a rigid left-forearm bend in the native NIH assembly.

The directions and section coordinates are specific to output 1058070. This
does not fit to collisions and does not create patient or acquisition assets.
"""
import argparse
import importlib.util
import json
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares
import trimesh

spec = importlib.util.spec_from_file_location(
    "native_source", Path(__file__).with_name("audit-nih-native-left-elbow.py"))
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)


def normalize(v):
    return v / np.linalg.norm(v)


def bone_frame(humerus, radius, ulna):
    h = humerus.vertices
    mean = h.mean(axis=0)
    distal = np.linalg.svd(h - mean, full_matrices=False)[2][0]
    distal *= np.sign((radius.centroid - mean) @ distal)

    def proximal_centre(bone):
        points = bone.vertices
        longitudinal = (points - mean) @ distal
        return points[longitudinal < np.quantile(longitudinal, .18)].mean(axis=0)

    across = proximal_centre(radius) - proximal_centre(ulna)
    across = normalize(across - (across @ distal) * distal)
    front = np.cross(distal, across)
    hdist = (h - mean) @ distal
    origin = h[hdist > np.quantile(hdist, .83)].mean(axis=0)
    return origin, np.column_stack((across, -distal, front))


def section_samples(mesh, x, centre, angles):
    segments = trimesh.intersections.mesh_plane(mesh, [1, 0, 0], [x, *centre])[:, :, 1:] - centre
    if not len(segments) or not mesh.contains([[x, *centre]])[0]:
        raise ValueError("Section rays must start within the source humerus")
    direction = np.column_stack((-np.cos(angles), np.sin(angles)))
    edge = segments[:, 1] - segments[:, 0]

    def cross(a, b):
        return a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]

    den = cross(direction[:, None], edge[None, :])
    with np.errstate(divide="ignore", invalid="ignore"):
        dist = cross(segments[:, 0], edge) / den
        frac = cross(segments[:, 0], direction[:, None]) / den
    eligible = (den != 0) & (dist > 0) & (frac >= 0) & (frac <= 1)
    hit = np.min(np.where(eligible, dist, np.inf), axis=1)
    if not np.isfinite(hit).all():
        raise ValueError("The fitted section failed to produce a complete exterior arc")
    return centre + direction * hit[:, None]


def fit_arc(mesh, x, centre, lo, hi):
    centre = np.array(centre, dtype=float)
    samples = section_samples(mesh, x, centre, np.deg2rad(np.linspace(lo, hi, 101)))

    def residual(v, xy):
        return np.linalg.norm(xy - v[:2], axis=1) - v[2]

    fit = least_squares(residual, [*centre, 11], args=(samples[::2],), loss="soft_l1",
                       bounds=([*(centre-12), 5], [*(centre+12), 22]))
    errors = residual(fit.x, samples[1::2])
    rms = float(np.sqrt(np.mean(errors**2)))
    if not fit.success or np.any(fit.active_mask) or not np.isfinite(rms) or rms >= 1.5:
        raise ValueError("The source arc did not meet its held-out geometry gate")
    return {"centre": [x, *fit.x[:2]], "radius": float(fit.x[2]), "held_out_rms": rms}


def movement_scan(bones, pivot, axis):
    manager = trimesh.collision.CollisionManager()
    for label, bone in bones.items():
        manager.add_object(label, bone)
    result = {}
    for sign, label in [(-1, "toward_anterior"), (1, "reverse_control")]:
        rows = []
        for angle in range(91):
            T = trimesh.transformations.rotation_matrix(np.deg2rad(sign * angle), axis, pivot)
            for bone in ("radius", "ulna"):
                manager.set_transform(bone, T)
            _, pairs = manager.in_collision_internal(return_names=True)
            rows.append({"added_rotation_deg": angle, "contacts": sorted(sorted(p) for p in pairs)})
        first = next((row for row in rows if row["contacts"]), None)
        result[label] = {"first_contact": first, "contact_poses": sum(bool(r["contacts"]) for r in rows),
                         "checkpoint_contacts": {str(i): rows[i]["contacts"] for i in (0, 15, 30, 45, 60, 75, 90)}}
    return result


def audit(root):
    whole = native.open_pinned(root, "upper-left.stl")
    pieces = whole.split(only_watertight=False, repair=False)
    assert len(pieces) == 32
    bones = {}
    for name, count in {"humerus": 107360, "radius": 49508, "ulna": 55952}.items():
        (bone,) = [m for m in pieces if len(m.faces) == count]
        if not bone.is_watertight:
            raise ValueError(f"Open mesh: {name}")
        bones[name] = bone
    origin, frame = bone_frame(**bones)
    assert np.allclose(frame.T @ frame, np.eye(3)) and np.linalg.det(frame) > 0
    humerus = bones["humerus"]
    local_mesh = trimesh.Trimesh(vertices=(humerus.vertices-origin) @ frame,
                                 faces=humerus.faces, process=False)
    result = {"reference_hinge": {}, "section_hinges": {}, "release_eligible": False,
              "scope": "one native pose; added rotations are not clinical flexion angles"}
    for shift in (0, -1, 1):
        # Selected from the visible distal contour in the pinned source frame;
        # neighbouring sections are a sensitivity check, not a collision search.
        sections = [fit_arc(local_mesh, -12 + shift, [0, 10], -140, -35),
                    fit_arc(local_mesh, 18 + shift, [0, -7], -70, 70)]
        a, b = (np.asarray(s["centre"]) @ frame.T + origin for s in sections)
        pivot, axis = (a + b) * .5, normalize(b-a)
        row = {"arc_fits": sections, "pivot": pivot.tolist(), "axis": axis.tolist(),
               "axis_tilt_deg": float(np.degrees(np.arccos(np.clip(axis @ frame[:, 0], -1, 1)))),
               "scan": movement_scan(bones, pivot, axis)}
        result["section_hinges"][str(shift)] = row
        if shift == 0:
            result["reference_hinge"] = {"pivot": pivot.tolist(), "axis": frame[:, 0].tolist(),
                                          "scan": movement_scan(bones, pivot, frame[:, 0])}
    return result


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("input_directory", type=Path)
    args = cli.parse_args()
    report = audit(args.input_directory)
    print(json.dumps(report, indent=2))
    primary = report["section_hinges"]["0"]["scan"]["toward_anterior"]
    raise SystemExit(2 if primary["first_contact"] else 0)

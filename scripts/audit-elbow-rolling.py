"""Test limited hinge-axis tilt and translation on a shared forearm, offline."""
import importlib.util
import json
from pathlib import Path

import numpy as np
import trimesh

from chest_elbow_contact_track import interpolate_track, transverse_plane
from chest_elbow_rolling import LEVER_MM, apply_rolling, minimum_rolling_correction
from chest_elbow_surface import surface_hinge
from chest_elbow_donor_registration import register_companion_radius
from chest_joint_crossings import BoneSurface

spec = importlib.util.spec_from_file_location(
    "previous", Path(__file__).with_name("audit-elbow-contact-track.py"))
previous = importlib.util.module_from_spec(spec)
spec.loader.exec_module(previous)

MAX_TILT = np.deg2rad(3.)
KEYFRAMES = list(range(0, 91, 10))


def solve(humerus, points, centre, plane):
    state = np.zeros(4)
    for _ in range(8):
        posed = apply_rolling(points, centre, plane, state)
        distance, slope = previous.probe(humerus, posed)
        if distance.min() >= -1e-5:
            return state
        ix = np.argsort(distance)[:56]
        # Local directional derivative of signed clearance: analytic closest
        # normal, numerical differential for the shared rigid correction.
        motion = [(apply_rolling(points[ix], centre, plane, state + dk) - posed[ix]) / .001
                  for dk in np.eye(4) * .001]
        a = np.einsum("pij,ij->ip", motion, slope[ix])
        cushion = np.where(distance[ix] <= 0., .08, 0.)
        update = minimum_rolling_correction(a, cushion - distance[ix] + a @ state, state,
                                            previous.MAX_TRAVEL, MAX_TILT)
        if update is None or np.linalg.norm(update - state) < 1e-8:
            return None
        state = update
    return None


def run():
    audit = previous.audit
    core = audit.surface.landmark
    root = core.fit.ROOT
    bones, _ = core.fit.read_chest()
    distal, _ = core.read_forearms(root / "forearm-source")
    hum = audit.surface.closed_mesh(bones["ta2-1180.l"])
    radius = audit.surface.closed_mesh(distal["ta2-1210.l"])
    donor, _ = audit.load_donor(root / "nih-ulna", "left-v3.stl")
    reference, _ = audit.load_donor(root / "nih-ulna", "radius-v3.stl")

    def draw(mesh, n, seed):
        return trimesh.sample.sample_surface(mesh, n, seed=seed)[0]

    scale, rot, shift = register_companion_radius(draw(reference, 5000, 71), draw(radius, 15000, 123))
    ulna = trimesh.Trimesh(donor.vertices * scale @ rot + shift, donor.faces, process=False)
    hinges, wrists = core.source_hinges()
    hinge, _ = surface_hinge(hum, hinges[0], wrists[0], "l")
    plane = transverse_plane(hinge.axis, hinge.distal)

    def local(xyz):
        return xyz[np.linalg.norm(xyz - hinge.pivot, axis=1) < 34.]

    # Dense proximal vertices help avoid the small surface slivers missed by
    # the previous sampled solver. Had no access to exact crossing counts.
    training = local(ulna.vertices)[::2]
    held_out = local(draw(ulna, 14000, 1811))
    if min(len(training), len(held_out)) < 300:
        raise ValueError("Insufficient joint data")
    fixed = BoneSurface(hum.triangles)
    baseline_gap = float(np.quantile(previous.probe(hum, held_out)[0], .05))
    baseline_controls = {a: previous.solve_keyframe(hum, hinge.rotate(training, a), plane) for a in KEYFRAMES}
    rolling_controls = {a: solve(hum, hinge.rotate(training, a), hinge.pivot, plane) for a in KEYFRAMES}
    baseline_controls[0] = np.zeros(3)
    rolling_controls[0] = np.zeros(4)
    rows = []
    for angle in range(0, 91, 5):
        u = hinge.rotate(ulna.triangles, angle)
        r = hinge.rotate(radius.triangles, angle)
        points = hinge.rotate(held_out, angle)
        base = {"angleDeg": angle, "heldOutAngle": angle not in KEYFRAMES, "fixedHingeCrossings": len(fixed.crossings(u))}
        for method, controls in (("translationOnly", baseline_controls), ("rolling", rolling_controls)):
            c = interpolate_track(angle, controls)
            if c is None:
                base[method] = None
                continue
            if method == "translationOnly":
                c = np.r_[c @ plane, 0., 0.]
            def move(x):
                return apply_rolling(x, hinge.pivot, plane, c)

            travels = np.vstack((u[::1173, 0], r[::103, 0]))
            np.testing.assert_allclose(np.linalg.norm(np.diff(travels, axis=0), axis=1),
                                       np.linalg.norm(np.diff(move(travels), axis=0), axis=1), atol=1e-8)
            u_pairs = len(fixed.crossings(move(u)))
            r_pairs = len(fixed.crossings(move(r)))
            signed, _ = previous.probe(hum, move(points))
            penetration = int((signed < -1e-5).sum())
            gap = float(np.quantile(signed, .05))
            wrist = hinge.rotate(wrists[0][None], angle)
            base[method] = {"wristDeviationFromHingeMm": float(np.linalg.norm(move(wrist) - wrist)),
                            "travelMm": float(np.linalg.norm(c[:2])),
                            "tiltDeg": float(np.degrees(np.linalg.norm(c[2:]) / LEVER_MM)),
                            "ulnaCrossings": u_pairs, "radiusCrossings": r_pairs,
                            "holdoutIntrusions": penetration, "gapP05Mm": gap,
                            "sampleClear": not (u_pairs or r_pairs or penetration) and gap <= baseline_gap + previous.MAX_EXTRA_GAP}
        rows.append(base)
        print(json.dumps(base), flush=True)
    (root / "elbow-rolling.json").write_text(json.dumps({
        "releaseEligible": False, "travelCapMm": previous.MAX_TRAVEL,
        "tiltCapDeg": float(np.degrees(MAX_TILT)), "baselineGapMm": float(baseline_gap),
        "trainingPoints": len(training), "holdoutPoints": len(held_out), "frames": rows,
    }, indent=2) + "\n")
    return all((row["rolling"] or {}).get("sampleClear", False) for row in rows)


if __name__ == "__main__":
    raise SystemExit(0 if run() else 2)

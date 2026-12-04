"""Offline 2D shared elbow correction, independently checked between keyframes."""
import importlib.util
import json
from pathlib import Path

import numpy as np
import trimesh

from chest_elbow_contact_track import interpolate_track, minimum_halfplane_offset, transverse_plane
from chest_elbow_donor_registration import register_companion_radius
from chest_elbow_surface import surface_hinge
from chest_joint_crossings import BoneSurface

spec = importlib.util.spec_from_file_location(
    "donor_audit", Path(__file__).with_name("audit-nih-ulna-donor.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)

MAX_TRAVEL = 1.5  # Experimental cap, not a clinical motion threshold.
MAX_EXTRA_GAP = 0.8
KEYFRAMES = list(range(0, 91, 10))


def probe(mesh, points):
    closest, distance, face = mesh.nearest.on_surface(points)
    inside = mesh.contains(points)
    sign = np.where(inside, -1., 1.)
    # The closest-point gradient is locally normal to the contact surface.
    # On an exact edge or vertex fall back to the adjacent outward face.
    slope = mesh.face_normals[face].copy()
    np.divide((points - closest) * sign[:, None], distance[:, None],
              out=slope, where=distance[:, None] > 1e-8)
    return sign * distance, slope


def solve_keyframe(humerus, points, plane):
    offset = np.zeros(2)
    for _ in range(6):
        distance, slope = probe(humerus, points + plane @ offset)
        if np.min(distance) >= -1e-5:
            return plane @ offset
        # Keep constraints for the closest points and ensure that thin missed
        # patches are checked again with the independent full triangle sweep.
        ix = np.argsort(distance)[:48]
        A = slope[ix] @ plane
        minimum = np.where(distance[ix] < 0., .06, 0.)
        bound = minimum - distance[ix] + A @ offset
        update = minimum_halfplane_offset(A, bound, MAX_TRAVEL)
        if update is None or np.linalg.norm(update - offset) < 1e-8:
            return None
        offset = update
    distance, _ = probe(humerus, points + plane @ offset)
    return plane @ offset if np.min(distance) >= -1e-5 else None


def run():
    core = audit.surface.landmark
    root = core.fit.ROOT
    structures, _ = core.fit.read_chest()
    distal, _ = core.read_forearms(root / "forearm-source")
    hum = audit.surface.closed_mesh(structures["ta2-1180.l"])
    radius = audit.surface.closed_mesh(distal["ta2-1210.l"])
    donor, _ = audit.load_donor(root / "nih-ulna", "left-v3.stl")
    companion, _ = audit.load_donor(root / "nih-ulna", "radius-v3.stl")

    def samples(mesh, n, seed):
        return trimesh.sample.sample_surface(mesh, n, seed=seed)[0]

    scale, rotation, shift = register_companion_radius(samples(companion, 5000, 71),
                                                         samples(radius, 15000, 123))
    ulna_tri = donor.triangles * scale @ rotation + shift
    axes, wrists = core.source_hinges()
    hinge, _ = surface_hinge(hum, axes[0], wrists[0], "l")
    plane = transverse_plane(hinge.axis, hinge.distal)
    ulna = trimesh.Trimesh(donor.vertices * scale @ rotation + shift, donor.faces, process=False)
    draw = samples(ulna, 10000, 572)
    joint = draw[np.linalg.norm(draw - hinge.pivot, axis=1) < 34.]
    test_draw = samples(ulna, 14000, 1811)
    held_out = test_draw[np.linalg.norm(test_draw - hinge.pivot, axis=1) < 34.]
    if min(len(joint), len(held_out)) < 300:
        raise ValueError("Insufficient proximal articular samples")
    # Training excludes all holdout surface samples and never uses the full
    # triangle crossing counts. Validation compares at 5° with no refitting.
    controls = {angle: solve_keyframe(hum, hinge.rotate(joint, angle), plane) for angle in KEYFRAMES}
    controls[0] = np.zeros(3)  # Preserve verified neutral placement exactly.
    fixed = BoneSurface(hum.triangles)
    neutral_gap = float(np.quantile(probe(hum, held_out)[0], .05))
    rows = []
    for angle in range(0, 91, 5):
        offset = interpolate_track(angle, controls)
        posed = hinge.rotate(ulna_tri, angle)
        baseline = len(fixed.crossings(posed))
        row = {"angleDeg": angle, "withheldAngle": angle not in controls,
               "baselineCrossingPairs": baseline, "correctionAvailable": offset is not None}
        if offset is not None:
            rad_tri = radius.triangles[::71]
            before = np.vstack((rad_tri.reshape(-1, 3)[::3], ulna_tri.reshape(-1, 3)[::1109]))
            after = hinge.rotate(before, angle) + offset
            np.testing.assert_allclose(np.linalg.norm(np.diff(before, axis=0), axis=1),
                                       np.linalg.norm(np.diff(after, axis=0), axis=1), atol=1e-8)
            assert abs(offset @ hinge.axis) < 1e-8
            distance, _ = probe(hum, hinge.rotate(held_out, angle) + offset)
            pairs = len(fixed.crossings(posed + offset))
            rad_pairs = len(fixed.crossings(hinge.rotate(radius.triangles, angle) + offset))
            gap = float(np.quantile(distance, .05))
            row.update({"correctionMm": float(np.linalg.norm(offset)), "ulnaCrossingPairs": pairs,
                        "radiusCrossingPairs": rad_pairs, "heldOutPenetratingPoints": int((distance < -1e-5).sum()),
                        "nearJointGapP05Mm": gap, "gapWithinLimit": gap <= neutral_gap + MAX_EXTRA_GAP,
                        "sampleClear": not pairs and not rad_pairs and not np.any(distance < -1e-5)
                                       and gap <= neutral_gap + MAX_EXTRA_GAP})
        rows.append(row)
        print(json.dumps(row), flush=True)
    (root / "elbow-contact-track.json").write_text(json.dumps({
        "keyframesDeg": KEYFRAMES, "angleStepDeg": 5, "isOneSharedForearmCorrection": True,
        "travelCapMm": MAX_TRAVEL, "gapCapAboveNeutralMm": MAX_EXTRA_GAP,
        "neutralGapP05Mm": neutral_gap, "trainingPoints": len(joint), "holdoutPoints": len(held_out),
        "frames": rows, "releaseEligible": False,
    }, indent=2) + "\n")
    return all(row.get("sampleClear", False) for row in rows)


if __name__ == "__main__":
    raise SystemExit(0 if run() else 2)

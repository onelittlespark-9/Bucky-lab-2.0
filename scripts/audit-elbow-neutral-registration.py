"""Isolate left neutral interference using source-bone and rigid-fit controls."""
import importlib.util
import json
from pathlib import Path

import numpy as np

from chest_elbow_neutral import fit_remote_ulna_shaft, reflect_to_left
from chest_elbow_surface import surface_hinge
from chest_joint_crossings import BoneSurface, crossing_patch

spec = importlib.util.spec_from_file_location(
    "elbow_surface", Path(__file__).with_name("validate-elbow-surface-hinge.py"))
surface = importlib.util.module_from_spec(spec)
spec.loader.exec_module(surface)


def contact(fixed, solid, triangles):
    pairs = fixed.crossings(triangles)
    pts = np.unique(triangles.reshape(-1, 3), axis=0)
    signed = surface.signed_clearance(solid, pts)
    return {**crossing_patch(fixed.xyz, pairs, set()),
            "ulnaVertices": len(pts), "ulnaFaces": len(triangles),
            "insideVertices": int((signed < -1e-5).sum()),
            "maxVertexPenetrationMm": max(0., -float(signed.min()))}


def run():
    core = surface.landmark
    root = core.fit.ROOT
    chest, _ = core.fit.read_chest()
    forearms, provenance = core.read_forearms(root / "forearm-source")
    old_hinge, wrists = core.source_hinges()
    ulnae = {"nativeLeft": forearms["ta2-1230.l"],
             "mirroredRight": reflect_to_left(forearms["ta2-1230.r"])}
    humeri = {"nativeLeft": chest["ta2-1180.l"],
              "mirroredRight": reflect_to_left(chest["ta2-1180.r"])}
    left, reflected = ulnae.values()
    for bone in ulnae.values():
        surface.closed_mesh(bone)
    fixed = {key: BoneSurface(xyz) for key, xyz in humeri.items()}
    solid = {key: surface.closed_mesh(xyz) for key, xyz in humeri.items()}
    swaps = {h: {u: contact(fixed[h], solid[h], bone) for u, bone in ulnae.items()} for h in humeri}

    shaft_controls = []
    left_h = fixed["nativeLeft"]
    left_s = solid["nativeLeft"]
    for cutoff in (.25, .60, 1.):
        rotation, offset, fit = fit_remote_ulna_shaft(left, reflected, cutoff)
        centre = old_hinge[0].pivot
        shaft_controls.append({
            **fit, "elbowLandmarkTravelMm": float(np.linalg.norm(centre @ rotation + offset - centre)),
            "leftPlacedInMirroredRightFrame": contact(left_h, left_s, left @ rotation + offset),
            "mirroredRightPlacedInLeftFrame": contact(left_h, left_s, (reflected - offset) @ rotation.T),
        })

    # A reflected shape that clears neutral is only an attribution control.
    # Check motion without changing or refitting the shared humeral axis.
    axis, _ = surface_hinge(left_s, old_hinge[0], wrists[0], "l")
    motion = {}
    for key, bone in ulnae.items():
        counts = [len(left_h.crossings(axis.rotate(bone, angle))) for angle in range(91)]
        motion[key] = {"firstCrossingDeg": next((a for a, n in enumerate(counts) if n), None),
                       "crossingPairsByDegree": counts}
    report = {"source": provenance, "neutralShapeSwaps": swaps, "remoteShaftFits": shaft_controls,
              "sameHingeControl": motion, "releaseEligible": False}
    (root / "elbow-neutral-registration.json").write_text(json.dumps(report, indent=2) + "\n")
    for hk, variants in swaps.items():
        print(hk, {uk: r["pairs"] for uk, r in variants.items()})
    for fit in shaft_controls:
        print("shaft", fit["limitMm"], fit["pairedVertices"], fit["elbowLandmarkTravelMm"],
              fit["leftPlacedInMirroredRightFrame"]["pairs"], fit["mirroredRightPlacedInLeftFrame"]["pairs"])
    print("first crossings on same hinge:", {k: m["firstCrossingDeg"] for k, m in motion.items()})


if __name__ == "__main__":
    run()

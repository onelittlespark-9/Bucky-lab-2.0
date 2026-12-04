"""Locate real bone surface crossings that elbow vertex screens can miss."""
import importlib.util
import json
from pathlib import Path

from chest_elbow_surface import surface_hinge
from chest_joint_crossings import BoneSurface, crossing_patch

spec = importlib.util.spec_from_file_location(
    "elbow_contact", Path(__file__).with_name("validate-elbow-surface-hinge.py"))
comparison = importlib.util.module_from_spec(spec)
spec.loader.exec_module(comparison)


def run():
    landmark = comparison.landmark
    root = landmark.fit.ROOT
    out = root / "elbow-triangle-contact.json"
    bones, _ = landmark.fit.read_chest()
    forearms, source = landmark.read_forearms(root / "forearm-source")
    original, wrists = landmark.source_hinges()
    angles = range(91)
    result = {"anglesDeg": list(angles), "source": source, "methods": {"epicondylar": {}, "twoSection": {}},
              "releaseEligible": False}
    for i, side in enumerate("lr"):
        humerus = bones["ta2-1180." + side]
        fixed = BoneSurface(humerus)
        candidate, _ = surface_hinge(comparison.closed_mesh(humerus), original[i], wrists[i], side)
        for stem in ("ta2-1210.", "ta2-1230."):
            name = stem + side
            forearm = forearms[name]
            comparison.closed_mesh(forearm)  # paired checks require true bone surfaces
            neutral_pairs = fixed.crossings(forearm)
            neutral = set(map(tuple, neutral_pairs.tolist()))
            for label, axis in (("epicondylar", original[i]), ("twoSection", candidate)):
                frames = {}
                for angle in angles:
                    posed = axis.rotate(forearm, angle)
                    pairs = fixed.crossings(posed) if angle else neutral_pairs
                    frames[angle] = crossing_patch(humerus, pairs, neutral)
                summary = {"neutralPairs": len(neutral),
                           "firstNewPairDeg": next((a for a, row in frames.items()
                                                   if row["newPairsAgainstNeutral"]), None),
                           "firstNewFixedFaceDeg": next((a for a, row in frames.items()
                                                        if row["newFixedFacesAgainstNeutral"]), None),
                           "maxNewPairs": max(row["newPairsAgainstNeutral"] for row in frames.values())}
                result["methods"][label][name] = {"summary": summary, "samples": frames}
                print(f"{label} {name}: {summary}", flush=True)
    result["candidateHasNoNewCrossings"] = not any(
        row["summary"]["maxNewPairs"] for row in result["methods"]["twoSection"].values())
    out.write_text(json.dumps(result, indent=2) + "\n")
    return result["candidateHasNoNewCrossings"]


if __name__ == "__main__":
    raise SystemExit(0 if run() else 2)

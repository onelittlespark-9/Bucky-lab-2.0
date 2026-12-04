"""Compare a smoother mesh-derived shell throughout the shoulder motion.

This is a discrete offline screen, never a claim about every intervening angle
or the fidelity of a clinical radiograph. Requires SciPy, trimesh and scikit-image.
"""
import argparse
from hashlib import sha256
import importlib.util
import json
from pathlib import Path

import numpy as np
from chest_fit_collisions import count_crossings
from chest_forearm_review import FOREARM_BONES, read_forearms, support_forearm_skin
from chest_motion_shell import edge_normal_stats, neutral_shell
from shoulder_girdle_fit import deform_girdle_skin, extract_closed_shell, shoulder_chain

spec = importlib.util.spec_from_file_location(
    "offline_chest_fit", Path(__file__).with_name("fit-lateral-chest-review.py")
)
fit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fit)
MOTION_ANGLES = (0, 40, 80, 120, 165)


def review(out, angles, skip_crossings=False, export_pair=False, export_browser_review=False, include_forearms=False):
    if not out.resolve().is_relative_to(fit.ROOT.resolve()):
        raise ValueError("Motion output must stay in the offline review directory")
    _, faces, joints, weights, geometry, meta, samples, skin = fit.load_fit_inputs()
    forearm_source = None
    if include_forearms:
        forearms, forearm_source = read_forearms(fit.ROOT / "forearm-source")
        if set(forearms).intersection(geometry):
            raise ValueError("Forearm labels must not duplicate chest anatomy")
        bones = {name: geometry[name] for name in meta["bones"]}
        bones.update(forearms)
        geometry = {**bones, **{name: geometry[name] for name in meta["muscles"]}}
        meta = {**meta, "bones": list(bones),
                "materials": ["bone"] * len(bones) + meta["materials"][len(meta["bones"]):]}
        rng = np.random.default_rng(2051)
        samples.update({name: fit.sample_structure(xyz, rng, name) for name, xyz in forearms.items()})
        skin = support_forearm_skin(skin, weights, forearms)
    out.mkdir(parents=True, exist_ok=True)
    if export_browser_review:
        for name in ("rest", "raised"):
            (out / f"{name}-review.json").unlink(missing_ok=True)
    results = []
    review_hashes = {}
    for angle in angles:
        posed_samples = samples.copy()
        posed_geometry = geometry.copy()
        if angle == 0:
            posed = skin
        else:
            chains = [shoulder_chain(geometry, joints[i, 0], side, angle) for i, side in enumerate("lr")]
            posed = deform_girdle_skin(skin, weights, faces, chains, samples, angle)
            for i, chain in enumerate(chains):
                if include_forearms:
                    side = "lr"[i]
                    # Both distal bones inherit the humeral rigid transform.
                    # No elbow flexion or forearm pronation is simulated.
                    chain.update({name: chain["ta2-1180." + side]
                                  for name in FOREARM_BONES if name.endswith("." + side)})
                for name, move in chain.items():
                    posed_samples[name] = move(samples[name])
                    posed_geometry[name] = move(geometry[name])
        shell, shape = neutral_shell(posed, faces)
        if angle in {0, 165}:
            previous, _ = extract_closed_shell(posed, faces)
            shape["baselineMeanEdgeAngleDegrees"] = edge_normal_stats(previous)
        shape["meanEdgeAngleDegrees"] = edge_normal_stats(shell)
        geometry_screen = fit.assess(shell.vertices, shell.faces, posed_samples)
        if include_forearms:
            full_vertices = {}
            for name in FOREARM_BONES:
                vertices = np.unique(posed_geometry[name].reshape(-1, 3), axis=0)
                count = int(shell.contains(vertices).sum())
                full_vertices[name] = {"inside": count, "total": len(vertices)}
            geometry_screen["forearmVertices"] = full_vertices
            geometry_screen["geometryGate"] &= all(v["inside"] == v["total"] for v in full_vertices.values())
        shape["crossings"] = None if skip_crossings else count_crossings(shell.vertices, shell.faces)
        shape["passed"] = (
            geometry_screen["geometryGate"]
            and shape["components"] == 1 and abs(shape["signedVolumeErrorPercent"]) <= 2
            and shape["crossings"] == 0
        )
        if (export_pair or export_browser_review) and angle in {0, 165} and (export_pair or shape["passed"]):
            label = "rest" if angle == 0 else "raised"
            pack = fit.review_pack(shell.vertices, shell.faces, posed_geometry, len(meta["bones"]))
            (out / f"{label}-review.bin").write_bytes(pack)
            review_hashes[label] = sha256(pack).hexdigest()
        data = {"angleDegrees": angle, "shell": shape, "containment": geometry_screen}
        results.append(data)
        print(json.dumps({"angleDegrees": angle, **shape,
                          "outsideTolerance": geometry_screen.get("failures", []),
                          **({"forearmVertices": geometry_screen["forearmVertices"]} if include_forearms else {})}), flush=True)
    report = {"referencePackSha256": meta["binarySha256"], "angles": results,
              "discreteScreenPassed": set(MOTION_ANGLES).issubset(angles) and all(v["shell"]["passed"] for v in results),
              "releaseEligible": False, **({"forearmSource": forearm_source} if include_forearms else {})}
    (out / "motion-validation.json").write_text(json.dumps(report, indent=2) + "\n")
    if export_pair:
        (out / "lateral-fit.json").write_text(json.dumps({
            "referencePackSha256": meta["binarySha256"], "reviewShell": "volume-matched",
            "shoulderModel": "coupled-girdle", "provisionalScreenPassed": False,
            "reviewPackSha256": review_hashes,
        }, indent=2) + "\n")
    if export_browser_review and report["discreteScreenPassed"]:
        for angle, label in ((0, "rest"), (165, "raised")):
            # The browser pack replaces the full source model, not just its
            # surface. Never publish these generated assets under public/.
            geometry = next(v for v in results if v["angleDegrees"] == angle)
            review_metadata = {
                **{key: meta[key] for key in ("region", "bones", "muscles", "materials", "displayY", "licence") if key in meta},
                "sourceKind": "lateral-pose-review",
                "binarySha256": review_hashes[label],
                **({"forearmSource": forearm_source} if include_forearms else {}),
                "poseReview": {
                    "schema": 1, "angleDegrees": angle, "releaseEligible": False,
                    "referencePackSha256": meta["binarySha256"],
                    "crossings": geometry["shell"]["crossings"],
                    "signedVolumeErrorPercent": geometry["shell"]["signedVolumeErrorPercent"],
                    "geometryGate": geometry["containment"]["geometryGate"],
                },
            }
            (out / f"{label}-review.json").write_text(json.dumps(review_metadata, indent=2) + "\n")
    return report["discreteScreenPassed"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=fit.ROOT / "motion-review")
    parser.add_argument("--angles", type=int, nargs="+", default=MOTION_ANGLES)
    parser.add_argument("--skip-crossings", action="store_true", help="faster iteration; cannot pass")
    parser.add_argument("--export-pair", action="store_true", help="write 0°/165° packs for offline room and X-ray comparison")
    parser.add_argument("--export-browser-review", action="store_true", help="write browser import manifests only after the full geometry screen")
    parser.add_argument("--include-forearms", action="store_true", help="require source radius/ulna containment in addition to the chest screen")
    args = parser.parse_args()
    if any(angle < 0 or angle > 180 for angle in args.angles):
        parser.error("angle must be between 0 and 180 degrees")
    if args.export_pair and not {0, 165}.issubset(args.angles):
        parser.error("--export-pair requires 0° and 165°")
    if args.export_browser_review and (args.skip_crossings or not set(MOTION_ANGLES).issubset(args.angles)):
        parser.error("--export-browser-review requires the full five-angle screen")
    raise SystemExit(0 if review(args.out, args.angles, args.skip_crossings, args.export_pair,
                                 args.export_browser_review, args.include_forearms) else 2)

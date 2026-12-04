"""Screen an actual DVC/MakeHuman elbow hinge, offline only; no authorisation to import."""
import argparse
import importlib.util
from hashlib import sha1, sha256
import json
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import cKDTree

from chest_elbow_flexion import make_hinge
from chest_fit_collisions import count_crossings
from chest_forearm_review import read_forearms, support_forearm_skin
from chest_motion_shell import neutral_shell
from shoulder_girdle_fit import deform_girdle_skin, shoulder_chain

spec = importlib.util.spec_from_file_location("chest_fit", Path(__file__).with_name("fit-lateral-chest-review.py"))
fit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fit)


def humeral_contact(bones, forearms, hinges, angles):
    """Test new bony intrusion before carrying the entire elbow by the shoulder."""
    result = {angle: {} for angle in angles}
    for side, hinge in zip("lr", hinges, strict=True):
        tris = bones["ta2-1180." + side].reshape(-1, 3)
        humerus = trimesh.Trimesh(tris, np.arange(len(tris)).reshape(-1, 3))
        if not humerus.is_watertight or not humerus.is_winding_consistent or humerus.volume <= 0:
            raise ValueError("Humeral contact requires a closed, oriented surface")
        for name, xyz in forearms.items():
            if not name.endswith("." + side):
                continue
            vertices = np.unique(xyz.reshape(-1, 3), axis=0)
            neutral = humerus.contains(vertices)
            for angle in angles:
                inside = humerus.contains(hinge.rotate(vertices, angle))
                result[angle][name] = {"insideHumerus": int(inside.sum()), "neutralInside": int(neutral.sum()),
                                       "newIntrudingVertices": int((inside & ~neutral).sum()), "total": len(vertices)}
    return result


def source_hinges():
    index = (fit.ROOT / "dvc-index.json").read_bytes()
    if sha1(f"blob {len(index)}\0".encode() + index).hexdigest() != "0dd567ae92268daa59fb232b07467de93e9011d4":
        raise ValueError("DVC landmark index integrity failure")
    skeleton_index = json.loads(index)
    landmarks = skeleton_index["landmarks"]
    if not all(landmarks[i]["bone"] == "ta2-1180.l" for i in ("1207", "1209")):
        raise ValueError("The hinge requires both source humeral epicondyles")
    left = np.array([landmarks[i]["p"] for i in ("1207", "1209")]) * 1000
    wrist = np.array(json.loads((fit.ROOT/"makehuman-fit/fit-report.json").read_text())["targetJointsMm"])[:, 2]
    hinges = [make_hinge(left * np.array([1 if side == "l" else -1, 1, 1]), wrist[i])
              for i, side in enumerate("lr")]
    return hinges, wrist


def run(output, shoulders, angles, contact_only=False):
    if not output.resolve().is_relative_to(fit.ROOT.resolve()):
        raise ValueError("Keep diagnostic output out of the deployable bundle")
    _, faces, joints, weights, bones, meta, samples, skin = fit.load_fit_inputs()
    forearms, source = read_forearms(fit.ROOT / "forearm-source")
    hinges, wrist = source_hinges()
    np.testing.assert_allclose(np.array([h.pivot for h in hinges]), joints[:, 1], atol=1e-6)
    output.mkdir(parents=True, exist_ok=True)
    contact = humeral_contact(bones, forearms, hinges, angles)
    (output / "humeral-contact.json").write_text(json.dumps(contact, indent=2) + "\n")
    print(json.dumps({"humeralContact": contact}), flush=True)
    if contact_only:
        return all(not x["newIntrudingVertices"] for at_angle in contact.values() for x in at_angle.values())
    base_skin = support_forearm_skin(skin, weights, forearms)
    rng = np.random.default_rng(2051)
    samples.update({n: fit.sample_structure(g, rng, n) for n, g in forearms.items()})
    rows = []
    names = [*meta["bones"], *forearms]
    for old in output.glob("shoulder-*-elbow-*-research.bin"):
        old.unlink()
    for shoulder in shoulders:
        chains = [shoulder_chain(bones, joints[i, 0], side, shoulder) for i, side in enumerate("lr")]
        for flexion in angles:
            posed_skin = base_skin.copy()
            posed_samples = samples.copy()
            posed_forearms = forearms.copy()
            posed_bones = {name: bones[name] for name in meta["bones"]}
            metrics = {}
            for i, side in enumerate("lr"):
                hinge = hinges[i]
                hum = chains[i]["ta2-1180." + side]
                local = weights[:, i] > weights[:, 1-i]
                local_angles = hinge.skin_angle(base_skin[local], weights[local, i], flexion)
                posed_skin[local] = hinge.rotate(base_skin[local], local_angles)
                for name, move in chains[i].items():
                    posed_samples[name] = move(samples[name])
                    posed_bones[name] = move(bones[name])
                distal_bones = {n: g for n, g in forearms.items() if n.endswith("." + side)}
                for name, g in distal_bones.items():
                    posed_forearms[name] = hum(hinge.rotate(g, flexion))
                    posed_samples[name] = hum(hinge.rotate(samples[name], flexion))
                before = np.concatenate(list(distal_bones.values())).reshape(-1, 3)[::59]
                after = np.concatenate([posed_forearms[n] for n in distal_bones]).reshape(-1, 3)[::59]
                distances = lambda p: np.linalg.norm(p[1:] - p[:-1], axis=1)
                np.testing.assert_allclose(distances(after), distances(before), atol=1e-8)
                radial = wrist[i] - hinge.pivot
                radial -= np.dot(radial, hinge.axis)*hinge.axis
                end = hinge.pivot + radial
                bent = hum(hinge.rotate(end, flexion)) - hum(hinge.pivot)
                straight = hum(end) - hum(hinge.pivot)
                angle = np.degrees(np.arccos(np.clip(np.dot(bent, straight)
                          / np.linalg.norm(bent) / np.linalg.norm(straight), -1., 1.)))
                np.testing.assert_allclose(angle, flexion, atol=2e-6)
                metrics[side] = {"realisedFlexionDeg": float(angle),
                                 "wristTravelMm": float(np.linalg.norm(bent - straight))}
            if shoulder:
                posed_skin = deform_girdle_skin(posed_skin, weights, faces, chains, samples, shoulder)
            shell, shape = neutral_shell(posed_skin, faces)
            containment = fit.assess(shell.vertices, shell.faces, posed_samples)
            vertices = {}
            for name, xyz in posed_forearms.items():
                points = np.unique(xyz.reshape(-1, 3), axis=0)
                mask = shell.contains(points)
                nearest = cKDTree(shell.vertices).query(points[~mask])[0] if not mask.all() else [0.]
                vertices[name] = {"inside": int(mask.sum()), "total": len(points),
                                  "maxOutsideNearestVertexMm": float(np.max(nearest))}
            crossings = count_crossings(shell.vertices, shell.faces)
            contact_clear = not any(v["newIntrudingVertices"] for v in contact[flexion].values())
            passed = (contact_clear and containment["geometryGate"] and crossings == 0
                      and shape["components"] == 1 and abs(shape["signedVolumeErrorPercent"]) <= 2
                      and all(v["inside"] == v["total"] for v in vertices.values()))
            row = {"shoulderDeg": shoulder, "elbowDeg": flexion, "hinges": metrics,
                   "passed": bool(passed), "humeralContactClear": contact_clear, "shellCrossings": crossings, "shell": shape,
                   "sampleFailures": containment.get("failures", []), "forearmVertices": vertices}
            if passed and flexion:
                # Only a passing nonzero bend produces an offline, shared
                # ray-tracer pack; no browser metadata is ever written here.
                geometry = {**posed_bones, **posed_forearms, **{name: bones[name] for name in meta["muscles"]}}
                payload = fit.review_pack(shell.vertices, shell.faces, geometry, len(names))
                file = f"shoulder-{shoulder}-elbow-{flexion}-research.bin"
                (output / file).write_bytes(payload)
                row["offlinePack"] = {"file": file, "sha256": sha256(payload).hexdigest()}
            print(json.dumps(row), flush=True)
            rows.append(row)
    (output / "elbow-flexion.json").write_text(json.dumps({
        "source": source, "screen": rows, "releaseEligible": False,
        "registration": {"region": meta["region"], "bones": names, "muscles": meta["muscles"],
                         "materials": ["bone"] * len(names) + meta["materials"][len(meta["bones"]):],
                         "displayY": meta["displayY"]},
        "notes": "Rigid shared hinge with blended skin. No pronation, tendon model, browser integration or clinical qualification."
    }, indent=2) + "\n")
    return all(r["passed"] for r in rows)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out", type=Path, default=fit.ROOT/"elbow-flexion")
    p.add_argument("--shoulders", type=int, nargs="+", default=[0, 165])
    p.add_argument("--angles", type=int, nargs="+", default=[0, 30, 60, 90])
    p.add_argument("--contact-only", action="store_true", help="fast screening of source elbow bone intrusion")
    args = p.parse_args()
    if not all(0 <= x <= 165 for x in args.shoulders) or not all(0 <= x <= 90 for x in args.angles):
        p.error("Angles outside the tested research ranges")
    raise SystemExit(0 if run(args.out, args.shoulders, args.angles, args.contact_only) else 2)

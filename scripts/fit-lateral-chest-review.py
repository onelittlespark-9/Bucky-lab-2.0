"""Fit an experimental MakeHuman chest and pose the same registered geometry.

Offline only. Requires numpy, scipy, trimesh and rtree; first run the rest-body
fitter and acquire the hash-verified DVC/BodyParts3D chest pack. No CT volumes.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
import trimesh

from chest_fit_collisions import shoulder_crossing_report
from shoulder_girdle_fit import deform_girdle_skin, extract_closed_shell, shoulder_chain

ROOT = Path("build/radregistry-source-review")
ORIGIN = np.array([0., 1290., 0.])
SAMPLE_COUNT = 480
MIN_CONTAINMENT = .99
HUMERI = ("ta2-1180.l", "ta2-1180.r")
REQUIRED = {
    "lung_l", "lung_r", "heart", "diaphragm", "trachea", "aorta",
    "ta2-1130.m", "ta2-1143.l", "ta2-1143.r", "ta2-1168.l", "ta2-1168.r",
    *HUMERI,
}


def smoothstep(value):
    t = np.clip(value, 0, 1)
    return t * t * (3 - 2 * t)


def arm_weights(rest, path):
    """Use the original rig's arm weights; clavicle and trunk stay on the body."""
    weights = np.zeros((len(rest), 2))
    total = np.zeros(len(rest))
    entries = json.loads(path.read_text())["weights"]
    for name, rows in entries.items():
        joint = np.asarray(rows)
        if not joint.size:
            continue
        np.add.at(total, joint[:, 0].astype(int), joint[:, 1])
        stem, _, side = name.rpartition(".")
        if side not in {"L", "R"} or not stem.startswith(
            ("upperarm", "lowerarm", "wrist", "finger", "metacarpal")
        ):
            continue
        np.add.at(weights[:, int(side == "R")], joint[:, 0].astype(int), joint[:, 1])
    weights /= np.where(total > 0, total, 1)[:, None]
    if not np.isfinite(weights).all() or weights.min() < 0 or weights.sum(axis=1).max() > 1.0001:
        raise ValueError("Invalid MakeHuman arm weights")
    return weights


def fit_skin(rest, weights, joints):
    """Prototype surface correction in DVC millimetres; do not warp the organs."""
    skin = rest.copy()
    y = rest[:, 1]
    torso = (
        smoothstep((y - 960) / 80)
        * smoothstep((1490 - y) / 75)
        * (1 - smoothstep((weights.sum(axis=1) - .1) / .8))
    )
    skin[:, 0] *= 1 + .17 * torso
    anterior = smoothstep((rest[:, 2] + 5) / 65)
    skin[:, 2] += torso * (-40 + .18 * rest[:, 2] + 27 * anterior)
    # Widen arm skin around the fitted humeral axis, not around the world origin.
    for i, (shoulder, elbow) in enumerate(joints):
        axis = elbow - shoulder
        axis /= np.linalg.norm(axis)
        d = rest - shoulder
        d -= np.outer(d @ axis, axis)
        skin += d * (.20 * weights[:, i, None])
    return skin


def turn(points, pivot, angle):
    """Same forward shoulder rotation for bone and skin, in source coordinates."""
    result = points - pivot
    c, s = np.cos(angle), np.sin(angle)
    y = result[..., 1].copy()
    z = result[..., 2].copy()
    result[..., 1] = y * c - z * s
    result[..., 2] = y * s + z * c
    return result + pivot


def pose_skin(skin, weights, shoulders, degrees):
    # An angular blend avoids the collapsed cross-section of linear position
    # blending halfway through a large rotation. Never apply two arm turns.
    result = skin.copy()
    for i, shoulder in enumerate(shoulders):
        mask = (weights[:, i] > weights[:, 1 - i])
        factor = smoothstep(weights[mask, i])
        result[mask] = turn(skin[mask], shoulder, -np.deg2rad(degrees) * factor)
    return result


def read_chest():
    path = ROOT / "chest-review"
    data = (path / "chest.bin").read_bytes()
    meta = json.loads((path / "chest.json").read_text())
    if sha256(data).hexdigest() != meta["binarySha256"]:
        raise ValueError("Registered chest hash mismatch")
    magic, count, layer_count, bone_count = np.frombuffer(data[:16], dtype="<u4")
    names = meta["bones"] + meta["muscles"]
    if (magic != 0x32474D52 or len(data) != 16 + count * 40 or layer_count != len(names)
            or bone_count != len(meta["bones"]) or len(set(names)) != len(names)
            or not (REQUIRED | {"skin"}).issubset(names)):
        raise ValueError("Incomplete registered chest anatomy")
    triangles = np.frombuffer(
        data, offset=16, dtype=[("layer", "<u4"), ("xyz", "<f4", (3, 3))]
    )
    if set(triangles["layer"]) != set(range(layer_count)) or not np.isfinite(triangles["xyz"]).all():
        raise ValueError("Invalid source triangles")
    geometry = {label: triangles["xyz"][triangles["layer"] == i].astype(float) + ORIGIN
                for i, label in enumerate(names)}
    return geometry, meta


def sample_structure(xyz, rng, label):
    areas = np.linalg.norm(np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0]), axis=1)
    if len(xyz) == 0 or not np.isfinite(areas.sum()) or areas.sum() <= 0:
        raise ValueError(f"{label}: no measurable anatomical surface")
    chosen = xyz[rng.choice(len(xyz), SAMPLE_COUNT, p=areas / areas.sum())]
    uv = rng.random((SAMPLE_COUNT, 2))
    uv[uv.sum(axis=1) > 1] = 1 - uv[uv.sum(axis=1) > 1]
    return chosen[:, 0] + uv[:, :1] * (chosen[:, 1] - chosen[:, 0]) + uv[:, 1:] * (chosen[:, 2] - chosen[:, 0])


def sample_surfaces(geometry, seed):
    rng = np.random.default_rng(seed)
    result = {label: sample_structure(xyz, rng, label) for label, xyz in geometry.items()
              if label in REQUIRED or "rib." in label or "vertebra-t" in label}
    if len(result) < 40:
        raise ValueError("Incomplete rib/spinal coverage")
    return result


def assess(skin, faces, samples, baseline=None):
    mesh = trimesh.Trimesh(skin, faces, process=False)
    used = np.unique(faces)
    closed = bool(mesh.is_watertight and mesh.is_winding_consistent and mesh.volume > 0)
    report = {"closedAndOriented": closed, "structures": {}, "geometryGate": False}
    if not closed or not np.isfinite(skin[used]).all():
        return report
    areas = mesh.area_faces
    report["nondegenerate"] = bool(np.min(areas) > 1e-6)
    if baseline is not None:
        ratio = areas / np.maximum(baseline, 1e-6)
        report["areaRatioP01P99"] = np.quantile(ratio, [.01, .99]).tolist()
        report["areaOutliers"] = int(np.count_nonzero((ratio < .2) | (ratio > 4)))
    # Deterministic point-in-mesh tests. The same surface samples are
    # transformed with the same bone matrix; don't give the raised pose an easier draw.
    for label, points in samples.items():
        enclosed = int(mesh.contains(points).sum())
        report["structures"][label] = enclosed
    report["failures"] = [label for label, total in report["structures"].items()
                          if total / SAMPLE_COUNT < MIN_CONTAINMENT]
    report["geometryGate"] = report["nondegenerate"] and not report["failures"] and not report.get("areaOutliers")
    return report


def load_fit_inputs():
    fit = ROOT / "makehuman-fit"
    with np.load(fit / "rest-body.npz", allow_pickle=False) as archive:
        rest, faces = archive["vertices"].astype(float), archive["faces"]
    joints = np.array(json.loads((fit / "fit-report.json").read_text())["targetJointsMm"])[:, :2]
    weights = arm_weights(rest, ROOT / "makehuman/default_weights.mhw")
    geometry, meta = read_chest()
    samples = sample_surfaces(geometry, seed=9739)
    skin = fit_skin(rest, weights, joints)
    return rest, faces, joints, weights, geometry, meta, samples, skin


def review_pack(vertices, faces, structures, bone_count):
    header = np.array([0x32474D52, 0, len(structures), bone_count], dtype="<u4")
    pack = []
    for layer, (label, xyz) in enumerate(structures.items()):
        if label == "skin":
            xyz = vertices[faces]
        data = np.empty(len(xyz), dtype=[("layer", "<u4"), ("xyz", "<f4", (3, 3))])
        data["layer"], data["xyz"] = layer, xyz - ORIGIN
        pack.append(data)
    header[1] = sum(map(len, pack))
    packed = b"".join([header.tobytes(), *(block.tobytes() for block in pack)])
    return packed


def run(out, degrees, coupled=False, repair=False):
    if not out.resolve().is_relative_to(ROOT.resolve()):
        raise ValueError("Review assets must stay in the offline review directory")
    rest, faces, joints, weights, geometry, meta, samples, skin = load_fit_inputs()
    report = {
        "schema": 1, "status": "offline experiment; not eligible for deployment",
        "referencePackSha256": meta["binarySha256"],
        "samplesPerStructure": SAMPLE_COUNT, "minimumContainment": MIN_CONTAINMENT,
        "raisedAngleDegrees": degrees,
        "shoulderModel": "coupled-girdle" if coupled else "humeri-only",
        "initialFit": assess(rest, faces, samples), "rest": assess(skin, faces, samples),
    }
    raised_samples = samples.copy()
    raised_geometry = geometry.copy()
    if coupled:
        chains = [shoulder_chain(geometry, joints[i, 0], side, degrees) for i, side in enumerate("lr")]
        for chain in chains:
            for name, motion in chain.items():
                raised_samples[name] = motion(samples[name])
                raised_geometry[name] = motion(geometry[name])
        raised = deform_girdle_skin(skin, weights, faces, chains, samples, degrees)
    else:
        raised = pose_skin(skin, weights, joints[:, 0], degrees)
        for name, pivot in zip(HUMERI, joints[:, 0], strict=True):
            raised_samples[name] = turn(samples[name], pivot, -np.deg2rad(degrees))
            raised_geometry[name] = turn(geometry[name], pivot, -np.deg2rad(degrees))
    report["raised"] = assess(raised, faces, raised_samples, trimesh.Trimesh(skin, faces, process=False).area_faces)
    report["nonAdjacentSkinCrossings"] = {
        "rest": shoulder_crossing_report(skin, faces, skin),
        "raised": shoulder_crossing_report(raised, faces, skin),
    }
    report["humeralShaftClearanceMm"] = {}
    # Only the shaft distal to the first 55 mm should clear both apices.
    apex = max(geometry["lung_l"][..., 1].max(), geometry["lung_r"][..., 1].max())
    for i, name in enumerate(HUMERI):
        ray = joints[i, 1] - joints[i, 0]
        ray /= np.linalg.norm(ray)
        shaft = ((geometry[name] - joints[i, 0]) @ ray) > 55
        report["humeralShaftClearanceMm"][name] = round(float(raised_geometry[name][shaft, 1].min() - apex), 1)
    report["provisionalScreenPassed"] = (
        report["rest"]["geometryGate"] and report["raised"]["geometryGate"]
        and min(report["humeralShaftClearanceMm"].values()) > 0
        and not any(v["total"] for v in report.get("nonAdjacentSkinCrossings", {}).values())
    )
    report["limitations"] = [
        "Skin crossing screen excludes coplanar overlaps, boundary contacts and adjacent faces.",
        ("The humeri, clavicles and scapulae move, but simplified axes do not capture full 3D scapulothoracic motion."
         if coupled else "Humeri move; scapulae, clavicles and torso remain fixed."),
        "Forearm and hand bones are not in the chest source pack.",
        "Coordinates and fit are source-specific, not clinical geometry qualification.",
    ]
    out.mkdir(parents=True, exist_ok=True)
    report["reviewPackSha256"] = {}
    report["reviewShell"] = "re-extracted" if repair else "rigged"
    if repair:
        report["reExtractedShell"] = {}
    poses = (("rest", skin, geometry, samples), ("raised", raised, raised_geometry, raised_samples))
    for name, vertices, structures, active_samples in poses:
        skin_faces = faces
        if repair:
            closed_mesh, stats = extract_closed_shell(vertices, faces)
            vertices, skin_faces = closed_mesh.vertices, closed_mesh.faces
            stats.update(assess(vertices, skin_faces, active_samples))
            stats["nonAdjacentCrossings"] = shoulder_crossing_report(vertices, skin_faces, vertices)["total"]
            stats["shellScreenPassed"] = (stats["geometryGate"] and stats["closedComponents"] == 1
                                          and abs(stats["volumeChangePercent"]) <= 8
                                          and stats["nonAdjacentCrossings"] == 0)
            report["reExtractedShell"][name] = stats
        packed = review_pack(vertices, skin_faces, structures, len(meta["bones"]))
        (out / f"{name}-review.bin").write_bytes(packed)
        report["reviewPackSha256"][name] = sha256(packed).hexdigest()
    (out / "lateral-fit.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))
    return report["provisionalScreenPassed"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "lateral-fit-review")
    parser.add_argument("--degrees", type=float, default=165)
    parser.add_argument("--coupled-girdle", action="store_true")
    parser.add_argument("--extract-shell", action="store_true", help="try a new outer skin surface; requires scikit-image")
    args = parser.parse_args()
    if not 135 <= args.degrees <= 180:
        parser.error("test a raised-arm angle between 135 and 180 degrees")
    raise SystemExit(0 if run(args.out, args.degrees, args.coupled_girdle, args.extract_shell) else 2)

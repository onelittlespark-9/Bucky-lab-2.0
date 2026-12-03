"""Offline containment check for the candidate fitted skin; not a clinical test.

Requires numpy, trimesh and rtree. Run fit-makehuman-review.py and pack the
registered chest review asset first. Failing containment must never silently
turn a candidate into the room or attenuation source.
"""
from hashlib import sha256
from pathlib import Path
import json
import re

import numpy as np
import trimesh

ROOT = Path("build/radregistry-source-review")
SOURCE = ROOT / "chest-review"
bytestream = (SOURCE / "chest.bin").read_bytes()
metadata = json.loads((SOURCE / "chest.json").read_text())
if sha256(bytestream).hexdigest() != metadata["binarySha256"]:
    raise ValueError("Chest geometry does not match its registered source")
magic, count, layers, _ = np.frombuffer(bytestream[:16], dtype="<u4")
names = metadata["bones"] + metadata["muscles"]
if magic != 0x32474D52 or len(bytestream) != 16 + count * 40 or layers != len(names):
    raise ValueError("Malformed registered chest pack")
triangles = np.frombuffer(
    bytestream, offset=16, dtype=np.dtype([("layer", "<u4"), ("xyz", "<f4", (3, 3))])
)
required = {"heart", "lung_l", "lung_r", "ta2-1143.l", "ta2-1143.r", "ta2-1180.l", "ta2-1180.r"}
if not required.issubset(names):
    raise ValueError("Missing source organs or shoulder bones")
wanted = required | {n for n in names if re.search(r"rib\.|vertebra-t", n)}
if len(wanted) < 35:
    raise ValueError("Incomplete thoracic skeletal coverage")

fit = ROOT / "makehuman-fit"
skin = trimesh.load(fit / "rest-body.obj", force="mesh", process=True)
closed = bool(skin.is_watertight and skin.is_winding_consistent and skin.volume > 0)
report = {
    "schema": 1,
    "source": metadata["source"],
    "skinSha256": sha256((fit / "rest-body.obj").read_bytes()).hexdigest(),
    "closedAndOriented": closed,
    "reviewThreshold": 0.99,
    "structures": {},
    "limitations": "Rest-pose sampled containment only; not evidence of articulation or clinical quality.",
}

if closed:
    rng = np.random.default_rng(3139)
    for i, label in enumerate(names):
        if label not in wanted:
            continue
        xyz = triangles["xyz"][triangles["layer"] == i].astype(float)
        # The chest pack has the fixed origin [0,1290,0] in the millimetre source
        # frame used by the skin fitter. Use equal-area samples, not mesh order.
        area = np.linalg.norm(np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0]), axis=1)
        if not len(xyz) or not np.isfinite(xyz).all() or area.sum() <= 0:
            raise ValueError(f"{label}: invalid source surface")
        chosen = xyz[rng.choice(len(xyz), 240, p=area / area.sum())]
        uv = rng.random((240, 2))
        uv[uv.sum(axis=1) > 1] = 1 - uv[uv.sum(axis=1) > 1]
        points = chosen[:, 0] + uv[:, :1] * (chosen[:, 1] - chosen[:, 0]) + uv[:, 1:] * (chosen[:, 2] - chosen[:, 0])
        points[:, 1] += 1290
        enclosed = int(skin.contains(points).sum())
        report["structures"][label] = {"inside": enclosed, "samples": 240, "passed": enclosed / 240 >= 0.99}

failures = [n for n, value in report["structures"].items() if not value["passed"]]
report["failedStructures"] = failures
report["passed"] = closed and len(report["structures"]) == len(wanted) and not failures
(fit / "chest-containment.json").write_text(json.dumps(report, indent=2) + "\n")
print(f"Chest candidate: {len(report['structures'])} structures checked; {len(failures)} outside tolerance; accepted={report['passed']}")
raise SystemExit(0 if report["passed"] else 2)

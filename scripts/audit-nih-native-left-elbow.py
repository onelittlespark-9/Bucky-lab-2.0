"""Offline screening of the bones supplied together in NIH 3DPX-016807 v3.

This is a native source-pose check, not an anatomy registration or flexion test.
Provide four first-party STL downloads with the names and hashes below.
Requires numpy, scipy, trimesh and python-fcl; not part of the runtime.
"""

import argparse
import hashlib
import json
from itertools import combinations
from pathlib import Path

import numpy as np
import trimesh

FILES = {
    "upper-left.stl": ("1058070", "4e683602d1ef86d9a6a0eeb10c619f605eef2020f5e6509ba4319144febf4365"),
    "left-humerus.stl": ("1057850", "ec310c7fd50f8202c12026a3014ebc2b505e1adf4b5a86837ea1a4533aec70ae"),
    "left-radius.stl": ("1057916", "8ff735df96b1f91d10b891a906094e142eda94443694f801200388543475d7eb"),
    "left-ulna.stl": ("1057938", "75c6b447b2b1308690a60abe642648103244dc91b7840088121ba40e7947694f"),
}


def open_pinned(root, name):
    source_id, expected = FILES[name]
    file = root / name
    if hashlib.sha256(file.read_bytes()).hexdigest() != expected:
        raise ValueError(f"Unexpected contents for NIH file {source_id}: {name}")
    return trimesh.load(file, force="mesh", process=True)


def audit(root):
    whole = open_pinned(root, "upper-left.stl")
    components = whole.split(only_watertight=False, repair=False)
    if len(whole.faces) != 476412 or len(components) != 32:
        raise ValueError("The expected native assembly did not split into 32 components.")

    # Use the closed, uniquely matching face count to nominate a component,
    # then compare edge lengths as a shape check invariant to rigid rotation.
    # Matching counts do not establish congruence with separately exported bones.
    identified, results = {}, {}
    for kind in ("humerus", "radius", "ulna"):
        standalone = open_pinned(root, f"left-{kind}.stl")
        (mesh,) = [c for c in components if len(c.faces) == len(standalone.faces)]
        if not mesh.is_watertight:
            raise ValueError(f"Open candidate component: {kind}")
        a, b = np.sort(mesh.edges_unique_length), np.sort(standalone.edges_unique_length)
        scale = np.median(a) / np.median(b)
        error = float(np.quantile(np.abs(a - b * scale), 0.95))
        results[kind] = {
            "faces": len(mesh.faces), "watertight": True,
            "median_edge_scale": float(scale), "scaled_edge_p95_delta": error,
            "standalone_shape_equivalent": bool(abs(scale-1) < .003 and error < .002),
        }
        identified[kind] = mesh

    pairs = {}
    for a, b in combinations(identified, 2):
        manager = trimesh.collision.CollisionManager()
        manager.add_object(a, identified[a])
        hit, contacts = manager.in_collision_single(identified[b], return_data=True)
        pairs[f"{a}:{b}"] = {
            "intersecting_triangles": bool(hit), "contacts": len(contacts),
            "minimum_native_separation": float(manager.min_distance_single(identified[b])),
        }
    return {"assembly_components": len(components), "candidates": results, "source_pose": pairs}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input_directory", type=Path)
    args = parser.parse_args()
    report = audit(args.input_directory)
    print(json.dumps(report, indent=2))
    if any(row["intersecting_triangles"] for row in report["source_pose"].values()):
        raise SystemExit(2)

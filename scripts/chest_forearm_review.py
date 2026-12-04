"""Source-preserving bilateral forearm fit for the lateral chest research pack."""
from hashlib import sha256
import json

import numpy as np
import trimesh
from scipy.spatial import cKDTree

from shoulder_girdle_fit import smoothstep

FOREARM_BONES = tuple(f"ta2-{n}.{side}" for side in "lr" for n in (1210, 1230))
REVISION = "ac52bab01f467660d90e9d846398cba278dae59f"


def read_forearms(root):
    manifest = json.loads((root / "manifest.json").read_text())
    if (manifest["revision"], manifest["licence"], manifest["frame"]) != (
        REVISION, "CC BY-SA 4.0", "DVC global mm"
    ) or tuple(row["name"] for row in manifest["assets"]) != FOREARM_BONES:
        raise ValueError("Unexpected forearm source manifest")
    bones = {}
    for row in manifest["assets"]:
        name = row["name"]
        payload = (root / (name + ".f32")).read_bytes()
        if len(payload) != row["triangles"] * 36 or sha256(payload).hexdigest() != row["sha256"]:
            raise ValueError("Forearm mesh integrity failure: " + name)
        triangles = np.frombuffer(payload, dtype="<f4").reshape(-1, 3, 3).astype(float)
        if not len(triangles) or not np.isfinite(triangles).all():
            raise ValueError("Missing or invalid forearm mesh: " + name)
        points = triangles.reshape(-1, 3)
        mesh = trimesh.Trimesh(points, np.arange(len(points)).reshape(-1, 3))
        if not mesh.is_watertight or not mesh.is_winding_consistent or mesh.volume <= 0:
            raise ValueError("Forearm bone is not a closed, oriented volume: " + name)
        bones[name] = triangles
    return bones, manifest


def support_forearm_skin(skin, weights, bones):
    """Small, local rest-space support where the fitted skin meets source bone.

    Use the paired bony shaft axis for the outward direction so that the
    deformation cannot pull an exposed styloid further through the skin.
    """
    result = skin.copy()
    for i, side in enumerate("lr"):
        xyz = np.unique(np.concatenate([bones[f"ta2-{n}.{side}"].reshape(-1, 3)
                                        for n in (1210, 1230)]), axis=0)
        lo, hi = np.min(xyz[:, 1]), np.max(xyz[:, 1])
        end = xyz[xyz[:, 1] <= lo + 18].mean(axis=0)
        start = xyz[xyz[:, 1] >= hi - 24].mean(axis=0)
        axis = end - start
        axis /= np.linalg.norm(axis)
        q = skin - start
        radial = q - (q @ axis)[:, None] * axis
        radial /= np.maximum(np.linalg.norm(radial, axis=1), 1e-6)[:, None]
        distance = cKDTree(xyz).query(skin)[0]
        blend = (smoothstep((skin[:, 1] - lo + 20) / 18)
                 * smoothstep((hi + 22 - skin[:, 1]) / 20)
                 * smoothstep((weights[:, i] - .4) / .45))
        result += radial * (8 * smoothstep((21 - distance) / 16) * blend)[:, None]
    return result

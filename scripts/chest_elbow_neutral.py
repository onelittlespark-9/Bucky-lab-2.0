"""Mirrored-control helpers for identifying neutral elbow overlap on a source mesh."""
import numpy as np
from scipy.spatial import cKDTree


def reflect_to_left(triangles):
    """Reflect right-sided geometry while preserving outward winding."""
    return triangles[:, [0, 2, 1]] * [-1., 1., 1.]


def matched_rigid_transform(points, targets):
    """Least-squares proper rigid motion, for row-vector coordinates."""
    if points.shape != targets.shape or points.ndim != 2 or points.shape[1] != 3 or len(points) < 3:
        raise ValueError("Expected at least three paired 3D points")
    if not np.isfinite(points).all() or not np.isfinite(targets).all():
        raise ValueError("Expected finite correspondence data")
    p, q = points.mean(axis=0), targets.mean(axis=0)
    u, s, vt = np.linalg.svd((points-p).T @ (targets-q))
    if s[1] < 1e-8:
        raise ValueError("Degenerate rigid-fit correspondences")
    correction = np.eye(3)
    correction[-1, -1] = np.sign(np.linalg.det(u @ vt))
    rotation = u @ correction @ vt
    return rotation, q - p @ rotation


def fit_remote_ulna_shaft(left, reference, limit_mm):
    """Match only the shaft, withholding the whole proximal joint from fit."""
    # Coordinates refer to this pinned registered source pair. The range
    # excludes the wrist, olecranon, trochlear notch and contact region.
    def shaft(x):
        points = np.unique(x.reshape(-1, 3), axis=0)
        return points[(points[:, 1] >= 880.) & (points[:, 1] <= 1050.)]

    p, q = shaft(left), shaft(reference)
    if min(len(p), len(q)) < 12:
        raise ValueError("Too little forearm shaft for a rigid control")
    distance, forward = cKDTree(q).query(p)
    _, backward = cKDTree(p).query(q)
    good = (backward[forward] == np.arange(len(p))) & (distance <= limit_mm)
    x, y = p[good], q[forward[good]]
    if len(x) < 12 or np.ptp(x[:, 1]) < 100:
        raise ValueError("Insufficient reciprocal coverage across the forearm shaft")
    rotation, offset = matched_rigid_transform(x, y)
    residual = np.linalg.norm(x @ rotation + offset - y, axis=1)
    return rotation, offset, {"limitMm": limit_mm, "pairedVertices": len(x),
                              "shaftSpanMm": float(np.ptp(x[:, 1])),
                              "residualRmsMm": float(np.sqrt(np.mean(residual**2))),
                              "rotationDeg": float(np.degrees(
                                  np.arccos(np.clip((np.trace(rotation)-1)/2, -1, 1))))}

"""Minimum-norm contact correction in a plane normal to an elbow hinge."""
from itertools import combinations

import numpy as np


def transverse_plane(axis, distal):
    """Use an orthonormal plane with no lateral shift along the hinge axis."""
    along = distal - axis * np.dot(axis, distal)
    size = np.linalg.norm(along)
    if size < 1e-8:
        raise ValueError("Elbow travel plane is undefined")
    along /= size
    return np.column_stack((along, np.cross(axis, along)))


def minimum_halfplane_offset(normals, lower, max_mm):
    """Project zero onto the intersection of 2D half-planes, or return None.

    The minimum is at zero, on a single active line, or at a pairwise
    intersection. Using these exact 2D candidates avoids an optimizer
    silently returning an infeasible point. Bound applies to the norm,
    not separately to each component.
    """
    normals, lower = np.asarray(normals, dtype=float), np.asarray(lower, dtype=float)
    if normals.ndim != 2 or normals.shape[1] != 2 or lower.shape != (len(normals),):
        raise ValueError("Mismatched two-dimensional constraints")
    if (not np.isfinite(normals).all() or not np.isfinite(lower).all()
            or not np.isfinite(max_mm) or max_mm < 0):
        raise ValueError("Nonfinite constraint or invalid motion bound")
    if np.all(lower <= 1e-9):
        return np.zeros(2)
    length = np.linalg.norm(normals, axis=1)
    tiny = length < 1e-8
    if np.any(tiny & (lower > 1e-9)):
        return None
    A, b = normals[~tiny], lower[~tiny]
    single = A * (b / (length[~tiny]**2))[:, None]
    ix = np.array(list(combinations(range(len(A)), 2)), dtype=int).reshape(-1, 2)
    a, c = A[ix[:, 0]], A[ix[:, 1]]
    det = a[:, 0] * c[:, 1] - a[:, 1] * c[:, 0]
    viable = np.abs(det) > 1e-8
    i, j = ix[viable].T
    aa, cc, denom = a[viable], c[viable], det[viable]
    both = np.column_stack(((b[i] * cc[:, 1] - aa[:, 1] * b[j]) / denom,
                            (aa[:, 0] * b[j] - b[i] * cc[:, 0]) / denom))
    candidates = np.vstack((single, both))
    size = np.linalg.norm(candidates, axis=1)
    candidates = candidates[size <= max_mm + 1e-9]
    size = size[size <= max_mm + 1e-9]
    feasible = np.all(candidates @ A.T >= b - 1e-8, axis=1)
    return candidates[feasible][np.argmin(size[feasible])] if np.any(feasible) else None


def interpolate_track(angle, controls):
    """Never interpolate through an unsolved keyframe or extrapolate."""
    if angle in controls:
        return controls[angle]
    keys = sorted(controls)
    for a, b in zip(keys[:-1], keys[1:], strict=True):
        if a < angle < b:
            if controls[a] is None or controls[b] is None:
                return None
            t = (angle - a) / (b - a)
            return (1 - t) * controls[a] + t * controls[b]
    return None

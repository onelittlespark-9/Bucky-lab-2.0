"""Offline similarity registration from a companion radius, never from contact."""
from itertools import product

import numpy as np
from scipy.spatial import cKDTree

from chest_elbow_neutral import matched_rigid_transform


def register_companion_radius(source, target):
    """Fit one proper transform; no independent donor-ulna movement."""
    p0, q0 = source.mean(axis=0), target.mean(axis=0)
    _, _, p_axes = np.linalg.svd(source - p0, full_matrices=False)
    _, _, q_axes = np.linalg.svd(target - q0, full_matrices=False)
    l1 = np.ptp((source - p0) @ p_axes[0])
    l2 = np.ptp((target - q0) @ q_axes[0])
    if min(l1, l2) < 1.:
        raise ValueError("Degenerate registration scale")
    scale = l2 / l1
    if not .85 <= scale <= 1.15:
        raise ValueError("Source and target radius lengths disagree")
    x = source * scale
    tree = cKDTree(target)
    candidates = []
    for signs in product((-1., 1.), repeat=3):
        rotation = p_axes.T @ np.diag(signs) @ q_axes
        if np.linalg.det(rotation) < 0.:
            continue
        offset = q0 - p0 * scale @ rotation
        for _ in range(40):
            posed = x @ rotation + offset
            distances, indices = tree.query(posed)
            keep = distances <= np.quantile(distances, .85)
            update, translation = matched_rigid_transform(posed[keep], target[indices[keep]])
            rotation = rotation @ update
            offset = offset @ update + translation
        residual = tree.query(x @ rotation + offset)[0].mean()
        candidates.append((float(residual), rotation, offset))
    _, rotation, offset = min(candidates, key=lambda c: c[0])
    return float(scale), rotation, offset

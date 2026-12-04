"""Strict triangle-surface crossing checks between two independent bone meshes."""
import numpy as np
from rtree.index import Index, Property

from chest_fit_collisions import crossing_edges


def triangle_bounds(xyz):
    if xyz.ndim != 3 or xyz.shape[1:] != (3, 3) or not len(xyz) or not np.isfinite(xyz).all():
        raise ValueError("Expected finite, nonempty (face, vertex, xyz) triangles")
    return np.column_stack((xyz.min(axis=1), xyz.max(axis=1)))


class BoneSurface:
    def __init__(self, xyz):
        self.xyz = xyz
        boxes = triangle_bounds(xyz)
        self.bounds = np.stack((boxes[:, :3].min(axis=0), boxes[:, 3:].max(axis=0)))
        self.index = Index(((i, tuple(box), None) for i, box in enumerate(boxes)),
                           properties=Property(dimension=3))

    def crossings(self, moving):
        """Return [fixed face, moving face] for strict non-coplanar intersections.

        Shared coordinates are not filtered: these are independent bones.
        Touching and coplanar pairs are not penetration evidence here. Closed
        containment without intersection must be checked independently.
        """
        boxes = triangle_bounds(moving)
        overlap = (boxes[:, :3] <= self.bounds[1]).all(axis=1)
        overlap &= (boxes[:, 3:] >= self.bounds[0]).all(axis=1)
        ids = np.flatnonzero(overlap)
        parts = []
        for start in range(0, len(ids), 128):
            fixed_ids, moving_ids = [], []
            for i in ids[start:start + 128]:
                hits = list(self.index.intersection(tuple(boxes[i])))
                fixed_ids.extend(hits)
                moving_ids.extend([i] * len(hits))
            if fixed_ids:
                x, y = self.xyz[fixed_ids], moving[moving_ids]
                hits = crossing_edges(x, y) | crossing_edges(y, x)
                parts.append(np.column_stack((fixed_ids, moving_ids))[hits])
        return np.concatenate(parts) if parts else np.empty((0, 2), dtype=int)


def crossing_patch(fixed, pairs, neutral):
    """Report face-pair differences and locate the fixed-side patch in source mm."""
    ids = {(int(a), int(b)) for a, b in pairs}
    new = ids - neutral
    fixed_faces = np.unique(pairs[:, 0])
    new_fixed_faces = set(fixed_faces) - {a for a, _ in neutral}
    # The fixed-side face vertices bound every intersection, unlike the bounds
    # of the entire moving bone. Centroids localise the patch, not exact hits.
    patch = fixed[fixed_faces]
    return {"pairs": len(ids), "newPairsAgainstNeutral": len(new),
            "fixedFaces": len(fixed_faces), "newFixedFacesAgainstNeutral": len(new_fixed_faces),
            "movingFaces": len(np.unique(pairs[:, 1])),
            "activePatchBoundsMm": [patch.min(axis=(0, 1)).tolist(), patch.max(axis=(0, 1)).tolist()] if len(patch) else None,
            "fixedPatchCentroidMm": patch.mean(axis=(0, 1)).tolist() if len(patch) else None}

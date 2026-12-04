"""Offline directional circle fits to two registered distal-humerus sections."""
import numpy as np
import trimesh
from scipy.optimize import least_squares

from chest_elbow_flexion import make_hinge


def radial_section(mesh, x, centre, degrees):
    """Sample the first exterior surface, with equal angular weighting."""
    segments = trimesh.intersections.mesh_plane(mesh, [1, 0, 0], [x, *centre])[:, :, 1:] - centre
    if not len(segments) or not mesh.contains([[x, *centre]])[0]:
        raise ValueError("Section rays must start inside the humerus")
    edge = segments[:, 1] - segments[:, 0]
    angle = np.deg2rad(degrees)
    direction = np.column_stack((-np.cos(angle), np.sin(angle)))

    def cross2(a, b):
        return a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]

    denominator = cross2(direction[:, None], edge[None])
    with np.errstate(divide="ignore", invalid="ignore"):
        distance = cross2(segments[:, 0], edge) / denominator
        fraction = cross2(segments[:, 0], direction[:, None]) / denominator
    eligible = (denominator != 0) & (distance > 0) & (fraction >= 0) & (fraction <= 1)
    hit = np.min(np.where(eligible, distance, np.inf), axis=1)
    if not np.isfinite(hit).all():
        raise ValueError("Incomplete humeral section arc")
    return centre + direction * hit[:, None]


def fit_section(points, start, held_out):
    def residual(parameters, xy):
        return np.linalg.norm(xy - parameters[:2], axis=1) - parameters[2]

    fit = least_squares(residual, [*start, 9.], args=(points,), loss="soft_l1")
    centre, radius = fit.x[:2], fit.x[2]
    rms = float(np.sqrt(np.mean(residual(fit.x, held_out)**2)))
    if (not fit.success or not 6. <= radius <= 15. or np.linalg.norm(centre - start) > 12.
            or not np.isfinite(rms) or rms > 1.5):
        raise ValueError("Humeral section did not resolve to a plausible research circle")
    return centre, float(radius), rms


def surface_hinge(mesh, baseline, wrist, side, shift_mm=0):
    """Use source-specific slice locations, not a fit to collision outcomes."""
    if side not in "lr" or len(side) != 1 or shift_mm not in (-1, 0, 1):
        raise ValueError("Unsupported side or slice perturbation")
    if not mesh.is_watertight or not mesh.is_winding_consistent or mesh.volume <= 0:
        raise ValueError("Humeral section requires a closed, oriented surface")
    sign = 1 if side == "l" else -1
    # Both x values refer to the pinned DVC registration, not a generic patient
    # or scaling rule. The posterior/proximal cut into the shaft is not fit.
    starts = (("trochlearGroove", 217.), ("capitellarContour", 233.))
    start = baseline.pivot[1:] + [3., 4.]
    sections = []
    angles = np.linspace(-80, 80, 101)
    for label, local_x in starts:
        x = sign * (local_x + shift_mm)
        points = radial_section(mesh, x, start, angles)
        centre, radius, rms = fit_section(points[::2], start, points[1::2])
        sections.append({"label": label, "centreMm": [x, *centre.tolist()],
                         "radiusMm": radius, "heldOutArcRmsMm": rms})
    hinge = make_hinge(np.array([row["centreMm"] for row in sections]), wrist)
    return hinge, sections

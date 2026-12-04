"""Offline constrained rigid correction of a complete forearm."""
import numpy as np
from scipy.optimize import minimize
from scipy.spatial.transform import Rotation

LEVER_MM = 20.


def apply_rolling(points, pivot, plane, correction):
    """Rotate around the same joint, then translate; never separate the bones."""
    tilt = Rotation.from_rotvec(plane @ correction[2:] / LEVER_MM)
    return tilt.apply((points - pivot).reshape(-1, 3)).reshape(points.shape) + pivot + plane @ correction[:2]


def minimum_rolling_correction(rows, lower, start, travel_cap, tilt_cap):
    """Minimum local correction with separate hard travel and tilt bounds."""
    rows = np.asarray(rows)
    lower = np.asarray(lower)
    if rows.ndim != 2 or rows.shape[1] != 4 or lower.shape != (len(rows),):
        raise ValueError("Mismatched rolling constraints")
    if not np.isfinite(rows).all() or not np.isfinite(lower).all():
        raise ValueError("Nonfinite rolling constraints")
    radius = np.array([travel_cap, tilt_cap * LEVER_MM])
    if not np.isfinite(radius).all() or np.any(radius <= 0):
        raise ValueError("Invalid motion cap")
    if np.all(lower <= 0.):
        return np.zeros(4)

    def bound(x):
        return radius**2 - np.sum(x.reshape(2, 2)**2, axis=1)

    result = minimize(lambda x: .5 * (x @ x), start, jac=lambda x: x, method="SLSQP",
                      constraints=({"type": "ineq", "fun": lambda x: rows @ x - lower,
                                    "jac": lambda x: rows},
                                   {"type": "ineq", "fun": bound}),
                      options={"ftol": 1e-10, "maxiter": 70})
    x = result.x
    if (not result.success or not np.isfinite(x).all() or np.any(bound(x) < -1e-7)
            or np.any(rows @ x < lower - 1e-7)):
        return None
    return x

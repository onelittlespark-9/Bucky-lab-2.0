"""Offline lateral-chest elbow hinge; bones and distal skin use the same joint."""
from dataclasses import dataclass

import numpy as np

from shoulder_girdle_fit import smoothstep


@dataclass(frozen=True)
class ElbowHinge:
    pivot: np.ndarray
    axis: np.ndarray
    distal: np.ndarray

    def rotate(self, points, degrees):
        q = points - self.pivot
        radians = np.deg2rad(degrees)
        c, s = np.cos(radians)[..., None], np.sin(radians)[..., None]
        parallel = (q @ self.axis)[..., None] * self.axis
        return self.pivot + parallel + c * (q - parallel) + s * np.cross(self.axis, q)

    def skin_angle(self, points, arm_weights, degrees):
        # Pin proximal arm and trunk and carry the forearm. Interpolate
        # angle, not XYZ, through the joint band to avoid collapsing it.
        along = (points - self.pivot) @ self.distal
        return degrees * smoothstep((along + 24) / 60) * smoothstep((arm_weights - .42) / .48)


def make_hinge(epicondyles, wrist):
    pivot = epicondyles.mean(axis=0)
    axis = epicondyles[1] - epicondyles[0]
    distal = wrist - pivot
    if min(np.linalg.norm(axis), np.linalg.norm(distal)) < 1:
        raise ValueError("Degenerate elbow landmarks")
    axis /= np.linalg.norm(axis)
    distal /= np.linalg.norm(distal)
    if np.cross(axis, distal)[2] < 0:
        axis = -axis
    if np.cross(axis, distal)[2] < .1:
        raise ValueError("Unable to resolve forward elbow flexion")
    return ElbowHinge(pivot, axis, distal)

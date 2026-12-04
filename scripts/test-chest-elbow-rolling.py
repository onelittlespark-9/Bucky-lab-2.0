"""Check the coupled rigid map and independently bounded rotation."""
import unittest

import numpy as np

from chest_elbow_rolling import LEVER_MM, apply_rolling, minimum_rolling_correction


class RollingTests(unittest.TestCase):
    def test_moves_both_meshes_as_one_rigid_group(self):
        plane = np.eye(3)[:, :2]
        pivot = np.array([2., 5., -3.])
        points = np.array([[[4., 3., 2.], [-2., 0., 5.]], [[4., 4., 4.], [-3., -1., 1.]]])
        corr = np.array([.5, .25, .6, -.2])
        moved = apply_rolling(points, pivot, plane, corr).reshape(-1, 3)
        old = points.reshape(-1, 3)
        d = lambda p: np.linalg.norm(p[:, None] - p[None, :], axis=2)
        np.testing.assert_allclose(d(old), d(moved), atol=1e-10)
        np.testing.assert_allclose(apply_rolling(pivot[None], pivot, plane, corr),
                                   [pivot + [.5, .25, 0.]])

    def test_uses_tilt_only_when_needed_and_honours_cap(self):
        a = np.eye(4)[[2]]
        fit = minimum_rolling_correction(a, [.6], np.zeros(4), 1.5, np.deg2rad(3.))
        np.testing.assert_allclose(fit, [0., 0., .6, 0.], atol=1e-7)
        self.assertIsNone(minimum_rolling_correction(a, [1.2], np.zeros(4), 1.5, np.deg2rad(3.)))
        self.assertAlmostEqual(np.linalg.norm(fit[2:]) / LEVER_MM, .03)


if __name__ == "__main__":
    unittest.main()

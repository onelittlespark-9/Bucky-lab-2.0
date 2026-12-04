"""Fast invariants for the offline shared elbow hinge."""
import unittest

import numpy as np
from chest_elbow_flexion import make_hinge


class HingeTest(unittest.TestCase):
    def test_axis_mirror_and_forward_flexion(self):
        ends = np.array([[-20., 0., 0.], [20., 0., 0.]])
        point = np.array([0., -200., 0.])
        for sign in (-1, 1):
            hinge = make_hinge(ends * [sign, 1, 1], point)
            np.testing.assert_allclose(hinge.rotate(point, 90), [0, 0, 200], atol=1e-8)
            np.testing.assert_allclose(hinge.rotate(ends, 90), ends, atol=1e-8)
            np.testing.assert_allclose(hinge.rotate(point, 0), point, atol=1e-8)

    def test_skin_uses_joint_band_and_strength(self):
        hinge = make_hinge(np.array([[-20., 0., 0.], [20., 0., 0.]]), np.array([0., -200., 0.]))
        points = np.array([[0., y, 0.] for y in (30, 0, -40, -70)])
        angles = hinge.skin_angle(points, np.array([1., 1., 1., 0.]), 60)
        self.assertEqual(angles[0], 0)
        self.assertTrue(0 < angles[1] < 60)
        self.assertEqual(angles[2], 60)
        self.assertEqual(angles[3], 0)
        poses = hinge.rotate(points, angles)
        np.testing.assert_allclose(np.linalg.norm(poses, axis=1), np.linalg.norm(points, axis=1))

    def test_rejects_collapsed_landmarks(self):
        with self.assertRaises(ValueError):
            make_hinge(np.zeros((2, 3)), np.array([0., -200., 0.]))


if __name__ == "__main__":
    unittest.main()

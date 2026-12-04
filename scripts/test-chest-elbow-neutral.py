"""Verify rigid attribution controls cannot silently scale or mirror a bone."""
import unittest

import numpy as np
import trimesh

from chest_elbow_neutral import matched_rigid_transform, reflect_to_left


class NeutralFitTests(unittest.TestCase):
    def test_reflection_preserves_a_closed_bones_signed_volume(self):
        original = trimesh.creation.box(extents=(1., 2., 3.))
        reflected = reflect_to_left(original.triangles)
        solid = trimesh.Trimesh(reflected.reshape(-1, 3), np.arange(reflected.size//3).reshape(-1, 3))
        self.assertTrue(solid.is_watertight)
        self.assertAlmostEqual(solid.volume, original.volume)

    def test_recovers_distinct_rigid_motion(self):
        source = np.array([[0., 0., 0.], [1., 4., 2.], [3., 1., 2.], [-2., 1., 3.]])
        expected = np.array([[0., 1., 0.], [-1., 0., 0.], [0., 0., 1.]])
        targets = source @ expected + [1., -2., 3.]
        rotation, offset = matched_rigid_transform(source, targets)
        np.testing.assert_allclose(source @ rotation + offset, targets, atol=1e-10)
        np.testing.assert_allclose(rotation @ rotation.T, np.eye(3), atol=1e-10)
        self.assertAlmostEqual(np.linalg.det(rotation), 1.)

    def test_rejects_collinear_fit(self):
        points = np.column_stack((np.arange(4.), np.zeros((4, 2))))
        with self.assertRaises(ValueError):
            matched_rigid_transform(points, points)


if __name__ == "__main__":
    unittest.main()

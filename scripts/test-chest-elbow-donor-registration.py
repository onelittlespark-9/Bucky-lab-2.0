"""Use known synthetic transforms to verify the donor registration control."""
import unittest

import numpy as np
from scipy.spatial.transform import Rotation

from chest_elbow_donor_registration import register_companion_radius


class CompanionFitTests(unittest.TestCase):
    def setUp(self):
        rng = np.random.default_rng(54)
        self.points = rng.uniform(-1., 1., size=(1000, 3)) * [12., 6., 125.]
        self.points[:, 0] += 2. * (self.points[:, 2] / 100.)**2

    def test_recovers_a_proper_similarity(self):
        transform = Rotation.from_euler("xyz", [.8, -.4, .7]).as_matrix()
        target = self.points * .95 @ transform + [22., 1104., -32.]
        scale, rotation, translation = register_companion_radius(self.points, target)
        self.assertAlmostEqual(np.linalg.det(rotation), 1.)
        self.assertAlmostEqual(scale, .95)
        np.testing.assert_allclose(self.points * scale @ rotation + translation, target, atol=1e-6)

    def test_rejects_incompatible_anatomical_scale(self):
        with self.assertRaises(ValueError):
            register_companion_radius(self.points, self.points * 1.3)


if __name__ == "__main__":
    unittest.main()

"""Test triangle crossings missed by point-only tests and separate-mesh identity."""
import unittest

import numpy as np

from chest_joint_crossings import BoneSurface, crossing_patch


class CrossingsTests(unittest.TestCase):
    def setUp(self):
        self.fixed = np.array([[[-4., -3., 0.], [4., -3., 0.], [0., 4., 0.]]])
        self.surface = BoneSurface(self.fixed)
        # The intersecting segment runs through the fixed face without
        # either mesh having a vertex on the other's plane.
        self.crossed = np.array([[[-.3, 0., -1.], [-.3, 0., 1.], [.3, 1., 0.6]]])

    def test_strict_crossings_test_both_triangle_directions(self):
        np.testing.assert_array_equal(self.surface.crossings(self.crossed), [[0, 0]])
        np.testing.assert_array_equal(BoneSurface(self.crossed).crossings(self.fixed), [[0, 0]])

    def test_separated_and_coplanar_pairs_are_not_penetration_evidence(self):
        for triangle in (self.crossed + [0., 0., 2.], self.fixed.copy()):
            self.assertEqual(len(self.surface.crossings(triangle)), 0)

    def test_neutral_face_pair_is_not_counted_as_new(self):
        pairs = self.surface.crossings(self.crossed)
        patch = crossing_patch(self.fixed, pairs, {(0, 0)})
        self.assertEqual(patch["pairs"], 1)
        self.assertEqual(patch["newPairsAgainstNeutral"], 0)
        self.assertEqual(patch["activePatchBoundsMm"], [[-4., -3., 0.], [4., 4., 0.]])
        self.assertEqual(crossing_patch(self.fixed, pairs, set())["newPairsAgainstNeutral"], 1)


if __name__ == "__main__":
    unittest.main()

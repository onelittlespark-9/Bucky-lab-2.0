"""Analytic checks for hard offset bounds and fail-closed track interpolation."""
import unittest

import numpy as np

from chest_elbow_contact_track import interpolate_track, minimum_halfplane_offset, transverse_plane


class ContactTests(unittest.TestCase):
    def test_uses_minimum_norm_and_not_independent_component_limits(self):
        normals = np.eye(2)
        lower = np.array([.8, .8])
        self.assertIsNone(minimum_halfplane_offset(normals, lower, 1.))
        np.testing.assert_allclose(minimum_halfplane_offset(normals, lower, 1.3), lower)

    def test_conflicting_and_out_of_plane_constraints_fail_closed(self):
        normals = np.array([[1., 0.], [-1., 0.]])
        self.assertIsNone(minimum_halfplane_offset(normals, np.ones(2), 3.))
        self.assertIsNone(minimum_halfplane_offset(np.zeros((1, 2)), np.ones(1), 3.))
        np.testing.assert_array_equal(minimum_halfplane_offset(normals, [-1., -1.], 0.), [0., 0.])

    def test_holds_lateral_position_and_never_bridges_missing_pose(self):
        axis = np.array([1., 0., 0.])
        plane = transverse_plane(axis, np.array([.2, 0., 1.]))
        np.testing.assert_allclose(plane.T @ plane, np.eye(2))
        np.testing.assert_allclose(plane.T @ axis, [0., 0.])
        controls = {0: np.zeros(3), 10: np.array([0., 1., 0.]), 20: None}
        np.testing.assert_allclose(interpolate_track(5, controls), [0., .5, 0.])
        self.assertIsNone(interpolate_track(15, controls))
        self.assertIsNone(interpolate_track(30, controls))


if __name__ == "__main__":
    unittest.main()

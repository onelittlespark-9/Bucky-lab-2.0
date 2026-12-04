"""Synthetic checks for surface fitting and bidirectional signed clearance."""
import importlib.util
from pathlib import Path
import unittest

import numpy as np
import trimesh

from chest_elbow_surface import fit_section, radial_section

spec = importlib.util.spec_from_file_location(
    "surface_screen", Path(__file__).with_name("validate-elbow-surface-hinge.py"))
screen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(screen)


class SurfaceFitTests(unittest.TestCase):
    def setUp(self):
        matrix = trimesh.transformations.rotation_matrix(np.pi / 2, [0., 1., 0.])
        matrix[:3, 3] = [0., 12., -5.]
        self.cylinder = trimesh.creation.cylinder(radius=9., height=10., sections=192, transform=matrix)

    def test_recovers_offset_circle_with_unused_arc_samples(self):
        start = np.array([11.5, -4.5])
        points = radial_section(self.cylinder, 1., start, np.linspace(-80., 80., 101))
        centre, radius, rms = fit_section(points[::2], start, points[1::2])
        np.testing.assert_allclose(centre, [12., -5.], atol=.01)
        self.assertAlmostEqual(radius, 9., delta=.01)
        self.assertLess(rms, .01)

    def test_missing_and_external_sections_fail_closed(self):
        for x, centre in ((20., [12., -5.]), (0., [25., -5.])):
            with self.assertRaises(ValueError):
                radial_section(self.cylinder, x, centre, [-45., 0., 45.])

    def test_separates_new_and_worsening_intrusion(self):
        box = trimesh.creation.box(extents=[10.] * 3)
        start = np.array([[5.4, 0., 0.], [4.8, 0., 0.], [4.8, 0., 0.]])
        moved = np.array([[4.7, 0., 0.], [4.6, 0., 0.], [5.4, 0., 0.]])
        neutral = screen.signed_clearance(box, start)
        result = screen.measure(box, moved, neutral)
        self.assertEqual(result["newIntrusions"], 1)
        self.assertEqual(result["worsenedNeutralIntrusions"], 1)
        self.assertAlmostEqual(result["deepestIntrusionMm"], .4)


if __name__ == "__main__":
    unittest.main()

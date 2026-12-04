"""Small synthetic regressions; run with the offline fit dependencies."""
from importlib.util import find_spec
import unittest

import numpy as np

from chest_fit_collisions import count_crossings
from chest_motion_shell import collapse_slivers, neutral_shell
from shoulder_girdle_fit import extract_closed_shell, fair_strain, rotation


class ShoulderFitTests(unittest.TestCase):
    def test_proper_rotations(self):
        for axis in "xz":
            r = rotation(axis, 35)
            np.testing.assert_allclose(r @ r.T, np.eye(3), atol=1e-12)
            self.assertAlmostEqual(np.linalg.det(r), 1.)

    def test_fixed_anchors_do_not_move_when_area_is_relaxed(self):
        rest = np.array([[0., 0., 0.], [1., 0., 0.], [0., 1., 0.]])
        posed = rest.copy()
        posed[2,1] = 9.
        corrected = fair_strain(rest, posed, np.array([[0,1,2]]), np.array([0.,0.,1.]))
        np.testing.assert_array_equal(rest[:2],corrected[:2])
        self.assertLess(corrected[2,1],4.)

    @unittest.skipUnless(find_spec("skimage"), "shell extraction requires scikit-image")
    def test_shell_extractor_preserves_an_enclosing_surface(self):
        import trimesh
        box = trimesh.creation.box(extents=(40., 50., 60.))
        shell, report = extract_closed_shell(box.vertices, box.faces)
        self.assertEqual(report["closedComponents"], 1)
        self.assertTrue(shell.is_watertight)
        self.assertGreater(shell.volume, 0)
        self.assertTrue(shell.contains([[0.,0.,0.]])[0])
        self.assertEqual(count_crossings(shell.vertices, shell.faces), 0)

    def test_collapsing_submillimetre_sliver_keeps_shell_closed(self):
        import trimesh
        vertices = np.array([[0.,0.,0.], [1.,0.,0.], [0.,1.,0.], [0.,0.,1.], [1e-7,0.,0.]])
        faces = np.array([[0,2,4],[4,2,1],[0,4,3],[4,1,3],[0,3,2],[1,2,3]])
        mesh = trimesh.Trimesh(vertices, faces, process=False)
        self.assertTrue(mesh.is_watertight)
        self.assertLess(mesh.area_faces.min(), 1e-6)
        corrected, count = collapse_slivers(mesh)
        self.assertEqual(count, 1)
        self.assertTrue(corrected.is_watertight)
        self.assertTrue(corrected.is_winding_consistent)
        self.assertGreater(corrected.area_faces.min(), 1e-6)

    @unittest.skipUnless(find_spec("skimage"), "shell extraction requires scikit-image")
    def test_neutral_shell_limits_extra_volume(self):
        import trimesh
        source = trimesh.creation.icosphere(subdivisions=3, radius=42.)
        shell, report = neutral_shell(source.vertices, source.faces)
        self.assertTrue(shell.is_watertight)
        self.assertEqual(report["components"], 1)
        self.assertLess(abs(report["signedVolumeErrorPercent"]), 2.)
        self.assertTrue(shell.contains([[0., 0., 0.]])[0])

    def test_counts_crossing_but_not_boundary_touch_or_clearance(self):
        v = np.array([[0.,0.,0.],[3.,0.,0.],[0.,3.,0.],[.8,.8,-1.],[.8,.8,1.],[.8,4.,.1]])
        faces = np.array([[0,1,2],[3,4,5]])
        self.assertEqual(count_crossings(v,faces),1)
        v[3:,2] += 1.
        self.assertEqual(count_crossings(v,faces),0)
        v[3:,2] += .1
        self.assertEqual(count_crossings(v,faces),0)


if __name__ == "__main__":
    unittest.main()

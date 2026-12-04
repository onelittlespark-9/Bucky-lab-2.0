"""Ensure side conventions and repeated elevation work without source archives."""
import importlib.util
from pathlib import Path
import unittest

import numpy as np
from scipy.spatial.transform import Rotation

spec = importlib.util.spec_from_file_location(
    "geneva", Path(__file__).with_name("audit-geneva-shoulder-coupling.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


class GenevaShoulderTest(unittest.TestCase):
    def test_export_conventions_recover_intrinsic_angles(self):
        expected = Rotation.from_euler("YXZ", [[31, -11, 7]], degrees=True).as_matrix()
        for values, side, bone in [([31,11,7],"R","scapula"),
                                   ([149,11,-7],"L","scapula"),
                                   ([31,-11,7],"R","clavicle"),
                                   ([-211,-11,-7],"L","clavicle")]:
            actual = audit.unpublish_angles([values],side,bone).as_matrix()
            np.testing.assert_allclose(actual,expected,atol=1e-12)
            np.testing.assert_allclose(np.linalg.det(actual),1,atol=1e-12)

    def test_off_axis_residual_ignores_rotation_magnitude(self):
        base = Rotation.identity()
        early = Rotation.from_euler("Z",5,degrees=True)
        straight = Rotation.from_euler("Z",40,degrees=True)
        self.assertAlmostEqual(audit.off_axis_residual(base,early,straight),0)
        shifted = straight*Rotation.from_euler("X",17,degrees=True)
        self.assertAlmostEqual(audit.off_axis_residual(base,early,shifted),17)

    def test_high_initial_frame_does_not_invent_an_ascent_or_extrapolate(self):
        e = np.array([120.,80.,35.,65.,105.,121.,70.,33.,66.,101.,121.])
        bones = {"scapula": Rotation.from_rotvec(np.column_stack([e*.2,np.zeros_like(e),np.zeros_like(e)]),degrees=True)}
        windows = list(audit.ascents(e))
        self.assertEqual(windows,[slice(2,6),slice(7,11)])
        for window in windows:
            turn = audit.excursion(e,bones,window)["scapula"]
            self.assertAlmostEqual(turn[90],9)
            self.assertNotIn(135,turn)


if __name__=="__main__":
    unittest.main()

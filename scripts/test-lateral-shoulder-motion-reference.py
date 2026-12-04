"""Check synchronization math and no extrapolation, without downloading data."""
import importlib.util
from pathlib import Path
import unittest

import numpy as np
from scipy.spatial.transform import Rotation

spec = importlib.util.spec_from_file_location(
    "motion_audit", Path(__file__).with_name("audit-lateral-shoulder-motion-reference.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


class ShoulderReferenceTest(unittest.TestCase):
    def test_fluoro_and_motion_capture_align_in_trunk_frame(self):
        fluoro_from_vicon = Rotation.from_euler("Z", 34, degrees=True)
        moving_trunk = Rotation.from_euler("Y", [[-20], [4], [32]], degrees=True)
        actual = Rotation.from_euler("X", [[35], [60], [110]], degrees=True)
        fluoro_from_humerus = fluoro_from_vicon * moving_trunk * actual
        trunk_relative = audit.to_trunk(fluoro_from_vicon, moving_trunk, fluoro_from_humerus)
        np.testing.assert_allclose(audit.elevation(trunk_relative), [35, 60, 110])

    def test_crossing_uses_rising_phase_and_does_not_extrapolate(self):
        elevation = np.array([50., 40., 60., 95., 48.])
        scapula = Rotation.from_euler("Y", [[1], [5], [15], [30], [40]], degrees=True)
        at_45 = audit.rising_crossing(elevation, scapula, 45)
        at_90 = audit.rising_crossing(elevation, scapula, 90)
        self.assertAlmostEqual(audit.turn(scapula[1], at_45), 2.5)
        self.assertAlmostEqual(audit.turn(at_45, at_90), 22.5 - 15 / 7)
        self.assertIsNone(audit.rising_crossing(elevation, scapula, 100))


if __name__ == "__main__":
    unittest.main()

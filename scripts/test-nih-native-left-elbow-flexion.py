"""Exercise the exact triangle motion screen without acquiring anatomy."""
import importlib.util
import unittest
from pathlib import Path

import numpy as np
import trimesh

spec = importlib.util.spec_from_file_location(
    "flexion_screen", Path(__file__).with_name("audit-nih-native-left-elbow-flexion.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


class MotionTest(unittest.TestCase):
    def test_intermediate_crossing_with_clear_endpoints(self):
        def sphere(position):
            mesh = trimesh.creation.icosphere(subdivisions=1, radius=.14)
            mesh.apply_translation(position)
            return mesh

        bones = {"humerus": sphere([-1, -1, 0]),
                 "radius": sphere([0, -(2**.5), 0]),
                 "ulna": sphere([0, 0, 10])}
        scan = audit.movement_scan(bones, np.zeros(3), [0, 0, 1])
        flexion = scan["toward_anterior"]
        self.assertEqual(flexion["checkpoint_contacts"]["0"], [])
        self.assertEqual(flexion["checkpoint_contacts"]["90"], [])
        self.assertEqual(flexion["checkpoint_contacts"]["45"], [["humerus", "radius"]])
        self.assertGreater(flexion["first_contact"]["added_rotation_deg"], 0)
        self.assertLess(flexion["first_contact"]["added_rotation_deg"], 45)
        self.assertIsNone(scan["reverse_control"]["first_contact"])


if __name__ == "__main__":
    unittest.main()

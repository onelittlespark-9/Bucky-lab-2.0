"""Replay #112's strict crossing screen on the current and trial tessellations."""
import importlib.util
import json
from pathlib import Path
import sys

import numpy as np

prior = Path(__file__).with_name("review-elbow-surface-crossings.py")
spec = importlib.util.spec_from_file_location("crossings", prior)
crossings = importlib.util.module_from_spec(spec)
spec.loader.exec_module(crossings)
out = Path(sys.argv[1])
report = {}
for row in json.loads((out / "jacobians.json").read_text()):
    angle = row["flex"]
    measures = [crossings.screen(np.fromfile(out / f"{mode}-{angle}.f32", dtype="<f4")
                                 .astype(np.float64).reshape(-1, 3, 3))
                for mode in ("current", "trial")]
    assert measures[0]["triangles"] == measures[1]["triangles"] == 16464
    report[angle] = [m["strict_pairs"] for m in measures]
    print(json.dumps({"flex": angle, "strict_pairs": report[angle], "jacobians": row}))
# Confirm #112 baseline onset and that this trial cannot be called fold-free.
assert report[90] == [0, 0] and report[94] == [32, 0]
assert report[95] == [52, 20] and report[100] == [128, 102]

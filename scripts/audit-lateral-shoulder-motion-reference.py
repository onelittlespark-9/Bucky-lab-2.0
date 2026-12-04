"""Offline comparison between the draft shoulder chain and measured elevation.

Read only motion CSV files from the public reference zip (no CT, meshes,
anthropometric records or participant identifiers in the output).
"""
import argparse
import csv
import hashlib
import importlib.util
import io
import json
from collections import defaultdict
from pathlib import Path, PurePosixPath
import re
from zipfile import ZipFile

import numpy as np
from scipy.spatial.transform import Rotation, Slerp

from shoulder_girdle_fit import shoulder_chain

REFERENCE = "10.5281/zenodo.7542069"
PIN = "0678d9b6eb2bc2656bf5609587bb160bf5701def38e037c9da0180e1c10d8af8"
START = 45
TARGETS = (60, 90, 120, 135, 150, 165)


def rows(archive, name):
    with archive.open(str(name)) as stream:
        return list(csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig"), skipinitialspace=True))


def rotations(data, prefix="quat"):
    q = np.array([[float(row[f"{prefix}_{c}"]) for c in "xyzw"] for row in data])
    if not np.isfinite(q).all() or not np.allclose(np.linalg.norm(q, axis=1), 1., atol=.003):
        raise ValueError("Invalid source rotation quaternion")
    return Rotation.from_quat(q)


def to_trunk(fluoro_from_vicon, vicon_from_trunk, fluoro_from_bones):
    return (fluoro_from_vicon * vicon_from_trunk).inv() * fluoro_from_bones


def elevation(humerus_relative):
    # The documented ISB humeral Y axis is proximal; align it to trunk +Y.
    y = humerus_relative.apply([0., 1., 0.])[..., 1]
    return np.degrees(np.arccos(np.clip(y, -1., 1.)))


def rising_crossing(angles, pose, target):
    peak = np.argmax(angles)
    if peak == 0:
        return None
    low = int(np.argmin(angles[:peak+1]))
    for i in range(low, peak):
        a, b = angles[i:i+2]
        if a <= target <= b and b > a:
            mix = (target-a)/(b-a)
            return Slerp([0., 1.], pose[i:i+2])([mix])[0]
    return None


def turn(a, b):
    return float(np.degrees((a.inv() * b).magnitude()))


def reference_trials(zipfile):
    by_target = {a: defaultdict(list) for a in TARGETS}
    diagnostics = {"trials": 0, "trials_with_reference": 0}
    with ZipFile(zipfile) as archive:
        for name in archive.namelist():
            if not re.search(r"_FE_t\d+_humerus_biplane_avgSmooth\.csv$", name):
                continue
            f = PurePosixPath(name)
            trial, person = f.parent.name, f.parent.parent.name
            path = f.parent
            h = rows(archive, f)
            s = rows(archive, path / (trial + "_scapula_biplane_avgSmooth.csv"))
            bounds, = rows(archive, path / (trial + "_vicon_endpts.csv"))
            start, stop = int(bounds["startFrame"]), int(bounds["stopFrame"])
            if start < 1 or stop < start:
                raise ValueError("Invalid recording synchronization bounds")
            torso = rows(archive, path / (trial + "_torso.csv"))[start-1:stop]
            transform = rotations(rows(archive, path.parent / "Static" / (person + "_F_T_V.csv")), "q")[0]
            frame = np.array([int(r["frame"]) for r in h])
            if not np.array_equal(frame, [int(r["frame"]) for r in s]) or not np.all(np.diff(frame)>0):
                raise ValueError("Humerus/scapula frames do not match")
            if frame.min()<1 or frame.max()>len(torso):
                raise ValueError("Synchronized torso trajectory has insufficient coverage")
            trunk = rotations(torso)[frame-1]
            angle = elevation(to_trunk(transform, trunk, rotations(h)))
            scapula = to_trunk(transform, trunk, rotations(s))
            diagnostics["trials"] += 1
            baseline = rising_crossing(angle, scapula, START)
            if baseline is None:
                continue
            diagnostics["trials_with_reference"] += 1
            for target, subjects in by_target.items():
                raised = rising_crossing(angle, scapula, target)
                if raised is not None:
                    subjects[person].append(turn(baseline, raised))
    summaries = {}
    for target, subjects in by_target.items():
        observations = [np.median(values) for values in subjects.values()]
        summaries[target] = {"subjects": len(observations),
                             "trials": sum(map(len, subjects.values())),
                             "median_iqr_deg": ([float(v) for v in np.quantile(observations,[.5,.25,.75])]
                                                if observations else None)}
    return summaries, diagnostics


def draft_comparison(geometry, joint, side):
    # Find proximal humerus direction using the original registered surface.
    h = np.unique(geometry[f"ta2-1180.{side}"].reshape(-1, 3), axis=0)
    axis = np.linalg.svd(h-h.mean(axis=0), full_matrices=False)[2][0]
    axis *= np.sign(axis[1])
    steps = np.linspace(0, 165, 331)
    poses = [shoulder_chain(geometry, joint, side, angle) for angle in steps]
    humeral_axis = np.array([p[f"ta2-1180.{side}"].rotation @ axis for p in poses])
    elev = np.degrees(np.arccos(np.clip(humeral_axis[:, 1], -1, 1)))
    scapular_pose = Rotation.from_matrix([p[f"ta2-1143.{side}"].rotation for p in poses])
    baseline = rising_crossing(elev, scapular_pose, START)
    if baseline is None:
        raise ValueError("Draft does not bracket the starting elevation")
    changes = {}
    for target in TARGETS:
        measured = rising_crossing(elev, scapular_pose, target)
        changes[target] = turn(baseline, measured) if measured is not None else None
    return {"min_max_elevation_deg": [float(elev.min()), float(elev.max())], "scapula_rotation_deg": changes}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database_zip", type=Path)
    args = parser.parse_args()
    with args.database_zip.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != PIN:
            raise ValueError("Shoulder motion archive does not match the pinned publication")
    spec = importlib.util.spec_from_file_location("chest_fit", Path(__file__).with_name("fit-lateral-chest-review.py"))
    chest = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(chest)
    reference, trials = reference_trials(args.database_zip)
    if not all(reference[d]["subjects"]>=10 for d in (60,90,120)):
        raise ValueError(f"Too few measured shoulders after synchronization: {reference}")
    geometry, meta = chest.read_chest()
    # Absolute pivot affects only translation in the existing research chain.
    # The audit compares rotations, so no new anatomy transform is proposed.
    draft = {side: draft_comparison(geometry,np.zeros(3),side) for side in ("l","r")}
    print(json.dumps({"reference": REFERENCE, "archiveSha256": PIN,
                      "sourceChestSha256": meta["binarySha256"],
                      "baselineElevationDeg": START, "forwardElevationTrials": trials,
                      "measuredScapularExcursion": reference, "draftScapularExcursion": draft,
                      "releaseEligible": False}, indent=2))


if __name__ == "__main__":
    main()

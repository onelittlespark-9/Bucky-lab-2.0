"""Research-only benchmark from pinned Geneva native FE shoulder CSV exports.

These are robot-driven cadaver runs, not the active shoulder reference or a
replacement X-ray patient. Only motion CSV columns are read from each archive.
"""
import argparse
import csv
import hashlib
import importlib.util
import io
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from scipy.signal import find_peaks
from scipy.spatial.transform import Rotation, Slerp

from shoulder_girdle_fit import shoulder_chain

ARCHIVES = {
    "RS001_L": "3fe4436c1adf5b694178c6db044ede9809e408985c7cf2c41d3562a9bc1cfbd4",
    "RS001_R": "5543ef910d587a03725d6878202b577a8cc01d5f24f8e6e99003e417463a5b95",
    "RS002_L": "bad546bd28a875528a19e0f0a62a9dfb3d8c8387c81528413635331bd82df3ec",
}
BASELINE = 45
TARGETS = (60, 90, 120, 135)


def unpublish_angles(values, side, joint):
    """Map the published clinically signed values back to mobile Y-X-Z."""
    a = np.array(values, dtype=float, copy=True)
    if side not in ("L", "R") or joint not in ("scapula", "clavicle"):
        raise ValueError("Unknown export convention")
    if joint == "scapula":
        a[..., 1] *= -1  # all scapulothoracic exports negate the middle angle
    if side == "L":
        a[..., 0] = (180 if joint == "scapula" else -180) - a[..., 0]
        a[..., 2] *= -1
    return Rotation.from_euler("YXZ", a, degrees=True)


def native_channels(file):
    key = file.stem
    expected = ARCHIVES.get(key)
    if not expected:
        raise ValueError("No registered Geneva source archive: " + key)
    with file.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != expected:
            raise ValueError("Geneva archive content failed the pinned checksum")
    with ZipFile(file) as source, source.open(f"{key}/{key}_Native_FE_kinematics.csv") as raw:
        first, second, *samples = list(csv.reader(io.TextIOWrapper(raw, encoding="utf-8-sig")))
    if len(first) != 31 or first[0] != "Humerothoracic angle (°)" or second[2] != "Elevation angle":
        raise ValueError("Unexpected humerothoracic column, unit, or angle sequence")
    first_axis = "Retraction (-) / Protraction (+)"
    headers = [(13, "Scapulothoracic", (first_axis, "Lateral (-) / Medial (+) rotation",
                                       "Anterior (-) / Posterior (+) tilt")),
               (25, "Sternoclavicular", (first_axis, "Elevation (-) / Depression (+)",
                                        "Backward (+) / Forward (-) axial rotation"))]
    for start, label, rotations in headers:
        if first[start:start+3] != [f"{label} joint (YXZ)"]*3 or tuple(second[start:start+3]) != rotations:
            raise ValueError("Unexpected scapular or clavicular axis order")
    data = np.array(samples, dtype=float)
    if not np.isfinite(data[:, [0,2,13,14,15,25,26,27]]).all() or not np.array_equal(data[:,0], data[:,2]):
        raise ValueError("Missing motion samples or disagreement in elevation columns")
    if not ((0 <= data[:,0]) & (data[:,0] <= 180)).all():
        raise ValueError("Humerothoracic elevation out of range")
    side = key[-1]
    return data[:,0], {
        joint: unpublish_angles(data[:,start:start+3],side,joint)
        for joint, start in [("scapula",13),("clavicle",25)]
    }


def ascents(elevation):
    # The posted FE repetitions may start at the raised position.
    # Find clear troughs, then stop each ascent at its own peak.
    minima = find_peaks(-elevation, prominence=15)[0]
    if not len(minima) or np.max(elevation[:minima[0]])-elevation[0] >= 15:
        minima = np.r_[0,minima]
    for start, end in zip(minima, [*minima[1:],len(elevation)], strict=True):
        peak = start + int(np.argmax(elevation[start:end]))
        if elevation[peak] - elevation[start] >= 15:
            yield slice(start,peak+1)


def at_crossing(elevation, pose, target):
    bracket = np.flatnonzero((elevation[:-1] <= target) & (target <= elevation[1:]) & (np.diff(elevation)>0))
    if not len(bracket):
        return None
    i = bracket[0]
    t = (target-elevation[i])/(elevation[i+1]-elevation[i])
    return Slerp([0.,1.],pose[i:i+2])([t])[0]


def excursion(elevation, bones, window):
    result = {}
    e = elevation[window]
    for joint, poses in bones.items():
        poses = poses[window]
        base = at_crossing(e, poses, BASELINE)
        targets = {d: at_crossing(e, poses,d) for d in TARGETS}
        result[joint] = {d: float(np.degrees((base.inv()*pose).magnitude()))
                         for d, pose in targets.items() if base is not None and pose is not None}
    return result


def off_axis_residual(base, at90, at120):
    # Infer only an axis from 45–90°, then remove the best rotation about
    # that axis at held-out 120°. This is independent of rotation magnitude.
    early = (base.inv() * at90).as_rotvec()
    norm = np.linalg.norm(early)
    if norm < np.deg2rad(1):
        return None
    axis = early / norm
    late = (base.inv() * at120).as_quat()
    projection = np.r_[axis*(late[:3] @ axis),late[3]]
    if np.linalg.norm(projection) < 1e-12:
        return 180.
    twist = Rotation.from_quat(projection)
    return float(np.degrees((twist.inv()*Rotation.from_quat(late)).magnitude()))


def summarize(file):
    elevation, bones = native_channels(file)
    windows = list(ascents(elevation))
    repetitions = [excursion(elevation,bones,window) for window in windows]
    samples = {d: {joint: [rep[joint][d] for rep in repetitions if d in rep[joint]]
                   for joint in bones} for d in TARGETS}
    residuals = {joint: [] for joint in bones}
    for window in windows:
        for joint, full in bones.items():
            poses = full[window]
            p = [at_crossing(elevation[window],poses,d) for d in (BASELINE,90,120)]
            if all(v is not None for v in p):
                err = off_axis_residual(*p)
                if err is not None:
                    residuals[joint].append(err)
    return {"held_out_120_off_axis_residual_deg": {
                joint: {"n": len(v),"median": float(np.median(v)) if v else None}
                for joint, v in residuals.items()},
            "range_deg": [float(elevation.min()),float(elevation.max())], "ascents": len(windows),
            "reference": {d: {joint: {"n": len(values),
                                      "median_deg": float(np.median(values)) if values else None,
                                      "span_deg": [min(values),max(values)] if values else None}
                              for joint, values in r.items()} for d, r in samples.items()}}


def draft(geometries, side):
    h = np.unique(geometries[f"ta2-1180.{side}"].reshape(-1,3),axis=0)
    proximal = np.linalg.svd(h-h.mean(axis=0), full_matrices=False)[2][0]
    proximal *= np.sign(proximal[1])
    poses = [shoulder_chain(geometries,np.zeros(3),side,d) for d in np.linspace(0,165,331)]
    axes = np.stack([p[f"ta2-1180.{side}"].rotation@proximal for p in poses])
    elevation = np.degrees(np.arccos(np.clip(axes[:,1],-1,1)))
    bones = {joint: Rotation.from_matrix(np.stack([p[f"ta2-{key}.{side}"].rotation for p in poses]))
             for joint,key in [("scapula",1143),("clavicle",1168)]}
    return excursion(elevation,bones,slice(0,len(elevation)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", type=Path, nargs="+")
    args = parser.parse_args()
    spec = importlib.util.spec_from_file_location("chest",Path(__file__).with_name("fit-lateral-chest-review.py"))
    chest = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(chest)
    geom, meta = chest.read_chest()
    reference = {f.stem: summarize(f) for f in args.archives}
    comparison = {s: draft(geom,s) for s in ("l","r")}
    print(json.dumps({"doi": "10.5281/zenodo.21102041","baseline_deg": BASELINE,
                      "chest_sha256": meta["binarySha256"],"measured": reference,
                      "draft_rotation_excursion_deg": comparison,
                      "release_eligible": False},indent=2))


if __name__=="__main__":
    main()

#!/usr/bin/env python3
"""Offline coverage/continuity screen. No patient images or derived volumes are written."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
from xml.etree import ElementTree
import zipfile

import nibabel as nib
import numpy as np
from vtkmodules.vtkIOXML import vtkXMLImageDataReader
from vtkmodules.util.numpy_support import vtk_to_numpy

PIN = "5a3de12d34c24aa5dd5e5db1cbc2defebc0d4da3"
DIGESTS = {
    "native": "081e81cabe1c6ecf8aa466f81ebb0f791701649003ade1eaff0a0d8c384f4afe",
    "resampled": "8114e0e210652c790790242f6d6a15a5afea64e60d4c356d5d85c1f2d2b65be6",
}
HIP = ("hip_left", "hip_right")
FEMUR = ("femur_left", "femur_right")
LABELS = (*HIP, *FEMUR, "sacrum", "urinary_bladder")


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def stage(archive, member, directory):
    path = directory / Path(member).name
    with archive.open(member) as src, path.open("wb") as dst:
        shutil.copyfileobj(src, dst)
    return path


def overlap(a, b):
    union = np.count_nonzero(a | b)
    return np.count_nonzero(a & b) / union if union else None


def pair(a, b):
    a = a.astype(np.float32)
    b = b.astype(np.float32)
    soft_a, soft_b = a > -350, b > -350
    return {
        "meanAbsoluteHuDifference": round(float(np.abs(a - b)[soft_a | soft_b].mean()), 3),
        "bodyThresholdIou": round(overlap(soft_a, soft_b), 6),
        "highDensityIou": round(overlap(a > 300, b > 300), 6),
    }


def measures(ct, crossing, femurs):
    controls = range(crossing - 6, crossing + 7)
    details = [pair(ct[i], ct[i + 1]) for i in controls if i != crossing]
    seam = pair(ct[crossing], ct[crossing + 1])
    median = float(np.median([d["meanAbsoluteHuDifference"] for d in details]))
    seam["controlMedianHuDifference"] = round(median, 3)
    seam["jumpRatio"] = round(seam["meanAbsoluteHuDifference"] / median, 3)
    seam["femurs"] = {
        name: {"planesAreaPixels": [int(np.count_nonzero(m[k])) for k in (crossing, crossing + 1)],
               "iou": round(overlap(m[crossing], m[crossing + 1]), 6)}
        for name, m in femurs.items()
    }
    return seam


def bounds(a):
    zz = np.flatnonzero(a.any(axis=(1, 2)))
    assert len(zz), "Empty source mask"
    return {"firstZ": int(zz[0]), "lastZ": int(zz[-1]),
            "firstPlanePixels": int(np.count_nonzero(a[0]))}


def native(archive, d):
    volume = nib.load(stage(archive, "s1380/ct.nii.gz", d))
    dim = volume.shape
    axis = nib.aff2axcodes(volume.affine)
    assert dim == (320, 320, 543) and axis == ("R", "A", "S")
    assert np.allclose(volume.header.get_zooms(), (1.5, 1.5, 1.5))
    shapes, femurs = {}, {}
    for label in LABELS:
        m = nib.load(stage(archive, f"s1380/segmentations/{label}.nii.gz", d))
        assert m.shape == dim and np.array_equal(m.affine, volume.affine), "CT/mask frame mismatch"
        mask = np.asarray(m.dataobj).transpose(2, 1, 0) > 0
        shapes[label] = bounds(mask)
        if label in FEMUR:
            femurs[label] = mask[:75].copy()
    data = np.asarray(volume.dataobj[:, :, :75]).transpose(2, 1, 0)
    return {"dimensions": dim, "spacingMm": [1.5] * 3, "axes": axis, "labels": shapes,
            "crossing": [35, 36], "measurements": measures(data, 35, femurs)}


def vti(path):
    reader = vtkXMLImageDataReader()
    reader.SetFileName(str(path))
    reader.Update()
    grid = reader.GetOutput()
    shape = tuple(grid.GetDimensions())
    frame = (shape, tuple(grid.GetOrigin()), tuple(grid.GetSpacing()),
             tuple(grid.GetDirectionMatrix().GetElement(i, j) for i in range(3) for j in range(3)))
    return frame, vtk_to_numpy(grid.GetPointData().GetScalars()).copy().reshape(shape[::-1])


def resampled(archive, d, repo):
    catalog = ElementTree.fromstring(archive.read("s1380_resampled.vtm"))
    members = {e.attrib["name"]: e.attrib["file"] for e in catalog.iter("DataSet")}
    f, ct = vti(stage(archive, members["ct"], d))
    assert f[0] == (160, 160, 271) and f[3] == (1, 0, 0, 0, 1, 0, 0, 0, 1)
    case = repo / "public/cases/totalseg-female/volume.i16.gz"
    with gzip.open(case, "rb") as fd:
        browser = np.frombuffer(fd.read(), dtype="<i2").reshape(f[0][::-1])
    expected = np.clip(np.rint(ct), -1024, 3071).astype("<i2")
    assert np.array_equal(browser, expected), "Archived browser intensity does not match source"
    shapes, femurs = {}, {}
    for label in LABELS:
        other, a = vti(stage(archive, members[label], d))
        assert other == f, "Resampled CT/mask frame mismatch"
        mask = a > 0
        shapes[label] = bounds(mask)
        if label in FEMUR:
            femurs[label] = mask
    return {"dimensions": f[0], "spacingMm": f[2], "labels": shapes,
            "crossing": [17, 18], "archivedBrowserInt16Sha256": hashlib.sha256(browser.tobytes()).hexdigest(),
            "measurements": measures(ct, 17, femurs)}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("native", type=Path)
    p.add_argument("resampled", type=Path)
    p.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[2])
    p.add_argument("--output", type=Path, required=True)
    args = p.parse_args()
    for key in DIGESTS:
        if digest(getattr(args, key)) != DIGESTS[key]:
            p.error(f"{key} archive has the wrong source digest")
    with tempfile.TemporaryDirectory(prefix="screen-pelvis-") as tmp:
        with zipfile.ZipFile(args.native) as az, zipfile.ZipFile(args.resampled) as rz:
            an, ar = native(az, Path(tmp)), resampled(rz, Path(tmp), args.repo)
    for item in (an, ar):
        m = item["measurements"]
        assert all(item["labels"][name]["firstZ"] > 0 for name in HIP)
        assert all(item["labels"][name]["firstPlanePixels"] > 0 for name in FEMUR)
        assert m["jumpRatio"] > 3 and m["bodyThresholdIou"] < .96 and m["highDensityIou"] < .43
        assert all(v["iou"] < .8 for v in m["femurs"].values())
    out = {"case": "s1380", "source": "TotalSegmentator 2.0.1 / PyVista", "upstream": "https://zenodo.org/records/10047292",
           "mirrorRevision": PIN, "archiveSha256": DIGESTS, "native": an, "resampled": ar,
           "decision": "reject as a continuous AP pelvis source; cause and inter-slab offset are not established"}
    args.output.write_text(json.dumps(out, indent=2) + "\n")


if __name__ == "__main__":
    main()

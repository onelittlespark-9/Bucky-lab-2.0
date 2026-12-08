#!/usr/bin/env python3
"""Measure conservative, manually traced optical core profiles, not joint spaces."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

HERE = Path(__file__).resolve()
EVIDENCE = HERE.parents[2] / "docs" / "evidence"
SUPPORT = importlib.util.spec_from_file_location("envelope", HERE.with_name("screen-vhf-elbow-envelope.py"))
env = importlib.util.module_from_spec(SUPPORT)
SUPPORT.loader.exec_module(env)
LABELS = ("distalHumerus", "proximalUlna", "proximalRadius")


def core(points, size):
    if len(points) < 3 or any(not (0 <= x < size[0] and 0 <= y < size[1]) for x, y in points):
        raise ValueError("Core trace absent or outside crop")
    out = Image.new("1", size)
    ImageDraw.Draw(out).polygon([tuple(p) for p in points], fill=1)
    result = np.asarray(out)
    if np.count_nonzero(result) < 32 or ndi.label(result, structure=np.ones((3,3), dtype=bool))[1] != 1:
        raise ValueError("Core must be a single resolved patch")
    return result


def clearance(a, b):
    if (a & b).any():
        raise ValueError("Manual bone-core traces overlap")
    return round(float(ndi.distance_transform_edt(~a)[b].min()), 3)


def read(path):
    with Image.open(path) as im:
        if im.format != "PNG" or im.size != env.NATIVE_SIZE:
            raise ValueError(f"Not a native source plate: {path}")
        return im.convert("RGB")


def correlation(a, b):
    a, b = a.astype(np.float64), b.astype(np.float64)
    a, b = a-a.mean(), b-b.mean()
    denom = np.linalg.norm(a)*np.linalg.norm(b)
    if denom == 0:
        raise ValueError("Degenerate local texture")
    return float((a*b).sum()/denom)


def neighbour(a, b, positions):
    # Test real neighbouring plates in the same local raster, not copies
    # of these polygons re-labelled as independently traced surfaces.
    y, x = positions
    baseline = a[y, x]
    score, dx, dy = max((correlation(baseline, b[y+dy, x+dx]), dx, dy)
                        for dx in range(-4, 5) for dy in range(-4, 5))
    if score < .67 or abs(dx) == 4 or abs(dy) == 4:
        raise ValueError(f"Neighbour support ambiguous: {score:.3f}, {dx}/{dy}")
    return {"gradientPatchCorrelation": round(score, 4), "offsetXY": [dx, dy]}


def inspect(root, traces):
    prior = json.loads((EVIDENCE/"vhf-elbow-envelope-1515a-1575c.json").read_text())
    first, last = env.ordinal("1515a.png"), env.ordinal("1575c.png")
    actual = env.inspect(root, first, last)
    if actual["sourceManifestSha256"] != prior["sourceManifestSha256"]:
        raise ValueError("Input is not the pinned elbow envelope stack")
    # Shape/colour coherence of the ridge neighbourhood only: optical intensity
    # does not identify bones or supply densities.
    results = {}
    size = (230, 210)
    for sideindex, side in enumerate(("left", "right")):
        expected = {"1544b", "1548b"} if side == "left" else {"1528b", "1532b"}
        if set(traces[side]["frames"]) != expected:
            raise ValueError("Sampled traces must retain both reviewed levels per arm")
        x0, y0 = traces[side]["origin"]
        bounds = (x0,y0,x0+size[0],y0+size[1])
        results[side] = {}
        for key, annotations in traces[side]["frames"].items():
            if not key.endswith("b") or set(annotations) != set(LABELS):
                raise ValueError("Expected three named core traces on a middle plate")
            image = read(root/f"avf{key}.png")
            r = np.asarray(image.resize((512,304), Image.Resampling.BOX), dtype=np.int16)
            envelope = env.side_masks(r)[sideindex]
            masks = {name: core(annotations[name], size) for name in LABELS}
            profile = {}
            def gradient(im):
                gray = np.asarray(im.crop(bounds).convert("L"), dtype=float)
                return ndi.gaussian_gradient_magnitude(gray, 1.25)
            anchor = gradient(image)
            controls = {suffix: gradient(read(root/f"avf{key[:-1]}{suffix}.png")) for suffix in "ac"}
            for label, mask in masks.items():
                y, x = np.nonzero(mask)
                if not envelope[(y+y0)//4, (x+x0)//4].all():
                    raise ValueError(f"{side} {key} {label} outside the qualified arm foreground")
                # Check adjacent optical texture using a band around the
                # conservative trace; never convert the gradient to tissue.
                edge = ndi.binary_dilation(mask, iterations=5) ^ ndi.binary_erosion(mask, iterations=4)
                check_y, check_x = np.nonzero(edge)
                safe = (check_y >=5)&(check_y < size[1]-5)&(check_x>=5)&(check_x < size[0]-5)
                profile[label] = {
                    "areaPx": int(mask.sum()),
                    "centreXY": [round(float(x.mean()+x0),3), round(float(y.mean()+y0),3)],
                    "neighbourSupport": {s: neighbour(anchor,b,(check_y[safe],check_x[safe])) for s,b in controls.items()},
                }
            results[side][key] = {
                "cores": profile,
                "minimumCoreToCorePx": {
                    f"{a}/{b}": clearance(masks[a],masks[b]) for i,a in enumerate(LABELS) for b in LABELS[i+1:]
                },
            }
    return {
        "sourceManifestSha256": actual["sourceManifestSha256"],
        "traceSha256": hashlib.sha256((EVIDENCE/"vhf-elbow-pilot-traces.json").read_bytes()).hexdigest(),
        "qualification": "Manual candidate optical cores and adjacent texture support only; no complete contours, contact, joint gaps, density or motion",
        "imageSides": results,
    }


def self_test():
    a = core([(18, 18), (40, 18), (40, 36), (18, 36)], (90,90))
    b = np.roll(a, 28, axis=1)
    assert clearance(a,b) == 6
    try:
        clearance(a,a)
    except ValueError:
        pass
    else:
        raise AssertionError("Should reject overlapped core traces")
    rng = np.random.default_rng(108)
    sample = rng.normal(size=(90,90))
    result = neighbour(sample, np.roll(sample, (2,-3), axis=(0,1)), np.nonzero(a))
    assert result == {"gradientPatchCorrelation": 1., "offsetXY": [-3,2]}
    try:
        neighbour(sample, rng.normal(size=(90,90)), np.nonzero(a))
    except ValueError:
        pass
    else:
        raise AssertionError("Should reject unrelated neighbour texture")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("plates", type=Path, nargs="?")
    args = p.parse_args()
    self_test()
    if args.plates:
        annotations = json.loads((EVIDENCE/"vhf-elbow-pilot-traces.json").read_text())
        print(json.dumps(inspect(args.plates, annotations), indent=2))
    else:
        print("Optical core gates passed")

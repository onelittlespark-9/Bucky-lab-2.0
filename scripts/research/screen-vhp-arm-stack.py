#!/usr/bin/env python3
"""Offline geometry screen of the original NLM male axial cryosection PNGs.

Courtesy of the U.S. National Library of Medicine. Does not modify images,
segment bones, infer attenuation or qualify a pose. Keeps no pixel data.
Inputs may use original a_vmNNNN.png names or NNNN.png.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.signal import fftconvolve

DOWNSAMPLE = 4
MAX_SHIFT = 32  # in analysis pixels, not native pixels
SIZE = (2048, 1216)
NAME = re.compile(r"(?:a_vm)?(\d+)\.png\Z")


def image_channels(path):
    with Image.open(path) as im:
        if im.size != SIZE or im.format != "PNG":
            raise ValueError(f"{path}: expected the unscaled official male PNG")
        small = im.convert("RGB").resize(
            (SIZE[0] // DOWNSAMPLE, SIZE[1] // DOWNSAMPLE), Image.Resampling.BOX
        )
        return np.asarray(small, dtype=np.int16)


def features(rgb):
    r, g, b = rgb.transpose(2, 0, 1)
    # Reject blue gel, black margins and the printed calibration strip.
    # This constrained screen is limited to the sampled upper-body plates.
    mask = (r > 75) & ((r - b) > 27) & (r >= g)
    mask[:12] = False
    mask[256:] = False
    mask = ndi.binary_closing(mask, iterations=2)
    islands, _ = ndi.label(mask)
    counts = np.bincount(islands.ravel())
    counts[0] = 0
    keep = np.flatnonzero(counts > 180)
    outline = np.zeros(mask.shape, dtype=bool)
    for k in keep:
        outline |= ndi.binary_fill_holes(islands == k)
    # Independent contrast feature in the interior of the trunk only.
    # No shoulders, arm outlines, blue border or printed scales drive it.
    lum = rgb.mean(axis=2, dtype=np.float32)
    texture = ndi.gaussian_filter(lum, 1) - ndi.gaussian_filter(lum, 4)
    interior = ndi.binary_erosion(outline, iterations=5)
    interior[:, :143] = False
    interior[:, 369:] = False
    interior[:65] = False
    interior[224:] = False
    # Separate held-out anatomy windows on the image-left and image-right.
    # A torso-matching shift alone is not evidence of arm alignment.
    colour_texture = ndi.gaussian_filter(lum, 1) - ndi.gaussian_filter(lum, 4)
    arm_core = ndi.binary_erosion(outline, iterations=3)
    arm_core[:58] = False
    arm_core[205:] = False
    left, right = colour_texture*arm_core, colour_texture*arm_core
    left[:, 137:] = 0
    right[:, :365] = 0
    texture *= interior
    return outline, texture, int(len(keep)), left, right


def alignment(fixed, moving, *, intensity=False, radius=MAX_SHIFT):
    if fixed.shape != moving.shape or not np.any(fixed) or not np.any(moving):
        raise ValueError("Mismatched inputs or empty registration features")
    a, b = np.asarray(fixed, np.float32), np.asarray(moving, np.float32)
    scores = fftconvolve(a, b[::-1, ::-1], mode="full")
    cy, cx = (n - 1 for n in a.shape)
    window = scores[cy-radius:cy+radius+1, cx-radius:cx+radius+1]
    yy, xx = np.unravel_index(np.argmax(window), window.shape)
    dy, dx = int(yy-radius), int(xx-radius)
    if intensity:
        den = float(np.linalg.norm(a) * np.linalg.norm(b))
        scale = lambda overlap: float(overlap) / den
    else:
        area = float(a.sum() + b.sum())
        scale = lambda overlap: float(overlap) / max(1., area - float(overlap))
    return {
        "movingToFixedPx": [dx*DOWNSAMPLE, dy*DOWNSAMPLE],
        "baseline": round(scale(scores[cy, cx]), 5),
        "best": round(scale(window[yy, xx]), 5),
        "limitHit": max(abs(dx), abs(dy)) == radius,
    }


def inspect(directory):
    paths = {}
    for path in directory.glob("*.png"):
        match = NAME.fullmatch(path.name)
        if match:
            idx = int(match[1])
            if idx in paths:
                raise ValueError(f"Duplicate slice {idx}")
            paths[idx] = path
    if len(paths) < 2:
        raise ValueError("At least two images are required")
    prior = None
    rows = []
    for i, path in sorted(paths.items()):
        contour, texture, components, left, right = features(image_channels(path))
        if prior:
            j, a, b, sha, n, old_left, old_right = prior
            coarse = alignment(a, contour)
            detail = alignment(b, texture, intensity=True)
            x, y = coarse["movingToFixedPx"]
            u, v = detail["movingToFixedPx"]
            # Flag, never apply. Agreement between independent features is
            # evidence of a step, not permission to resample anatomy.
            suspect = (
                i-j == 1 and max(abs(x), abs(y)) >= 8
                and max(abs(x-u), abs(y-v)) <= 4
                and coarse["best"] - coarse["baseline"] >= .006
                and detail["best"] - detail["baseline"] >= .04
                and not coarse["limitHit"] and not detail["limitHit"]
            )
            sides = {}
            if suspect:
                for side, first, second in (("imageLeft", old_left, left), ("imageRight", old_right, right)):
                    if np.any(first) and np.any(second):
                        sides[side] = alignment(first, second, intensity=True)
            rows.append({"from": j, "to": i, "step": i-j, "contour": coarse,
                         "internalTexture": detail, "heldOutTexture": sides, "flag": suspect,
                         "components": [n, components],
                         "sha256": [sha, hashlib.sha256(path.read_bytes()).hexdigest()]})
        prior = i, contour, texture, hashlib.sha256(path.read_bytes()).hexdigest(), components, left, right
    return {"identity": "NLM Visible Human male, original optical PNG",
            "units": "native raster pixels, not calibrated landmark distances",
            "flaggedAdjacentPairs": sum(r["flag"] for r in rows),
            "adjacentPairs": sum(r["step"] == 1 for r in rows),
            "pairs": rows, "qualification": "offline-screening-only"}


def self_test():
    a = np.zeros((88, 96), bool)
    a[22:44, 24:63] = True
    a[20:30, 32:40] = True
    a[42:65, 40:51] = True
    b = ndi.shift(a, (-3, 5), order=0, mode="constant", cval=0)
    r = alignment(a, b)
    assert r["movingToFixedPx"] == [-20, 12] and r["best"] == 1
    assert alignment(a, a)["movingToFixedPx"] == [0, 0]
    c = ndi.gaussian_filter(a.astype(np.float32), 1) - ndi.gaussian_filter(a.astype(np.float32), 4)
    d = ndi.shift(c, (-3, 5), order=0, mode="constant", cval=0)
    result = alignment(c, d, intensity=True)
    assert result["movingToFixedPx"] == [-20, 12] and result["best"] > .999
    try:
        alignment(a, np.zeros_like(a))
    except ValueError:
        pass
    else:
        raise AssertionError("Missing anatomy should not produce a registration result")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, nargs="?")
    args = parser.parse_args()
    self_test()
    if args.directory:
        print(json.dumps(inspect(args.directory), indent=2))
    else:
        print("Synthetic alignment, axis signs, zero-shift and missing-feature checks passed.")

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
        checksum = hashlib.sha256(path.read_bytes()).hexdigest()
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
                         "sha256": [sha, checksum]})
        prior = i, contour, texture, checksum, components, left, right
    return {"identity": "NLM Visible Human male, original optical PNG",
            "units": "native raster pixels, not calibrated landmark distances",
            "flaggedAdjacentPairs": sum(r["flag"] for r in rows),
            "adjacentPairs": sum(r["step"] == 1 for r in rows),
            "pairs": rows, "qualification": "offline-screening-only"}


def block_plan(report, first, last):
    if first >= last:
        raise ValueError("Invalid requested index interval")
    pairs = {(v["from"], v["to"]): v for v in report["pairs"]}
    offset = [0, 0]
    seams = []
    controls = 0
    peak_residual = 0
    source_hashes = {}
    for i in range(first, last):
        row = pairs.get((i, i+1))
        if row is None or row["step"] != 1:
            raise ValueError(f"Missing adjacency {i} → {i+1}; no block plan")
        h0, h1 = row["sha256"]
        for index, digest in ((i, h0), (i+1, h1)):
            if not re.fullmatch(r"[0-9a-f]{64}", digest):
                raise ValueError(f"Invalid source checksum at {index}")
            if index in source_hashes and source_hashes[index] != digest:
                raise ValueError(f"Source checksum mismatch at {index}")
            source_hashes[index] = digest
        dx, dy = row["contour"]["movingToFixedPx"]
        # A zero preferred shift is not proof of usable anatomy. In this
        # continuous 1-mm optical window a sudden contour loss must stop
        # the plan even if a correlation peak stays on the zero bin.
        if row["contour"]["best"] < .95:
            raise ValueError(f"Unresolved anatomy coverage change at {i} → {i+1}")
        if not row["flag"]:
            controls += 1
            peak_residual = max(peak_residual, abs(dx), abs(dy))
            # Do not silently cross a large unmatched jump.
            if max(abs(dx), abs(dy)) >= 8:
                raise ValueError(f"Unconfirmed contour jump at {i} → {i+1}")
            continue
        for name in ("imageLeft", "imageRight"):
            side = row["heldOutTexture"].get(name)
            # Both sides must verify the proposed *exact* offset, not
            # merely their own different optimum or a trunk-only match.
            if (not side or side["limitHit"]
                    or side["movingToFixedPx"] != [dx, dy]
                    or side["best"] < .84
                    or side["best"] - side["baseline"] < .17):
                raise ValueError(f"{name} did not confirm seam {i} → {i+1}")
        offset = [offset[0]+dx, offset[1]+dy]
        seams.append({"firstMovingIndex": i+1, "relativeShiftPx": [dx, dy],
                      "cumulativeShiftPx": offset, "evidence": row})
    return {"first": first, "last": last, "frames": last-first+1,
            "adjacentPairs": last-first, "controlPairs": controls,
            "largestUncorrectedContourTranslationPx": peak_residual,
            "anchorOffsetPx": [0, 0], "seams": seams,
            "sourceManifestSha256": hashlib.sha256(
                "".join(f"{i}:{source_hashes[i]}\n" for i in range(first,last+1)).encode("ascii")
            ).hexdigest(),
            "rule": "Apply the latest cumulative integer translation to all channels and any same-frame mask; never to skin alone.",
            "qualification": "offline local alignment plan, not a stitched volume or joint rig"}


def move_to_canvas(array, shift, padding):
    dx, dy = shift
    h, w = array.shape[:2]
    if max(abs(dx), abs(dy)) > padding:
        raise ValueError("Placement would crop data")
    x, y = padding+dx, padding+dy
    canvas = np.zeros((h+2*padding, w+2*padding, *array.shape[2:]), dtype=array.dtype)
    canvas[y:y+h, x:x+w] = array
    return canvas, (x, y)


def verify_integer_placement(directory, plan):
    # Exercise the local registration recipe on actual native RGB data.
    # Padded integer translation is lossless and does not invent slices.
    lookup = {}
    for p in directory.glob("*.png"):
        match = NAME.fullmatch(p.name)
        if match:
            lookup[int(match[1])] = p
    seams = {s["firstMovingIndex"]: s["cumulativeShiftPx"] for s in plan["seams"]}
    pairs = {s["firstMovingIndex"]: s for s in plan["seams"]}
    offset = [0, 0]
    padding = max([DOWNSAMPLE, *(abs(v) for s in seams.values() for v in s)])
    digest = hashlib.sha256()
    source_manifest = hashlib.sha256()
    prior_mask = None
    fixed_seams = []
    outlines = []
    for i in range(plan["first"], plan["last"]+1):
        p = lookup[i]
        source_manifest.update(f"{i}:{hashlib.sha256(p.read_bytes()).hexdigest()}\n".encode("ascii"))
        offset = seams.get(i, offset)
        with Image.open(p) as im:
            if im.size != SIZE:
                raise ValueError(f"{p}: changed native raster size")
            rgb = im.convert("RGB")
            native = np.array(rgb)
            small = np.asarray(rgb.resize(
                (SIZE[0]//DOWNSAMPLE, SIZE[1]//DOWNSAMPLE), Image.Resampling.BOX), dtype=np.int16)
        placed, (x, y) = move_to_canvas(native, offset, padding)
        if not np.array_equal(placed[y:y+SIZE[1], x:x+SIZE[0]], native):
            raise AssertionError("Placement must preserve every source pixel")
        digest.update(placed.tobytes())
        if padding % DOWNSAMPLE or any(n % DOWNSAMPLE for n in offset):
            raise ValueError("Recipe cannot be checked at the screen resolution")
        outline = features(small)[0]
        mask, _ = move_to_canvas(outline, [n//DOWNSAMPLE for n in offset], padding//DOWNSAMPLE)
        if i in pairs:
            iou = np.count_nonzero(mask & prior_mask) / np.count_nonzero(mask | prior_mask)
            if iou < .98 or abs(iou-pairs[i]["evidence"]["contour"]["best"]) > .0001:
                raise ValueError(f"Translated contour did not confirm seam near {i}")
            fixed_seams.append({"firstMovingIndex": i, "appliedContourIoU": round(float(iou), 5)})
        outlines.append(mask)
        prior_mask = mask
    if source_manifest.hexdigest() != plan["sourceManifestSha256"]:
        raise ValueError("Source changed between analysis and placement")
    stack = np.stack(outlines)
    ids, _ = ndi.label(stack)  # 6-neighbour connected optical foreground
    counts = np.bincount(ids.ravel())
    counts[0] = 0
    shapes = ndi.find_objects(ids)
    components = [
        {"voxels": int(counts[j]), "sliceRange": [plan["first"]+shape[0].start, plan["first"]+shape[0].stop-1],
         "placedXRangePx": [shape[2].start*DOWNSAMPLE, (shape[2].stop-1)*DOWNSAMPLE]}
        for j in np.flatnonzero(counts >= max(1, np.count_nonzero(stack)*.02))
        if (shape := shapes[j-1]) is not None
    ]
    components.sort(key=lambda c: c["placedXRangePx"][0])
    return {"paddingPx": padding, "nativePixelRoundTrips": plan["frames"],
            "registeredRgbSha256": digest.hexdigest(), "appliedSeams": fixed_seams,
            "largeOpticalComponents": components}


def self_test():
    a = np.zeros((88, 96), bool)
    a[22:44, 24:63] = True
    a[20:30, 32:40] = True
    a[42:65, 40:51] = True
    moved, (x, y) = move_to_canvas(a, (5, -3), 5)
    assert np.array_equal(moved[y:y+a.shape[0], x:x+a.shape[1]], a)
    assert np.count_nonzero(moved) == np.count_nonzero(a)
    b = ndi.shift(a, (-3, 5), order=0, mode="constant", cval=0)
    r = alignment(a, b)
    assert r["movingToFixedPx"] == [-20, 12] and r["best"] == 1
    assert alignment(a, a)["movingToFixedPx"] == [0, 0]
    c = ndi.gaussian_filter(a.astype(np.float32), 1) - ndi.gaussian_filter(a.astype(np.float32), 4)
    d = ndi.shift(c, (-3, 5), order=0, mode="constant", cval=0)
    result = alignment(c, d, intensity=True)
    assert result["movingToFixedPx"] == [-20, 12] and result["best"] > .999
    def row(src, shift, flag):
        e = {"movingToFixedPx": shift, "best": .95, "baseline": .40, "limitHit": False}
        return {"from": src, "to": src+1, "step": 1, "contour": e, "flag": flag,
                "sha256": [f"{src:064x}", f"{src+1:064x}"],
                "heldOutTexture": {"imageLeft": dict(e), "imageRight": dict(e)}}
    plan = block_plan({"pairs": [row(1,[-12,0],True), row(2,[0,0],False), row(3,[12,0],True)]}, 1, 4)
    assert [v["cumulativeShiftPx"] for v in plan["seams"]] == [[-12,0],[0,0]]
    assert plan["frames"] == 4 and plan["controlPairs"] == 1
    dropout = row(1,[0,0],False)
    dropout["contour"]["best"] = .75
    bad_side = row(1,[-12,0],True)
    bad_side["heldOutTexture"]["imageRight"]["movingToFixedPx"] = [8,0]
    conflicting = row(2,[0,0],False)
    conflicting["sha256"][0] = "f"*64
    for bad in ([], [row(1,[8,0],False)], [dropout], [bad_side], [row(1,[0,0],False), conflicting]):
        try:
            block_plan({"pairs": bad}, 1, 3 if len(bad)==2 else 2)
        except ValueError:
            pass
        else:
            raise AssertionError("Incomplete or independently unmatched input must not produce a plan")
    try:
        alignment(a, np.zeros_like(a))
    except ValueError:
        pass
    else:
        raise AssertionError("Missing anatomy should not produce a registration result")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, nargs="?")
    parser.add_argument("--block", type=int, nargs=2, metavar=("FIRST","LAST"))
    parser.add_argument("--verify-placement", action="store_true")
    args = parser.parse_args()
    if args.verify_placement and (not args.directory or not args.block):
        parser.error("--verify-placement requires a directory and --block")
    self_test()
    if args.directory:
        report = inspect(args.directory)
        output = block_plan(report, *args.block) if args.block else report
        if args.verify_placement:
            output["placementCheck"] = verify_integer_placement(args.directory, output)
        print(json.dumps(output, indent=2))
    else:
        print("Synthetic alignment, axis signs, cumulative offsets and fail-closed checks passed.")

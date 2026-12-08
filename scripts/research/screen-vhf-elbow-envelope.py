#!/usr/bin/env python3
"""Offline bilateral optical foreground qualification, not a joint segmentation.

Courtesy of the U.S. National Library of Medicine. Original female
cryosection PNGs are processed in archived a/b/c order. No original image,
HU calibration, artist skin, or generated geometry is distributed here.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

NAME = re.compile(r"(?:avf)?(\d+)([abc])\.png\Z")
NATIVE_SIZE = (2048, 1216)
DOWNSAMPLE = 4


def ordinal(name):
    m = NAME.fullmatch(name)
    return None if not m else int(m[1])*3 + "abc".index(m[2])


def plate(index):
    return str(index//3)+"abc"[index%3]


def side_masks(rgb, low_light=False):
    r, g, b = rgb.transpose(2, 0, 1)
    cut, contrast, red_green = (40,16,-8) if low_light else (48,18,0)
    tissue = (r>cut)&(r-b>contrast)&(r-g>=red_green)
    tissue[:20] = False
    tissue[248:] = False
    # Choose components before any morphology; neither arm is cut out
    # of the torso with an artificial rectangle.
    labels, _ = ndi.label(tissue)
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    candidates = np.flatnonzero(counts >= 1000)
    centre_of_mass = ndi.center_of_mass(tissue, labels, candidates)
    masks = []
    for low, high in ((55, 137), (390, 480)):
        chosen = [i for i, (_,x) in zip(candidates, centre_of_mass) if low <= x <= high]
        if len(chosen) != 1:
            raise ValueError("Arm foreground could not be independently separated")
        seed = labels==chosen[0]
        # Seal at most a two-sample gap in the already isolated outline
        # before filling enclosed material-colour holes. This cannot
        # merge in another component and is not a tissue density label.
        mask = ndi.binary_fill_holes(seed | ndi.binary_closing(seed, iterations=2))
        y, x = np.nonzero(mask)
        if x.min()<=16 or x.max()>=496 or y.min()<=20 or y.max()>=247:
            raise ValueError("Possible mask clipping at native screen boundary")
        masks.append(mask)
    if np.any(masks[0]&masks[1]):
        raise ValueError("The two arm foregrounds must be disjoint")
    return masks


def continuity(previous, current):
    A, B = np.count_nonzero(previous), np.count_nonzero(current)
    iou = np.count_nonzero(previous&current)/np.count_nonzero(previous|current)
    if iou < .94 or max(A,B) > min(A,B)*1.07:
        raise ValueError(f"Unresolved contour break: IoU {iou:.4f}, areas {A}/{B}")
    return float(iou)


def test_volume(stack):
    labels,n = ndi.label(stack)  # neighbour-connected through actual adjacent plates
    if n != 1:
        raise ValueError(f"Expected one uninterrupted candidate arm shell, found {n} components")
    region=ndi.find_objects(labels)[0]
    if region[0].start!=0 or region[0].stop!=stack.shape[0]:
        raise ValueError("Candidate fails to span the full inspected block")
    packed = np.packbits(stack.reshape(-1))
    return {"foregroundVoxels":int(np.count_nonzero(stack)),
            "maskShapeZyx":list(stack.shape),"maskSha256":hashlib.sha256(packed.tobytes()).hexdigest(),
            "boxZyxHalfOpen":[[s.start,s.stop] for s in region]}


def inspect(root, first, last):
    if not first < last:
        raise ValueError("Invalid requested ordinal interval")
    inputs={}
    for p in root.glob("*.png"):
        i=ordinal(p.name)
        if i is None:
            continue
        if i in inputs:
            raise ValueError(f"Duplicate {plate(i)}")
        inputs[i]=p
    expected=range(first,last+1)
    missed=[plate(i) for i in expected if i not in inputs]
    if missed:
        raise ValueError(f"Missing actual plates: {', '.join(missed[:8])}")
    series=[[],[]]
    ious=[[],[]]
    sha=hashlib.sha256()
    checksums=set()
    agreement=[[],[]]
    for i in expected:
        p=inputs[i]
        checksum=hashlib.sha256(p.read_bytes()).hexdigest()
        if checksum in checksums:
            raise ValueError(f"{plate(i)} duplicates an earlier optical frame")
        checksums.add(checksum)
        sha.update(f"{plate(i)}:{checksum}\n".encode("ascii"))
        with Image.open(p) as im:
            if im.format!="PNG" or im.size!=NATIVE_SIZE:
                raise ValueError(f"{p}: not an unscaled native female PNG")
            pixels=np.asarray(im.convert("RGB").resize((512,304),Image.Resampling.BOX),dtype=np.int16)
        try:
            masks=side_masks(pixels)
            check=side_masks(pixels, low_light=True)
            for j,mask in enumerate(masks):
                # A second, lower-light optical threshold must agree;
                # do not accept the nominal result on one threshold alone.
                agreement[j].append(continuity(mask,check[j]))
                if series[j]:
                    ious[j].append(continuity(series[j][-1],mask))
                series[j].append(mask)
        except ValueError as exc:
            raise ValueError(f"{plate(i)}: {exc}") from exc
    outputs=[]
    for masks,scores,sensitivity in zip(series,ious,agreement):
        volume=test_volume(np.stack(masks))
        A=[np.count_nonzero(m) for m in masks]
        volume.update({"minimumAdjacentIoU":min(scores), "meanAdjacentIoU":sum(scores)/len(scores),
                       "minimumAreaAnalysisPx":int(min(A)),"maximumAreaAnalysisPx":int(max(A)),
                       "minimumThresholdAgreementIoU":min(sensitivity)})
        outputs.append(volume)
    return {"firstPlate":plate(first),"lastPlate":plate(last),"frames":last-first+1,
            "nominalSpacingZyxMm":[.33,1.32,1.32],"sourceManifestSha256":sha.hexdigest(),
            "imageLeft":outputs[0],"imageRight":outputs[1],
            "qualification":"separate external foreground only; no articular or material labels"}


def self_test():
    assert ordinal("avf1515c.png")+1==ordinal("1516a.png") and ordinal("1516d.png") is None
    a=np.zeros((304,512,3),np.int16);a[:,:,2]=130
    for x0,x1 in ((75,133),(163,370),(399,457)):
        a[65:130,x0:x1]=[158,111,92]
    left,right=side_masks(a)
    assert np.count_nonzero(left)==np.count_nonzero(right)==65*58
    assert continuity(left,left)==1
    assert test_volume(np.stack([left,left]))["foregroundVoxels"]==2*65*58
    try:
        continuity(left,np.roll(left,9,axis=1))
    except ValueError:
        return
    raise AssertionError("A source contour loss must fail closed")


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("directory",type=Path,nargs="?")
    p.add_argument("--first",default="1515a")
    p.add_argument("--last",default="1575c")
    args=p.parse_args()
    self_test()
    if args.directory:
        start=ordinal(args.first+".png"); end=ordinal(args.last+".png")
        if start is None or end is None:
            p.error("Plate indices need a, b or c")
        print(json.dumps(inspect(args.directory,start,end),indent=2))
    else:
        print("Native plate ordering, bilateral extraction, continuity and dropout checks passed.")

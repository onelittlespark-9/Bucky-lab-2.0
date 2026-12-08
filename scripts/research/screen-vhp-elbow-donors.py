#!/usr/bin/env python3
"""Check lower-bound axial separation, not joint clearance or contact."""
import argparse
import hashlib
import json
from pathlib import Path
from struct import unpack_from

import numpy as np

REVISION = "9cdfccfc74a42ea657c2adf055513e6371239f49"
STL = np.dtype([("normal", "<f4", (3,)), ("vertices", "<f4", (3, 3)), ("attribute", "<u2")])
SHA256 = {
    "HUMERUS_LEFT": "64c33b3c99f368b161aead5757bc2575648377d8c2ede1a64a202ef62e3976bf",
    "HUMERUS_RIGHT": "2a40bd7a64866120e6bbadee0762eb6f03dce00a2e8d28cfb1cc0a216dff4676",
    "RADIUS_LEFT": "9da93ae2a8efd8380210465efc7f3ceb50310e96223b9fa131a383876d082fc3",
    "RADIUS_RIGHT": "a31e7d178a6bb1974be710569637f18dfa3f47180f7dd4173b5995f63de1c533",
    "ULNA_LEFT": "97bf07c86eb1fa366305783b3e753e2aed19203adbd23f851086c0b0315c7861",
    "ULNA_RIGHT": "b563deb94f3471fea9e0d13c2093fc18f197f91ce3459936c35cf15650e8b6d5",
}


def z_interval(data):
    if len(data) < 84:
        raise ValueError("Missing binary STL header")
    count = unpack_from("<I", data, 80)[0]
    if not count or len(data) != 84+count*STL.itemsize:
        raise ValueError("Wrong binary STL triangle count")
    coord = np.frombuffer(data, dtype=STL, offset=84, count=count)["vertices"]
    if not np.isfinite(coord).all():
        raise ValueError("Non-finite triangle vertex")
    return float(coord[...,2].min()), float(coord[...,2].max())


def gap(a, b):
    # A triangle is the convex hull of its vertices. If projected axial
    # intervals are disjoint, this is a lower bound on 3D surface distance.
    return max(0., a[0]-b[1], b[0]-a[1])


def inspect(root):
    bounds = {}
    for named, checksum in SHA256.items():
        data = (root/(named+".stl")).read_bytes()
        if hashlib.sha256(data).hexdigest() != checksum:
            raise ValueError(f"{named}: not the pinned donor asset")
        bounds[named] = z_interval(data)
    checks = {
        f"{side}_{bone}": round(gap(bounds[f"HUMERUS_{side}"], bounds[f"{bone}_{side}"]), 3)
        for side in ("LEFT", "RIGHT") for bone in ("RADIUS", "ULNA")
    }
    return {"revision": REVISION, "zBounds": bounds, "minimumSeparationFromZBounds": checks,
            "qualification": "no elbow surface rescue from these CT-derived meshes"}


def self_test():
    assert gap((0, 2), (3, 5)) == gap((3, 5), (0, 2)) == 1
    assert gap((0, 2), (1, 3)) == 0
    tri = np.zeros(1, STL)
    tri["vertices"][0,:,2] = [5, 12, -3]
    header = bytes(80)+bytes([1,0,0,0])
    assert z_interval(header+tri.tobytes()) == (-3,12)
    try:
        z_interval(header+tri.tobytes()[:-1])
    except ValueError:
        return
    raise AssertionError("Incomplete STL must not produce bounds")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, nargs="?")
    args = parser.parse_args()
    self_test()
    if args.directory:
        print(json.dumps(inspect(args.directory), indent=2))
    else:
        print("Binary STL and projected interval tests passed.")

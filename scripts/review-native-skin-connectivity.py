"""Offline only. Trace the exact triangle-blocked graph; never seal facial openings."""
import argparse
import hashlib
import json
import subprocess
from collections import deque
from pathlib import Path

SOURCE = {
    "FJ2810": "21406d8210a3e1e6127f1bcfb97d6ebdfa16cb831c1e04de1b04e0aa7efa1148",
    "FJ3152": "00d8a475c88eb095eae690abaf09afada3b40c2350e20596b7b9ed438df12fcb",
    "FJ3288": "27a4c06745034cacda0118bbec67506d41849282c6bee7d103a69c723ddcecc8",
    "FJ3393": "5390914955b434b01c0328929479926c45ef65b7cf251ba71b200d7c3322a47d",
    "FJ3162": "b7c4cd93b0b6a17d941df8500cc600182a27f50042adf73c769d8347e1258943",
    "FJ3259": "103d637aa4c949b20dc9306b1cc0da64625cfddcf8df82719eda73d35ad00183",
    "FJ3365": "fdb4ca8433fbc2c528e2b5e6ed68d659f787febd46401a564920f947f9f76356",
    "FJ3282": "75e0119fc1098a30c2b966776ac7da5b745bff99152d61c9948d6a7bc1aca671",
    "FJ3387": "4f206c177346e599d4d832d4fafc4b2994d2390b4eeefa9a0bc1009685cf2f86",
    "FJ3279": "b283897f55658f79e4836696759d81c00abe28297f4503c28f75ee9a8a9beb79",
    "FJ3384": "08014176403e58447e7f86b4fabb54a73748e098ffb33daf7a0b804c49ec1ffc",
    "FJ3262": "531b1494af8a64b4ba651544fc2f61af71150c0f88f1210b266f2f758ae0880c",
    "FJ3368": "7cb62a309c0b5adf510513e1e3c32bcee0c1e8a91446e5ed729f16c195288e32",
}

class Grid:
    def __init__(self, binary, meta):
        self.mask = binary.read_bytes()
        self.nx, self.ny, self.nz = meta["shape"]
        self.o, self.step = meta["origin"], meta["step"]
        self.plane = self.nx * self.ny
        assert len(self.mask) == self.nz * self.plane

    def index(self, point):
        x, y, z = [round((a - b) / self.step) for a, b in zip(point, self.o)]
        assert 0 <= x < self.nx and 0 <= y < self.ny and 0 <= z < self.nz
        return z * self.plane + y * self.nx + x

    def point(self, index):
        coords = (index % self.nx, index // self.nx % self.ny, index // self.plane)
        return tuple(round(a + b * self.step, 4) for a, b in zip(self.o, coords))

    def enclosed(self, point):
        return not self.mask[self.index(point)] & 8

    def runs(self, y, z):
        row = self.index((self.o[0], y, z))
        changes = []
        previous = False
        for i in range(self.nx):
            current = not self.mask[row + i] & 8
            if current != previous:
                changes.append(self.point(row + i)[0] - self.step / 2)
                previous = current
        assert not previous
        return list(zip(changes[::2], changes[1::2]))

    def anterior_path(self, point, cap=None):
        # Only search the anterior upper source; the constraint can miss
        # portals but cannot make a blocked edge traversable.
        start = self.index(point)
        zmin = self.index((0, -100, 1450)) // self.plane
        zmax = self.nz - 1 if cap is None else int((cap - self.o[2]) / self.step)
        queue = deque([start])
        parent = {start: None}
        while queue:
            p = queue.popleft()
            x, y, z = p % self.nx, p // self.nx % self.ny, p // self.plane
            if y == 0:
                result = [p]
                while parent[p] is not None:
                    p = parent[p]
                    result.append(p)
                return [self.point(n) for n in reversed(result)]
            for amount, bit, valid in ((1, 1, x + 1 < self.nx), (-1, 1, x > 0),
                                        (self.nx, 2, y + 1 < self.ny), (-self.nx, 2, y > 0),
                                        (self.plane, 4, z < zmax), (-self.plane, 4, z > zmin)):
                q = p + amount
                if valid and q not in parent and not self.mask[min(p, q)] & bit:
                    queue.append(q)
                    parent[q] = p
        return None

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("solver", type=Path)
    parser.add_argument("source", type=Path)
    parser.add_argument("evidence", type=Path)
    args = parser.parse_args()
    args.evidence.mkdir(parents=True, exist_ok=True)
    vertices = {}
    for key, expected in SOURCE.items():
        archive = (args.source / f"{key}.obj").read_bytes()
        assert hashlib.sha256(archive).hexdigest() == expected, key
        if key != "FJ2810":
            vertices[key] = [tuple(map(float, line.split()[1:4]))
                             for line in archive.splitlines() if line.startswith(b"v ")]
    records = []
    for step, phase in ((2, .131), (2, .527), (1.5, .283)):
        def solve(suffix, *caps):
            base = args.evidence / f"{step}-{phase}-{suffix}"
            out = base.with_suffix(base.suffix + ".bin")
            run = subprocess.run([str(args.solver.resolve()), str(args.source / "FJ2810.obj"),
                                  str(step), str(phase), str(out), *map(str, caps)],
                                 check=True, text=True, capture_output=True)
            base.with_suffix(base.suffix + ".json").write_text(run.stdout)
            meta = json.loads(run.stdout)
            return Grid(out, meta), meta["interiorLitres"]

        raw, shell = solve("raw")
        under, bulk = solve("1513cap", -85, 1513)
        over, flooded = solve("1516cap", -85, 1516)
        assert 3.4 < shell < 3.5 and 67 < bulk < 67.2 and 3.2 < flooded < 3.4
        seed = (0, -100, 1504)
        assert under.enclosed(seed) and not raw.enclosed(seed) and not over.enclosed(seed)
        path = raw.anterior_path(seed)
        assert path, "Reproduce graph connection to anterior exterior"
        peak = max(p[2] for p in path)
        assert 1513 < peak < 1519
        assert any(10 < abs(x) < 30 and -187 < y < -156 and 1513 < z < 1519 for x, y, z in path)
        assert under.anterior_path(seed, cap=1513) is None, "Capped control should block the same path"
        hip_forearm = under.runs(-103, 1100)
        legs = under.runs(-85, 600)
        assert len(hip_forearm) == 3 and len(legs) == 2
        assert legs[1][0] - legs[0][1] > 12
        assert min(b[0] - a[1] for a, b in zip(hip_forearm, hip_forearm[1:])) > 25
        escaped = {key: [p for p in points if not under.enclosed(p)]
                   for key, points in vertices.items()}
        # Publish real near-boundary misses instead of inflating the skin.
        assert not any(points for key, points in escaped.items() if key != "FJ3288")
        assert len(escaped["FJ3288"]) <= 2
        records.append(dict(step=step, phase=phase, shellL=shell, boundedL=bulk, floodedL=flooded,
                            escaped=escaped, acrossArmsAndTorso=hip_forearm, acrossBothLegs=legs,
                            pathPeakZ=peak, path=path))
    summary = dict(boneVertexRecords=sum(map(len, vertices.values())), grids=records)
    (args.evidence / "connectivity.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps({**summary, "grids":[{k:v for k,v in d.items() if k != "path"} for d in records]}, indent=2))

if __name__ == "__main__":
    main()

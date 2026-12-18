"""Compare strict triangle crossings in exact posed Knee exports.

Use after review-knee-flexion.ts with KNEE_FLEXION_AUDIT_DIR set.
Requires NumPy and Rtree. Coplanar overlaps and boundary-only contacts are
outside this test, and integer angle samples do not prove continuous safety.
"""
from collections import Counter
import json
from pathlib import Path
import sys
import numpy as np
from chest_fit_collisions import find_crossings

root = Path(sys.argv[1])
metadata = json.loads((root / 'manifest.json').read_text())
layers = np.fromfile(root / 'layers.bin', '<u2')
skin = metadata['skinLayer']
bones = metadata['boneCount']
keep = (layers < bones) | (layers == skin)
names = metadata['names']
for deg in metadata['points']:
    pos = np.fromfile(root / f'{deg}.bin', '<f4').reshape(-1, 3, 3)[keep]
    # Pair filtering uses indexed shared vertices, not approximate welding.
    vertices, inverse = np.unique(pos.reshape(-1, 3), return_inverse=True, axis=0)
    pairs = find_crossings(vertices.astype('f8'), inverse.reshape(-1, 3))
    counts = Counter(tuple(sorted(pair)) for pair in layers[keep][pairs].tolist())
    print(json.dumps({'angle': deg, 'crossings': {f'{names[a]} / {names[b]}': count
          for (a, b), count in sorted(counts.items()) if a != b or a == skin}}), flush=True)

"""Offline exact mesh contacts and conservative source-surface proximity screen."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
import vtk
from vtk.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray

def digest(data):
    return hashlib.sha256(data).hexdigest()

def polydata(triangles):
    vertices, ix = np.unique(triangles.reshape(-1, 3), axis=0, return_inverse=True)
    points = vtk.vtkPoints()
    points.SetData(numpy_to_vtk(vertices.astype(np.float64), deep=True))
    cells = vtk.vtkCellArray()
    cells.SetData(numpy_to_vtkIdTypeArray(np.arange(0, ix.size + 1, 3, dtype=np.int64), deep=True),
                  numpy_to_vtkIdTypeArray(ix.astype(np.int64), deep=True))
    poly = vtk.vtkPolyData()
    poly.SetPoints(points)
    poly.SetPolys(cells)
    return poly, vertices

def contacts(fixed, moving):
    f = vtk.vtkCollisionDetectionFilter()
    f.SetInputData(0, fixed)
    f.SetInputData(1, moving)
    identity = vtk.vtkMatrix4x4()
    change = vtk.vtkMatrix4x4()
    f.SetMatrix(0, identity)
    f.SetMatrix(1, change)
    f.SetCollisionModeToFirstContact()
    f.SetNumberOfCellsPerNode(4)
    def clear(r, t):
        matrix = np.eye(4)
        matrix[:3, :3], matrix[:3, 3] = r, t
        change.DeepCopy(matrix.reshape(-1))
        f.Update()
        return f.GetNumberOfContacts() == 0
    return clear

def run(root):
    pack = (root / 'forearm.bin').read_bytes()
    index = (root / 'index.json').read_bytes()
    assert digest(pack) == '2b8d1e2f94639dfe378c1905f4b0b35f46c675d7b78967e6fb357664537f9842'
    assert hashlib.sha1(b'blob ' + str(len(index)).encode() + b'\x00' + index).hexdigest() == '0dd567ae92268daa59fb232b07467de93e9011d4'
    metadata = (root / 'forearm.json').read_bytes()
    assert digest(metadata) == 'd0a09449b2d438132978eea1062d1810d3845627dfdc938843d2cf977b609688'
    meta = json.loads(metadata)
    landmarks = json.loads(index)['landmarks']
    names = ['ta2-1180.l', 'ta2-1210.l', 'ta2-1230.l']
    ids = [meta['bones'].index(n) for n in names]
    data = np.frombuffer(pack, dtype=[('layer', '<u4'), ('pos', '<f4', (3, 3))], offset=16)
    triangles = [data['pos'][data['layer'] == i] for i in ids]
    meshes = [polydata(t) for t in triangles]
    def samples(tri, verts):
        # Include native face centroids and deduplicated edge midpoints.
        return np.unique(np.vstack([verts, tri.mean(axis=1),
                   ((tri + np.roll(tri, 1, axis=1)) / 2.).reshape(-1, 3)]), axis=0)
    surfaces = [samples(t, m[1]) for t, m in zip(triangles, meshes)]
    h = surfaces[0]
    def landmark(n):
        entry = landmarks[n]
        assert entry['bone'] == names[0]
        return (np.array(entry['p']) - [.245, .975, -.018]) * 1000
    a, b = map(landmark, ['1207', '1209'])
    pivot, axis = (a + b) / 2, (b - a) / np.linalg.norm(b - a)
    # Fiducials define two local native patches, not a cartilage segmentation.
    # Retain only points close to the paired source bone in the supplied pose.
    pairs = []
    for moving, distal, label in zip(meshes[1:], surfaces[1:], ('1202', '1201')):
        head = distal[distal[:, 1] >= distal[:, 1].max() - 26.]
        tree = cKDTree(head)
        patch = h[np.linalg.norm(h - landmark(label), axis=1) <= 13.]
        patch = patch[tree.query(patch)[0] <= 7.]
        assert len(patch) >= 30
        baseline = np.percentile(tree.query(patch)[0], 25.)
        pairs.append((tree, patch, baseline, contacts(meshes[0][0], moving[0])))
    print(json.dumps({'patches': [{'points':len(p),'nativeP25Mm':float(g)} for _, p, g, _ in pairs]}), flush=True)

    for sign in [1, -1]:
        grid = np.array(np.meshgrid(np.arange(-1.5, 1.51, .5), np.arange(-4., 4.01, .5),
                                    np.arange(-4., 4.01, .5))).reshape(3, -1).T
        grid = grid[np.linalg.norm(grid, axis=1) <= 4.]
        norms = np.linalg.norm(grid, axis=1)
        last = np.zeros((1, 3))
        for degrees in range(0, 91, 5):
            r = Rotation.from_rotvec(np.deg2rad(sign * degrees) * axis).as_matrix()
            t = pivot - r @ pivot
            witness = []
            for tree, patch, baseline, _ in pairs:
                native = (patch[None, :, :] - t - grid[:, None, :]) @ r
                d = tree.query(native)[0]
                witness.append(np.percentile(d, 25., axis=1) - baseline)
            evidence = np.array(witness).T
            feasible = np.where((evidence <= 2.).all(axis=1))[0]
            possible = [i for i in feasible if all(clear(r, t + grid[i]) for _, _, _, clear in pairs)]
            # Dynamic nearest-neighbour connectivity: not a greedy single path.
            step = 1.25 if degrees else 1.
            reach = [i for i in possible if len(last) and np.min(np.linalg.norm(last - grid[i], axis=1)) <= step]
            minimum = min((norms[i] for i in possible), default=None)
            last = grid[reach]
            print(json.dumps({'degrees': sign * degrees, 'candidates':len(grid), 'patchClose':len(feasible),
                              'collisionFreeAndClose':len(possible), 'connected':len(last),
                              'minimumGlideMm': minimum}), flush=True)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Directory with forearm.bin, forearm.json and pinned DVC index.json')
    run(parser.parse_args().source)

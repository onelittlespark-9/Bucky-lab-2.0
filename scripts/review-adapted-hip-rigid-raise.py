"""Reject/advance a rigid-bone engineering fixture; not an anatomical motion model."""
import json
import sys

import numpy as np
import vtk
from vtk.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray

data = json.load(open(sys.argv[1]))
v = lambda x: np.asarray(x, dtype=np.float64)


def poly(tri):
    points = vtk.vtkPoints()
    points.SetData(numpy_to_vtk(tri.reshape(-1, 3), deep=True))
    cells = vtk.vtkCellArray()
    cells.SetData(numpy_to_vtkIdTypeArray(np.arange(0, tri.shape[0]*3+1, 3, dtype=np.int64), deep=True),
                  numpy_to_vtkIdTypeArray(np.arange(tri.shape[0]*3, dtype=np.int64), deep=True))
    out = vtk.vtkPolyData()
    out.SetPoints(points)
    out.SetPolys(cells)
    return out


def contacts(first, second):
    detector = vtk.vtkCollisionDetectionFilter()
    detector.SetInputData(0, first)
    detector.SetInputData(1, second)
    identity = vtk.vtkMatrix4x4()
    detector.SetMatrix(0, identity)
    detector.SetMatrix(1, identity)
    detector.SetBoxTolerance(0)
    detector.SetCellTolerance(0)
    detector.SetCollisionModeToAllContacts()
    detector.Update()
    return detector.GetNumberOfContacts()


def locator(p):
    loc = vtk.vtkCellLocator()
    loc.SetDataSet(p)
    loc.BuildLocator()
    return loc


def hit(loc, start, end):
    t, sub, cell = vtk.reference(0.), vtk.reference(0), vtk.reference(0)
    return loc.IntersectWithLine(start, end, 1e-7, t, [0., 0., 0.], [0., 0., 0.], sub, cell) != 0


def room(tri, case):
    return tri[..., [0, 2, 1]] + [-case['midline'], case['height']-case['posterior'], 0]


def raise_fixture(tri, pivot, angle):
    c, s = np.cos(np.deg2rad(angle)), np.sin(np.deg2rad(angle))
    # Native longitudinal Y is superior, Z is anterior. Rotate cranially
    # about the sampled hip centre; maintain the exact rest knee relationship.
    mat = np.array([[1, 0, 0], [0, c, s], [0, -s, c]])
    return (tri-pivot) @ mat.T + pivot


def endpoints(g):
    source, centre, normal, across, joint = (v(g[k]) for k in ('source', 'centre', 'towardSource', 'horizontal', 'target'))
    d = joint-source
    t = -np.dot(source-centre, normal) / np.dot(d, normal)
    assert t > 1
    p = source+t*d-centre
    xy = [np.dot(p, across), p[1]]
    pts = []
    # Geometric witness around the projected model head only; not a
    # clinical region of interest or conventional collimation setting.
    for x in np.arange(xy[0]-30, xy[0]+30, 3):
        for y in np.arange(xy[1]-30, xy[1]+30, 3):
            assert abs(x) < 150 and abs(y) < 120
            pts.append(tuple(centre+x*across+[0, y, 0]))
    return tuple(source), pts


by_case = []
for case in data['cases']:
    moving = 'r' if case['side']=='Left' else 'l'
    affected = 'l' if moving=='r' else 'r'
    bone = lambda code, side: v(data['meshes']['ta2-'+code+'.'+side]).reshape(-1, 3, 3)
    pelvis, other = poly(bone('1307', moving)), poly(bone('1360', affected))
    pivot = v(case['pivot'])
    neutral = [bone(code, moving) for code in ('1360', '1390', '1397', '1427')]
    source, pts = endpoints(case['frame'])
    rows = []
    for angle in [0, 20, 40, 60, 80, 90, 100]:
        meshes = [raise_fixture(b, pivot, angle) for b in neutral]
        for got, ref in zip(meshes, neutral):
            assert np.max(np.abs(np.linalg.norm(got[:, 1]-got[:, 0], axis=1)-np.linalg.norm(ref[:, 1]-ref[:, 0], axis=1))) < 1e-9
        coll = contacts(pelvis, poly(meshes[0]))
        other_coll = sum(contacts(other, poly(b)) for b in meshes)
        locs = [locator(poly(room(b,case))) for b in meshes]
        masks = np.array([[hit(loc, source, end) for end in pts] for loc in locs])
        row = {'fixtureDegrees': angle, 'hemipelvisFemurPairs': coll,
               'affectedFemurPairs': other_coll, 'eachBoneScreenHits': masks.sum(axis=1).tolist(),
               'anyBoneScreenHits': int(masks.any(axis=0).sum()), 'screenSamples': len(pts)}
        rows.append(row)
        print(case['side'], json.dumps(row), flush=True)
    assert rows[0]['anyBoneScreenHits'] == 315
    assert all(r['anyBoneScreenHits'] == 0 for r in rows[1:])
    assert all(r['hemipelvisFemurPairs'] > rows[0]['hemipelvisFemurPairs'] for r in rows[1:])
    assert all(r['affectedFemurPairs'] == 0 for r in rows)
    by_case.append(rows)
assert all(len(r)==7 for r in by_case)

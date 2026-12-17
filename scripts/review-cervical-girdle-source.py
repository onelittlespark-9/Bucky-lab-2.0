#!/usr/bin/env python3
"""Offline s1397 label/grid and cervical crop audit (NumPy, SciPy, VTK)."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET
from zipfile import ZipFile

import numpy as np
from scipy.ndimage import binary_erosion, generate_binary_structure, label
from scipy.spatial import cKDTree
from vtkmodules.util.numpy_support import vtk_to_numpy
from vtkmodules.vtkIOXML import vtkXMLImageDataReader


def digest(path):
    with path.open('rb') as handle:
        return hashlib.file_digest(handle, 'sha256').hexdigest()


def load_image(archive, members, name, tmp):
    # Each XML member comes from the digest-verified archive. Read only used members.
    local = tmp / 'selected.vti'
    local.write_bytes(archive.read(members[name]))
    reader = vtkXMLImageDataReader()
    reader.SetFileName(str(local))
    reader.Update()
    image = reader.GetOutput()
    direction = image.GetDirectionMatrix()
    info = (image.GetDimensions(), image.GetOrigin(), image.GetSpacing(),
            tuple(direction.GetElement(i, j) for i in range(3) for j in range(3)))
    data = vtk_to_numpy(image.GetPointData().GetScalars()).copy()
    return info, data.reshape(info[0][::-1])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('publisher_archive', type=Path)
    args = parser.parse_args()
    assert digest(args.publisher_archive) == 'fd8ade8dd658d6c1db372cb7276f735483d3dfaa8292d13ed87f271a4620e7e0'
    case = Path('public/cases/totalseg-s1397')
    manifest = json.loads((case / 'manifest.json').read_text())
    assert manifest['source']['case'] == 's1397'
    registered = Path('public/anatomy/registered-cervical-spine/source.json')
    assert digest(registered) == '3d83986a2a0600ea068b283fe554c47e71524484cd0aba61dc92c8d0e37f4bee'
    crop = json.loads(registered.read_text())['sourceBounds']
    kept = (crop['z0'], crop['z1'])
    label_names = ('autochthon_left', 'autochthon_right', 'sternum', 'vertebrae_C7', 'vertebrae_T1',
                   'rib_left_1', 'rib_right_1', 'clavicula_left', 'clavicula_right',
                   'scapula_left', 'scapula_right', 'humerus_left', 'humerus_right')
    results, points, grids = {}, {}, {}
    six = generate_binary_structure(3, 1)
    with ZipFile(args.publisher_archive) as archive, TemporaryDirectory() as directory:
        tmp = Path(directory)
        root = ET.fromstring(archive.read('s1397_resampled.vtm'))
        members = {e.attrib['name']: e.attrib['file'] for e in root.iter('DataSet')}
        info, vol = load_image(archive, members, 'ct', tmp)
        dims, origin, spacing, direction = info
        assert list(dims) == manifest['dimensions'] and list(spacing) == manifest['spacingMm']
        assert direction == (1, 0, 0, 0, 1, 0, 0, 0, 1)
        assert origin == tuple(manifest['canonical']['affine'][i][3] for i in range(3))
        # Match every voxel of the original source used by the Bucky case.
        expected = np.clip(vol, -1024, 3071).astype('<i2').tobytes()
        assert expected == gzip.decompress((case / 'volume.i16.gz').read_bytes())
        for name in label_names:
            axes, values = load_image(archive, members, name, tmp)
            assert axes == info
            assert set(np.unique(values)) == {0, 1}
            occupied = np.argwhere(values == 1)
            z, y, x = occupied.T
            active = (z >= kept[0]) & (z <= kept[1])
            connected, _ = label(values, structure=six)
            sizes = np.bincount(connected.ravel())[1:]
            components = sorted(map(int, sizes), reverse=True)
            results[name] = {'voxels': len(occupied), 'kept': int(active.sum()),
                             'minXYZ': occupied.min(axis=0)[::-1].tolist(),
                             'maxXYZ': occupied.max(axis=0)[::-1].tolist(),
                             'splitAtCrop': [int((z == cut).sum()) for cut in (kept[0]-1, kept[0])],
                             'components': components[:8], 'componentsTotal': len(components)}
            points[name] = occupied[:, ::-1] * spacing
            if name.startswith(('scapula_', 'humerus_')):
                grids[name] = values == 1
    assert all(results['scapula_'+side]['kept'] < results['scapula_'+side]['voxels'] for side in ('left', 'right'))
    assert all(results[k]['kept'] == results[k]['voxels'] for k in ('vertebrae_C7', 'vertebrae_T1', 'humerus_left', 'humerus_right'))

    def relationship(a, b):
        # Voxel-centre proximity only, not articulation landmarks or joint clearance.
        distances, _ = cKDTree(points[a]).query(points[b])
        return {'minCentreDistanceMm': round(float(distances.min()), 3),
                'bCentresWithin6Mm': int(np.count_nonzero(distances <= 6)),
                'overlappingCentres': int(np.count_nonzero(distances == 0))}

    relations = {a+' vs '+b: relationship(a, b) for side in ('left', 'right')
                 for a,b in [('sternum', 'clavicula_'+side),
                             ('clavicula_'+side, 'scapula_'+side),
                             ('scapula_'+side, 'humerus_'+side),
                             ('rib_'+side+'_1', 'scapula_'+side)]}
    overlap = {}
    for side in ('left', 'right'):
        blade, arm = grids['scapula_'+side], grids['humerus_'+side]
        shared = np.argwhere(blade & arm)
        assert len(shared) == (68 if side == 'left' else 49)
        overlap[side] = {'count': len(shared), 'minXYZ': shared.min(axis=0)[::-1].tolist(),
                         'maxXYZ': shared.max(axis=0)[::-1].tolist(),
                         'insideBothErodedMasks': int(np.count_nonzero(
                             binary_erosion(blade, six) & binary_erosion(arm, six)))}
    assert results['scapula_left']['voxels'] - results['scapula_left']['kept'] == 528
    assert results['scapula_right']['voxels'] - results['scapula_right']['kept'] == 331
    soft_tokens = ('deltoid', 'trapez', 'pectoral', 'supraspin', 'infraspin', 'subscap', 'teres', 'serratus',
                   'capsule', 'tendon', 'ligament')
    matched_interfaces = sorted(k for k in members if any(s in k.lower() for s in soft_tokens))
    print(json.dumps({'matchedSourceVoxels': len(expected)//2, 'cervicalSlices': kept,
                      'masks': results, 'proximity': relations,
                      'humerusScapulaSharedCentres': overlap,
                      'namedShoulderSoftTissueMatches': matched_interfaces}, indent=2))


if __name__ == '__main__':
    main()

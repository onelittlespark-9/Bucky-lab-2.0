#!/usr/bin/env python3
"""Verify inferior boundary contact on the original s1397 archive (NumPy, VTK)."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import ZipFile

import numpy as np
from vtkmodules.util.numpy_support import vtk_to_numpy
from vtkmodules.vtkIOXML import vtkXMLImageDataReader


def read_vti(archive, name, tmp):
    tmp.write_bytes(archive.read(name))
    reader = vtkXMLImageDataReader()
    reader.SetFileName(str(tmp))
    reader.Update()
    image = reader.GetOutput()
    direction = image.GetDirectionMatrix()
    grid = (image.GetDimensions(), image.GetOrigin(), image.GetSpacing(),
            tuple(direction.GetElement(i, j) for i in range(3) for j in range(3)))
    return grid, vtk_to_numpy(image.GetPointData().GetScalars()).copy().reshape(grid[0][::-1])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('publisher_archive', type=Path)
    archive_path = parser.parse_args().publisher_archive
    with archive_path.open('rb') as handle:
        assert hashlib.file_digest(handle, 'sha256').hexdigest() == 'fd8ade8dd658d6c1db372cb7276f735483d3dfaa8292d13ed87f271a4620e7e0'
    repo_case = Path('public/cases/totalseg-s1397')
    manifest = json.loads((repo_case / 'manifest.json').read_text())
    with ZipFile(archive_path) as archive, TemporaryDirectory() as directory:
        root = ElementTree.fromstring(archive.read('s1397_resampled.vtm'))
        entries = {entry.attrib['name']: entry.attrib['file'] for entry in root.iter('DataSet')}
        temp = Path(directory) / 'selected.vti'
        grid, ct = read_vti(archive, entries['ct'], temp)
        dims, origin, spacing, direction = grid
        assert list(dims) == manifest['dimensions'] and list(spacing) == manifest['spacingMm']
        assert origin == tuple(manifest['canonical']['affine'][i][3] for i in range(3))
        assert direction == (1, 0, 0, 0, 1, 0, 0, 0, 1)
        assert np.clip(ct, -1024, 3071).astype('<i2').tobytes() == gzip.decompress((repo_case / 'volume.i16.gz').read_bytes())
        masks = {}
        for name, expected in [('hip_left',152), ('hip_right',157), ('femur_left',179),
                               ('femur_right',180), ('urinary_bladder',0)]:
            registered, values = read_vti(archive, entries[name], temp)
            assert registered == grid and set(np.unique(values)) == {0,1}
            first = int(values[0].sum())
            assert first == expected
            masks[name] = {'firstSliceVoxels': first,
                           'firstNonemptySlice': int(np.flatnonzero(values.any(axis=(1,2)))[0])}
        print(json.dumps({'sourceVoxelsMatched': ct.size, 'masks': masks}, indent=2))


if __name__ == '__main__':
    main()

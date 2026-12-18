#!/usr/bin/env python3
"""Export verified native iliopsoas labels for the offline projection review."""
import argparse
import gzip
import hashlib
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import ZipFile

import numpy as np
from vtkmodules.util.numpy_support import vtk_to_numpy
from vtkmodules.vtkIOXML import vtkXMLImageDataReader


def vti(archive, name, tmp):
    tmp.write_bytes(archive.read(name))
    reader = vtkXMLImageDataReader()
    reader.SetFileName(str(tmp))
    reader.Update()
    image = reader.GetOutput()
    mat = image.GetDirectionMatrix()
    grid = (image.GetDimensions(), image.GetOrigin(), image.GetSpacing(),
            tuple(mat.GetElement(i, j) for i in range(3) for j in range(3)))
    return grid, vtk_to_numpy(image.GetPointData().GetScalars()).copy().reshape(grid[0][::-1])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('publisher_archive', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    with args.publisher_archive.open('rb') as stream:
        assert hashlib.file_digest(stream, 'sha256').hexdigest() == 'fd8ade8dd658d6c1db372cb7276f735483d3dfaa8292d13ed87f271a4620e7e0'
    args.output.mkdir(parents=True, exist_ok=True)
    registered = Path('public/anatomy/registered-abdomen/density.bin')
    packed = np.fromfile(registered, '<i2').reshape(156,160,160)
    assert hashlib.sha256(packed.tobytes()).hexdigest() == 'c6fb2ad4ab1d8bc45222bfa8f10013be60b9616391059c20e95b0480c17aaeeb'
    with ZipFile(args.publisher_archive) as archive, TemporaryDirectory() as directory:
        entries = {e.attrib['name']: e.attrib['file'] for e in ElementTree.fromstring(
            archive.read('s1397_resampled.vtm')).iter('DataSet')}
        tmp = Path(directory) / 'member.vti'
        grid, ct = vti(archive, entries['ct'], tmp)
        raw = np.clip(ct, -1024, 3071).astype('<i2')
        assert raw.tobytes() == gzip.decompress(Path('public/cases/totalseg-s1397/volume.i16.gz').read_bytes())
        for side, n in [('left',12501),('right',12065)]:
            key = 'iliopsoas_' + side
            geometry, mask = vti(archive, entries[key], tmp)
            assert geometry == grid and set(np.unique(mask)) == {0,1}
            keep = mask[:156].astype(bool)
            assert int(mask.sum()) == int(keep.sum()) == n
            assert np.array_equal(raw[:156][keep], packed[keep])
            data = keep.astype('u1').tobytes()
            (args.output / (key + '.bin')).write_bytes(data)
            print(key, n, float(np.median(packed[keep])), hashlib.sha256(data).hexdigest())


if __name__ == '__main__':
    main()

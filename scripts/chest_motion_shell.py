"""Volume-matched outer skin for offline chest pose review; never a CT volume."""
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter


def collapse_slivers(mesh):
    """Remove only tiny contour edges whose collapse preserves mesh connectivity."""
    import trimesh

    vertices, faces = mesh.vertices.copy(), mesh.faces.copy()
    collapsed = 0
    for _ in range(24):
        xyz = vertices[faces]
        area = np.linalg.norm(np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0]), axis=1) / 2
        bad = np.flatnonzero(area <= 1e-6)
        if not len(bad):
            break
        changed = False
        for face in faces[bad]:
            edges = [(int(a), int(b)) for a, b in zip(face, np.roll(face, -1), strict=True)]
            for a, b in sorted(edges, key=lambda edge: np.linalg.norm(vertices[edge[0]]-vertices[edge[1]])):
                if np.linalg.norm(vertices[a]-vertices[b]) > .04:
                    break
                around_a = np.any(faces == a, axis=1)
                around_b = np.any(faces == b, axis=1)
                remove = around_a & around_b
                opposite = set(faces[remove].ravel()) - {a, b}
                # Manifold edge-link condition. Avoid punching a hole, merging
                # separate patches or collapsing a tetrahedron's entire cap.
                if remove.sum() != 2 or len(opposite) != 2:
                    continue
                overlap = (set(faces[around_a].ravel()) & set(faces[around_b].ravel())) - {a, b}
                if overlap != opposite:
                    continue
                keep = faces[~remove].copy()
                keep[keep == b] = a
                if len(np.unique(np.sort(keep, axis=1), axis=0)) != len(keep):
                    continue
                # Keep the midpoint, but reject if it flips any surviving
                # local face with a measurable pre-collapse normal.
                touch = (around_a | around_b) & ~remove
                before = vertices[faces[touch]]
                after_triangles = vertices[keep[touch[~remove]]].copy()
                midpoint = (vertices[a] + vertices[b]) / 2
                after_triangles[keep[touch[~remove]] == a] = midpoint
                cross = lambda p: np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
                n0, n1 = cross(before), cross(after_triangles)
                stable = np.linalg.norm(n0, axis=1) > 2e-6
                if np.any(np.sum(n0[stable]*n1[stable], axis=1) <= 0):
                    continue
                vertices[a] = midpoint
                faces = keep
                collapsed += 1
                changed = True
                break
            if changed:
                break
        if not changed:
            break
    result = trimesh.Trimesh(vertices, faces, process=False)
    result.remove_unreferenced_vertices()
    return result, collapsed


def neutral_shell(vertices, faces, pitch=4.):
    """Regularize the implicit surface, then place the contour by volume.

    The scalar field derives exclusively from the posed skin's occupancy.
    The reference is the *signed mesh volume*, not a measurement of patient
    volume; it only controls added numerical padding in this experiment.
    """
    import trimesh
    from skimage.measure import marching_cubes

    source = trimesh.Trimesh(vertices, faces, process=False)
    if not source.is_watertight or not source.is_winding_consistent or source.volume <= 0:
        raise ValueError("Expected a closed and oriented input shell")
    lattice = source.voxelized(pitch).fill()
    pad = 5
    occupied = np.pad(lattice.matrix, pad)
    signed = distance_transform_edt(occupied).astype("float32")
    signed -= distance_transform_edt(~occupied).astype("float32")
    field = gaussian_filter(signed, sigma=1.15)
    voxel_count = int(round(source.volume / pitch**3))
    if not 0 < voxel_count < field.size:
        raise ValueError("Reference signed volume cannot fit within the skin lattice")
    kth = field.size - voxel_count
    contour = float(np.partition(field.ravel(), kth)[kth])
    pts, topology, _, _ = marching_cubes(field, contour, allow_degenerate=False)
    mesh = trimesh.Trimesh(pts * pitch + lattice.transform[:3, 3] - pad * pitch, topology, process=True)
    count_before = len(mesh.faces)
    # Iso-surfaces can create sliver triangles at nearly equal grid values.
    # Simplify the surface *before* the independent geometry gate and do not
    # waive a degenerate triangle, lost component, or a bone outside the skin.
    if count_before > 90_000:
        mesh = mesh.simplify_quadric_decimation(face_count=90_000)
    mesh, slivers_removed = collapse_slivers(mesh)
    if mesh.volume < 0:
        mesh.invert()
    return mesh, {
        "trianglesBeforeSimplifying": count_before,
        "triangles": len(mesh.faces),
        "sliverEdgesCollapsed": slivers_removed,
        "pitchMm": pitch,
        "contour": contour,
        "signedVolumeErrorPercent": (mesh.volume / source.volume - 1) * 100,
        "components": len(mesh.split()),
    }


def edge_normal_stats(mesh):
    """Area-weighted face-neighbor angle; lower means less short-scale ridging."""
    pairs = mesh.face_adjacency
    angles = mesh.face_adjacency_angles
    weights = mesh.area_faces[pairs].min(axis=1)
    y = mesh.triangles_center[pairs].mean(axis=1)[:, 1]
    shoulder = (1240 <= y) & (y <= 1510)
    if not shoulder.any() or weights[shoulder].sum() <= 0:
        raise ValueError("Missing thoracic surface edges")
    return float(np.degrees(np.average(angles[shoulder], weights=weights[shoulder])))

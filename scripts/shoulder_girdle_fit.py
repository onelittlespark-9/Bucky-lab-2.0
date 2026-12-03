"""Experimental shoulder chain and local skin solve for the offline chest review."""
from dataclasses import dataclass

import numpy as np
from scipy.sparse import coo_array
from scipy.spatial import cKDTree


@dataclass(frozen=True)
class RigidMotion:
    rotation: np.ndarray
    pivot: np.ndarray
    shift: np.ndarray

    def __call__(self, points):
        return (points - self.pivot) @ self.rotation.T + self.pivot + self.shift


def rotation(axis, degrees):
    a = np.radians(degrees)
    c, s = np.cos(a), np.sin(a)
    if axis == "x":
        return np.array([[1., 0., 0.], [0., c, -s], [0., s, c]])
    if axis == "z":
        return np.array([[c, -s, 0.], [s, c, 0.], [0., 0., 1.]])
    raise ValueError("Unsupported joint axis")


def smoothstep(value):
    t = np.clip(value, 0, 1)
    return t*t*(3-2*t)


def shoulder_chain(geometry, joint, side, degrees):
    """Keep the SC, AC, and humeral-head attachment offsets constant.

    These are source-specific fitted axes, not population measurements.
    Only elevation and upward scapular rotation are represented.
    """
    sign = 1 if side == "l" else -1
    clav, scap, hum = (f"ta2-{n}.{side}" for n in (1168, 1143, 1180))
    clav_surface = geometry[clav].reshape(-1, 3)
    x = sign * clav_surface[:, 0]
    sc = clav_surface[x <= x.min()+12].mean(axis=0)
    ac = clav_surface[x >= x.max()-12].mean(axis=0)
    fraction = smoothstep(degrees/165)
    clavicle = RigidMotion(rotation("z", sign*10*fraction), sc, np.zeros(3))
    scapula = RigidMotion(rotation("z", sign*23*fraction), ac, clavicle(ac)-ac)
    humerus = RigidMotion(rotation("x", -degrees), joint, scapula(joint)-joint)
    np.testing.assert_allclose(clavicle(sc), sc, atol=1e-9)
    np.testing.assert_allclose(clavicle(ac), scapula(ac), atol=1e-9)
    np.testing.assert_allclose(scapula(joint), humerus(joint), atol=1e-9)
    return {clav: clavicle, scap: scapula, hum: humerus}


def skin_graph(faces, count):
    # Unique undirected edges: an interior edge should not get double weight.
    edges = np.unique(np.sort(np.concatenate([faces[:, [0,1]], faces[:, [1,2]], faces[:, [2,0]]]), axis=1), axis=0)
    ii, jj = np.concatenate([edges, edges[:, ::-1]]).T
    n = coo_array((np.ones(len(ii)), (ii, jj)), shape=(count,count)).tocsr()
    return n, np.maximum(1, n.sum(axis=1))[:,None]


def deform_girdle_skin(skin, weights, faces, chains, source_samples, degrees, fairing=14):
    graph, degree = skin_graph(faces,len(skin))
    posed = skin.copy()
    fair_zone = np.zeros(len(skin))
    # Compute the deformation in rest space. No nearest-bone switches in the
    # raised mesh, and no movement of the rest organs or receptor coordinates.
    for i, chain in enumerate(chains):
        side = "l" if i == 0 else "r"
        sign = 1 if i == 0 else -1
        clav, scap, hum = (f"ta2-{n}.{side}" for n in (1168, 1143, 1180))
        dominant = weights[:,i] > weights[:,1-i]
        arm = smoothstep(weights[:,i])*dominant
        lateral = smoothstep((sign*skin[:,0]-12)/82)
        collar = smoothstep((skin[:,1]-1230)/88)*smoothstep((1510-skin[:,1])/65)
        span = collar*lateral
        shift = np.zeros_like(skin)
        blend = np.zeros(len(skin))
        for label, reach in ((clav,78),(scap,90)):
            dist = cKDTree(source_samples[label]).query(skin)[0]
            amount = smoothstep(1-dist/reach)*span
            shift += amount[:,None]*(chain[label](skin)-skin)
            blend += amount
        shift /= np.maximum(1,blend)[:,None]
        # Use the same rotation and the carried glenohumeral centre as the
        # rigid bone. Angle blending, rather than position blending, avoids
        # squashing the wrist/forearm midway through large rotations.
        a = np.radians(-degrees)*arm
        c,s = np.cos(a),np.sin(a)
        q = skin-chain[hum].pivot
        rotated = np.column_stack((q[:,0], c*q[:,1]-s*q[:,2], s*q[:,1]+c*q[:,2]))
        posed += rotated-q + arm[:,None]*chain[hum].shift + (1-arm[:,None])*shift
        fair_zone = np.maximum(fair_zone, span*(1-arm**8))
    # Local two-pass fairing: freeze the torso, head, and rigidly carried arm.
    # The negative pass limits the shrinkage of a single Laplacian pass.
    for _ in range(fairing):
        for coefficient in (.46,-.48):
            posed += coefficient*fair_zone[:,None]*(graph@posed/degree-posed)
    # Reserve local soft-tissue clearance around the moving scapular surface.
    # Use the nearest point on that SAME posed bone, and fade to zero rather
    # than inflating the thorax or changing the registered lung shape.
    for i, chain in enumerate(chains):
        scap = "ta2-1143."+("l" if i==0 else "r")
        bone = chain[scap](source_samples[scap])
        distance, indices = cKDTree(bone).query(posed)
        outward = (posed-bone[indices])/np.maximum(distance,1e-6)[:,None]
        support = 8*smoothstep((26-distance)/20)*fair_zone
        posed += outward*support[:,None]
    return fair_strain(skin,posed,faces,fair_zone)


def fair_strain(rest, posed, faces, mobility, iterations=90):
    """Relax excessive triangle area change without releasing pinned vertices."""
    reference = np.linalg.norm(np.cross(rest[faces[:,1]]-rest[faces[:,0]], rest[faces[:,2]]-rest[faces[:,0]]),axis=1)/2
    lower,upper = reference*.40, reference*2.8
    mass = mobility[faces]
    for _ in range(iterations):
        pts = posed[faces]
        cross = np.cross(pts[:,1]-pts[:,0],pts[:,2]-pts[:,0])
        area = np.linalg.norm(cross,axis=1)/2
        take = (area<lower) | (area>upper)
        if not take.any():
            break
        p = pts[take]
        normal = cross[take]/np.maximum(2*area[take],1e-12)[:,None]
        grad = np.cross(p[:,[1,2,0]]-p[:,[2,0,1]],normal[:,None])/2
        gains = mass[take]
        den = np.sum(gains*np.sum(grad**2,axis=2),axis=1)
        target = np.clip(area[take],lower[take],upper[take])
        step = np.clip((target-area[take])/np.maximum(den,1e-10),-.8,.8)
        delta = gains[:,:,None] * grad * step[:,None,None]
        delta /= np.maximum(1,np.linalg.norm(delta,axis=2)/1.25)[:,:,None]
        affected = faces[take].ravel()
        total = np.zeros_like(posed)
        np.add.at(total,affected,delta.reshape(-1,3))
        counts = np.bincount(affected,minlength=len(posed))
        posed += .66*total/np.maximum(1,counts)[:,None]
    return posed


def extract_closed_shell(vertices, faces, pitch=4.):
    """Extract the outer surface from the posed skin mesh, not from CT.

    This intentionally changes topology. Preserve and screen the original rig
    separately instead of hiding folds or reusing obsolete skin weights.
    """
    import trimesh
    from scipy.ndimage import gaussian_filter
    from skimage.measure import marching_cubes

    input_mesh = trimesh.Trimesh(vertices,faces,process=False)
    lattice = input_mesh.voxelized(pitch).fill()
    shell = gaussian_filter(np.pad(lattice.matrix,3).astype("float32"),.75)
    points, topology, _, _ = marching_cubes(shell, .5, allow_degenerate=False)
    mesh = trimesh.Trimesh(points*pitch+lattice.transform[:3,3]-3*pitch,topology,process=True)
    if mesh.volume < 0:
        mesh.invert()
    return mesh, {
        "pitchMm": pitch, "closedComponents": len(mesh.split()),
        "volumeChangePercent": (mesh.volume/input_mesh.volume-1)*100,
        "surfaceTriangles": len(mesh.faces),
    }

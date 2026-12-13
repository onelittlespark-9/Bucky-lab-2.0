"""Offline rib-following PA motion witness; never modifies acquisition or web assets."""
import argparse
from importlib import import_module
import json
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

rigid = import_module("review-pa-shoulder-motion")


def rib_sections(rib):
    # Robust outer quantiles of each slab's X-Z observations: a smooth
    # steering surface, not a replacement for the native triangular ribs.
    rib = np.unique(rib.reshape(-1, 3), axis=0)
    levels = np.arange(-45, 136, 15)
    dims = []
    for y in levels:
        slab = rib[np.abs(rib[:, 1]-y) <= 24]
        a = np.quantile(abs(slab[:, 0]), .93)
        back, front = np.quantile(slab[:, 2], [.055, .945])
        dims.append((a, (front-back)/2, (front+back)/2))
    return levels, np.array(dims).T


def steer(points, section, angle, side):
    levels, dims = section
    ax, az, z0 = (np.interp(points[:, 1], levels, t) for t in dims)
    u, v = side*points[:, 0]/ax, (points[:, 2]-z0)/az
    c, s = np.cos(angle), np.sin(angle)
    return np.column_stack((side*ax*(u*c-v*s), points[:, 1], z0+az*(u*s+v*c)))


def frames_at(params, sc, ac):
    cl = Rotation.from_rotvec(params[:3])
    blade = Rotation.from_rotvec(params[3:])
    ac_now = sc+cl.apply(ac-sc)
    return cl, blade, ac_now


def moved(points, pivot, rot, dest):
    return (points-pivot) @ rot.as_matrix().T + dest


def inspect(g, landmarks, rib, sternum, skin, section, depth, side, weight, degrees):
    sc, ac, gh, _ = rigid.anchors(g, landmarks, side)
    hum, scap, clav = (g[f"ta2-{n}.{side}"] for n in ("1180", "1143", "1168"))
    parts = (clav, scap, hum)
    samples = [rigid.sample_indices(t) for t in parts]
    vertices = [t.reshape(-1, 3)[ids] for t, ids in zip(parts, samples)]
    thorax = cKDTree(np.unique(rib.reshape(-1, 3), axis=0))
    rest_d = thorax.query(vertices[1])[0]
    patch = vertices[1][rest_d <= np.quantile(rest_d, .45)]
    patch_d = thorax.query(patch)[0]
    keep = np.arange(0, len(patch), 2)
    lung = rigid.mask(g["lung_"+side], depth)
    ribs = rigid.polydata(rib)
    sign = 1 if side == "l" else -1

    def constraints(p):
        cl, blade, q = frames_at(p, sc, ac)
        meshes = (moved(clav, sc, cl, sc), moved(scap, ac, blade, q),
                  moved(hum, ac, blade, q))
        cl_m, sc_m, h_m = map(rigid.polydata, meshes)
        contacts = {
            "clavicle_sternum": rigid.contacts(cl_m, sternum),
            "clavicle_rib": rigid.contacts(cl_m, ribs),
            "clavicle_scapula": rigid.contacts(cl_m, sc_m),
            "scapula_rib": rigid.contacts(sc_m, ribs),
            "humerus_rib": rigid.contacts(h_m, ribs),
        }
        exterior = [rigid.outside_outer_skins(skin, t.reshape(-1, 3)[idx])
                    for t, idx in zip(meshes, samples)]
        distance = thorax.query(moved(patch, ac, blade, q))[0]
        delta = distance-patch_d
        data = {
            "clavicleRotationVector": p[:3].tolist(),
            "scapulaRotationVector": p[3:].tolist(),
            "contacts": contacts,
            "ribPatchAbsChangeP90Mm": float(np.quantile(abs(delta), .9)),
            "ribPatchMedianChangeMm": float(np.median(delta)),
            "sourceLungOverlap": int(np.count_nonzero(lung & rigid.mask(meshes[1], depth))),
            "acDisplacementMm": (q-ac).tolist(),
            "ghDisplacementMm": (moved(gh, ac, blade, q)-gh).tolist(),
        }
        if abs(np.linalg.norm(q-sc)-np.linalg.norm(ac-sc)) > 1e-8:
            raise ValueError("Sternoclavicular-to-AC radius was not conserved")
        moved_gh = moved(gh, ac, blade, q)
        for t, old in zip(meshes[1:], parts[1:]):
            if np.max(abs(np.linalg.norm(t[:50]-moved_gh, axis=-1)
                          -np.linalg.norm(old[:50]-gh, axis=-1))) > 1e-8:
                raise ValueError("Glenohumeral linkage deformed")
        return data, exterior

    p = np.zeros(6)
    neutral, inside0 = constraints(p)
    neutral.update(steerDegrees=0, newOutsideOldExterior=[0, 0, 0], addedContacts=[],
                   converged=True)
    result = [neutral]
    for deg in degrees:
        target = steer(patch, section, np.deg2rad(deg), sign)
        target_ac = steer(ac[None, :], section, np.deg2rad(deg), sign)[0]

        def residual(params):
            cl, blade, q = frames_at(params, sc, ac)
            current = moved(patch, ac, blade, q)
            # Preserve point-by-point native thoracic stand-off, not only mean
            # distance. Query actual rib samples after the coarse travel guide.
            drift = thorax.query(current[keep])[0]-patch_d[keep]
            return np.r_[((current-target)/np.sqrt(len(patch))).ravel(),
                         weight*drift/np.sqrt(len(keep)),
                         .14*(q-target_ac), 6*params[:3], 3*params[3:]]

        fit = least_squares(residual, p, bounds=(-.61, .61), max_nfev=100,
                            diff_step=1e-4, ftol=1e-7, xtol=1e-8, gtol=1e-7)
        # A continuation warm start is not proof of a continuous path. Use
        # these independent measured steps only as necessary screening.
        p = fit.x
        data, inside = constraints(p)
        data.update(steerDegrees=deg, converged=bool(fit.success),
                    newOutsideOldExterior=[int(np.count_nonzero(b & ~a))
                                           for a, b in zip(inside0, inside)],
                    addedContacts=[k for k, v in data["contacts"].items()
                                   if v > neutral["contacts"][k]])
        result.append(data)
    return result


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--output", type=Path, default=Path("build/pa-shoulder-slide.json"))
    args = cli.parse_args()
    g, landmarks, source = rigid.load()
    v = np.concatenate(list(g.values())).reshape(-1, 3)
    depth = 8+np.max(v[(abs(v[:, 0])<100) & (abs(v[:, 1])<110), 2])
    rib = np.concatenate([v for n, v in g.items() if "-rib." in n])
    sternum = rigid.polydata(np.concatenate([g[k] for k in ("ta2-1130.m", "ta2-1134.m", "ta2-1135.m")]))
    skin = rigid.vtkStaticCellLocator()
    skin.SetDataSet(rigid.polydata(g["skin"]))
    skin.BuildLocator()
    section = rib_sections(rib)
    degrees = [0.25, .5, .75]+list(range(1, 33))
    tracks = []
    for weight in (.5, 1.5, 4.):
        sides = {s: inspect(g, landmarks, rib, sternum, skin, section, depth, s, weight, degrees)
                 for s in rigid.SIDES}
        if [sides[k][0]["sourceLungOverlap"] for k in rigid.SIDES] != [7260, 7108]:
            raise ValueError("Neutral no longer matches the source projection witness")
        tracks.append({"ribTrackingWeight":weight, "sides":sides})
    args.output.parent.mkdir(exist_ok=True, parents=True)
    args.output.write_text(json.dumps({"sourceRevision":rigid.SOURCE_REV, "packSha256":source,
                                       "tracks":tracks}, indent=2)+"\n")


if __name__ == "__main__":
    main()

"""Screen an attributed NIH 3D donor offline without producing any app files."""
from hashlib import sha256
import importlib.util
import json
from pathlib import Path

import numpy as np
import trimesh

from chest_elbow_donor_registration import register_companion_radius
from chest_elbow_surface import surface_hinge
from chest_forearm_review import support_forearm_skin
from chest_joint_crossings import BoneSurface
from chest_motion_shell import neutral_shell

spec = importlib.util.spec_from_file_location(
    "elbow_surface", Path(__file__).with_name("validate-elbow-surface-hinge.py"))
surface = importlib.util.module_from_spec(spec)
spec.loader.exec_module(surface)

SOURCES = {
    "left-v3.stl": ("3DPX-016810", 1057938, 55952,
                    "75c6b447b2b1308690a60abe642648103244dc91b7840088121ba40e7947694f"),
    "radius-v3.stl": ("3DPX-016811", 1057916, 49508,
                      "8ff735df96b1f91d10b891a906094e142eda94443694f801200388543475d7eb"),
}


def load_donor(root, filename):
    record, file_id, faces, digest = SOURCES[filename]
    file = root / filename
    if sha256(file.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unverified NIH 3D file: {filename}")
    mesh = trimesh.load_mesh(file)
    if len(mesh.faces) != faces or not mesh.is_volume or len(mesh.split(only_watertight=False)) != 1:
        raise ValueError(f"Not a single closed source bone: {filename}")
    return mesh, {"record": record, "fileId": file_id, "faces": faces, "sha256": digest,
                  "attribution": "My Segmenter, NIH 3D", "licence": "CC BY 4.0"}


def held_out_gap(mesh, points):
    _, distance, _ = mesh.nearest.on_surface(points)
    return {"medianMm": float(np.median(distance)), "p95Mm": float(np.quantile(distance, .95))}


def inside_count(mesh, points):
    possible = ((points > mesh.bounds[0]) & (points < mesh.bounds[1])).all(axis=1)
    return int(mesh.contains(points[possible]).sum()) if possible.any() else 0


def run():
    core = surface.landmark
    root = core.fit.ROOT
    _, faces, _, weights, chest, _, _, skin = core.fit.load_fit_inputs()
    distal, _ = core.read_forearms(root / "forearm-source")
    hum_tri = chest["ta2-1180.l"]
    hum = surface.closed_mesh(hum_tri)
    radius = surface.closed_mesh(distal["ta2-1210.l"])
    ulna, ulna_source = load_donor(root / "nih-ulna", "left-v3.stl")
    ref_radius, rad_source = load_donor(root / "nih-ulna", "radius-v3.stl")
    sample = lambda model, n, seed: trimesh.sample.sample_surface(model, n, seed=seed)[0]
    scale, rotation, offset = register_companion_radius(sample(ref_radius, 5000, 71), sample(radius, 15000, 123))

    def place(x):
        return x * scale @ rotation + offset

    registered_radius = trimesh.Trimesh(place(ref_radius.vertices), ref_radius.faces, process=False)
    gaps = {"NIHToRegistered": held_out_gap(radius, place(sample(ref_radius, 1500, 420))),
            "registeredToNIH": held_out_gap(registered_radius, sample(radius, 1500, 421))}
    limb = place(ulna.triangles)
    verts = place(ulna.vertices)
    fitted_ulna = trimesh.Trimesh(verts, ulna.faces, process=False)
    skin_shell, _ = neutral_shell(support_forearm_skin(skin, weights, distal), faces)
    old_axes, wrists = core.source_hinges()
    axis, _ = surface_hinge(hum, old_axes[0], wrists[0], "l")
    fixed_bone = BoneSurface(hum_tri)
    # The existing radius remains unchanged. Its transform would match the
    # ulna during flexion, so its relative contact is invariant in this test.
    rows = [{"flexionDeg": angle,
             "ulnaHumerusCrossingPairs": len(fixed_bone.crossings(axis.rotate(limb, angle)))}
            for angle in range(0, 91, 5)]
    result = {
        "sources": {"ulna": ulna_source, "companionRadius": rad_source},
        "orientationDeterminant": float(np.linalg.det(rotation)),
        "singleIsotropicScale": scale, "radiusHeldOutSurfaceGaps": gaps,
        "neutral": {"nativeLeftUlnaHumerusCrossings": len(fixed_bone.crossings(distal["ta2-1230.l"])),
                    "donorUlnaInsideHumerusVertices": inside_count(hum, verts),
                    "humerusInsideDonorUlnaVertices": inside_count(fitted_ulna, hum.vertices),
                    "donorUlnaRadiusCrossings": len(BoneSurface(radius.triangles).crossings(limb)),
                    "ulnaInsideRadiusVertices": inside_count(radius, verts),
                    "radiusInsideUlnaVertices": inside_count(fitted_ulna, radius.vertices),
                    "donorVerticesOutsideExistingSkin": len(verts) - inside_count(skin_shell, verts),
                    "totalDonorVertices": len(verts)},
        "flexion": rows, "releaseEligible": False,
    }
    (root / "nih-ulna-donor-audit.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    run()

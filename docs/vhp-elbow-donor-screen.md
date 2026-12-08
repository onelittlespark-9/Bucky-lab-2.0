# Same-specimen bone labels do not supply the missing elbow

The [BoneHub Visible Human release](https://huggingface.co/datasets/BoneHub/visible-human-3d-models)
supplies CC BY 4.0 labels and triangle meshes derived from the original
CT. Its authors explicitly report truncation of the distal humerus and
proximal radius/ulna. An asset from the same individual is valuable for
correspondence, but it cannot fill tissue that its acquisition missed.

The six male upper-limb binary STL assets from revision
`9cdfccfc74a42ea657c2adf055513e6371239f49` were measured without
recentering, scaling or fitting an axis. Every triangle lies inside the
interval of its vertices along the destination file's Z axis.

| Pinned native model | Humerus–radius Z gap | Humerus–ulna Z gap |
| --- | ---: | ---: |
| Left | 40.096 | 72.456 |
| Right | 62.313 | 72.934 |

These bounds are lower limits on Euclidean surface separation in the
native model coordinate units. They describe the available files, not
healthy joint space, tissue thickness, or a patient-specific hinge
tolerance. This is sufficient to reject the assets as complete elbow
articular donors. We did not move or enlarge bone to close the gaps.

`python scripts/research/screen-vhp-elbow-donors.py /path/to/stls`
checks file SHA-256 against the pinned source, binary triangle counts,
finite geometry and projected separation. The files remain outside the
repository. Bone meshes from the same specimen may still be useful away
from their documented cutoff, but optical sections or another genuinely
complete source must establish joint surfaces and motion independently.

Courtesy of the U.S. National Library of Medicine. The optical source
and any derived materials must retain the NLM attribution and
non-endorsement terms. No dataset images or meshes are distributed here.

#!/usr/bin/env bash
set -euo pipefail

# Keep the registered chest inputs identical in CI and production.
venv="$(mktemp -d)"
trap 'rm -rf -- "$venv"' EXIT

python3 -m venv "$venv"
"$venv"/bin/pip install 'pyvista==0.49.2' numpy scipy scikit-image
"$venv"/bin/python scripts/acquire-registered-chest.py --out build/registered-scan-chest
node --import tsx scripts/validate-registered-scan-chest.ts
node scripts/prepare-registered-chest-assets.mjs
"$venv"/bin/pip install trimesh
"$venv"/bin/python scripts/acquire-radregistry-anatomy.py
"$venv"/bin/python scripts/prepare-bp3d-chest-tissues.py
node scripts/import-anatomy-models.mjs
node --import tsx scripts/pack-radregistry-chest-review.ts
node --import tsx scripts/validate-radregistry-chest.ts
node scripts/prepare-registered-chest-assets.mjs radregistry

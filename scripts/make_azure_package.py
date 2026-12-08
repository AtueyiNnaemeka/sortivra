"""Build deploy/azure.zip, the package Azure App Service runs (docs/deployment.md).

Contents: backend source and config, requirements, start script, the two SQLite files from make_deploy_db.py and the
embedding model, so a start-up downloads nothing. The translation model and the English display labels are included
when present; without the model the server downloads it on the first translation.
Usage (after scripts/make_deploy_db.py): python scripts/make_azure_package.py
"""

from __future__ import annotations

import sys
import zipfile
from pathlib import Path

from fastembed import TextEmbedding

ROOT = Path(__file__).resolve().parents[1]
MODEL = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
CACHE = ROOT / "deploy" / "models" / "fastembed"
TARGET = ROOT / "deploy" / "azure.zip"
TREES = ("backend/src", "backend/config")
OPTIONAL = ("data/models/opus-mt-vi-en-ct2", "data/processed/display_en.json")
FILES = {
    "deploy/data/jobs.db": "data/jobs.db",
    "deploy/data/app.db": "data/app.db",
    "deploy/requirements.txt": "requirements.txt",
    "deploy/startup.sh": "startup.sh",
}


def wanted(path: Path, base: Path) -> bool:
    skipped = {"__pycache__", ".DS_Store", ".cache", ".locks", "blobs"}
    parts = path.relative_to(base).parts
    return path.is_file() and not any(part in skipped or part.endswith(".egg-info") for part in parts)


def main() -> None:
    missing = [name for name in (*TREES, *FILES) if not (ROOT / name).exists()]
    if missing:
        sys.exit(f"missing: {', '.join(missing)} (see docs/deployment.md)")
    TextEmbedding(model_name=MODEL, cache_dir=str(CACHE))  # downloads once into deploy/models
    with zipfile.ZipFile(TARGET, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as package:
        for name in OPTIONAL:
            if not (ROOT / name).exists():
                print(f"note: {name} not found, leaving it out")
        for tree in (*TREES, *OPTIONAL):
            base = ROOT / tree
            for path in [base] if base.is_file() else sorted(base.rglob("*")):
                if wanted(path, ROOT):
                    package.write(path, path.relative_to(ROOT).as_posix())
        # snapshot entries are links into blobs/; zipfile stores the file they point to, so blobs/ is not needed
        for path in sorted(CACHE.rglob("*")):
            if wanted(path, CACHE):
                package.write(path, f"models/fastembed/{path.relative_to(CACHE).as_posix()}")
        for source, name in FILES.items():
            package.write(ROOT / source, name)
    print(f"{TARGET.relative_to(ROOT)}: {TARGET.stat().st_size / 1e6:.0f} MB")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Write the API contract to docs/openapi.json (the frontend generates its TypeScript types from it)."""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend" / "src"))

from sortivra.main import create_app  # noqa: E402

app = create_app(background_load=False, jobs=[])
(ROOT / "docs" / "openapi.json").write_text(json.dumps(app.openapi(), indent=2, ensure_ascii=False))
print("wrote docs/openapi.json")

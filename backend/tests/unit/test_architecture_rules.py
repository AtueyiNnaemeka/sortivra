"""PRD 6.1 and 18.1: enforce structural rules by scanning the source tree."""

import ast
from pathlib import Path

SRC = Path(__file__).resolve().parents[2] / "src" / "sortivra"
FORBIDDEN = {"heapq", "bisect", "sortedcontainers", "whoosh", "faiss"}


def imports(path: Path) -> set[str]:
    found = set()
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Import):
            found.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            found.add(node.module)
    return found


def test_production_never_imports_benchmark_baselines():
    for path in SRC.rglob("*.py"):
        if "evaluation" in path.parts:
            continue
        offenders = {name for name in imports(path) if "evaluation.baselines" in name}
        assert not offenders, f"{path} imports {offenders}"


def test_api_only_reaches_evaluation_through_the_benchmark_runner():
    # the runner is allowed (admin benchmark endpoint); baselines are not
    source = (SRC / "api" / "routes.py").read_text()
    assert "evaluation.baselines" not in source


def test_no_search_or_ranking_libraries():
    for path in SRC.rglob("*.py"):
        assert not {name.split(".")[0] for name in imports(path)} & FORBIDDEN, path


def test_every_dsa_function_documents_complexity():
    for path in (SRC / "dsa").glob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            if isinstance(node, ast.FunctionDef) and not node.name.startswith("_"):
                doc = ast.get_docstring(node) or ""
                assert "O(" in doc, f"{path.name}:{node.name} lacks a complexity docstring"

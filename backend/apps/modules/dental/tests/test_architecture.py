"""El módulo dental no depende de otros módulos sectoriales (principio 5.2 de la especificación)."""

import ast
from pathlib import Path

DENTAL_DIR = Path(__file__).resolve().parents[1]
OTHER_MODULES = ("apps.modules.moto", "apps.modules.laboratory", "apps.modules.store", "apps.modules.legal")


def _imported_modules(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module:
            names.add(node.module)
        elif isinstance(node, ast.Import):
            names.update(alias.name for alias in node.names)
    return names


def test_dental_no_importa_otros_modulos_sectoriales():
    offenders = {
        str(path.relative_to(DENTAL_DIR)): name
        for path in DENTAL_DIR.rglob("*.py")
        for name in _imported_modules(path)
        if name.startswith(OTHER_MODULES)
    }

    assert offenders == {}

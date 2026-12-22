"""Regresión: en desarrollo se agotaban las conexiones de PostgreSQL ("too many clients").

`runserver` atiende cada request en un hilo nuevo; con conexiones persistentes
(`CONN_MAX_AGE` > 0) cada hilo deja su conexión abierta y bajo carga (suite E2E)
se superaba `max_connections`. Django recomienda no usarlas con el servidor de desarrollo.
"""

import subprocess
import sys


def _setting_in_dev(expression: str) -> str:
    # Subproceso: importar dev.py aquí mutaría el LOGGING compartido con la configuración activa.
    result = subprocess.run(
        [sys.executable, "-c", f"import config.settings.dev as s; print({expression})"],
        capture_output=True,
        text=True,
        check=True,
    )
    return result.stdout.strip()


def test_desarrollo_no_usa_conexiones_persistentes():
    assert _setting_in_dev("s.DATABASES['default']['CONN_MAX_AGE']") == "0"

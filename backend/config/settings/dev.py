from .base import *  # noqa: F403

DEBUG = True

LOGGING["root"]["level"] = "DEBUG"  # noqa: F405
LOGGING["loggers"]["app"]["level"] = "DEBUG"  # noqa: F405

# runserver abre un hilo por request: con conexiones persistentes cada hilo deja la suya
# abierta y bajo carga se agota max_connections de PostgreSQL. Producción (gunicorn) sí las usa.
DATABASES["default"]["CONN_MAX_AGE"] = 0  # noqa: F405

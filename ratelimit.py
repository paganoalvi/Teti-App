"""Límites por IP, en memoria (se reinician al reiniciar el servicio)."""
import time

MAX_FAILS = 10      # intentos fallidos con código inválido permitidos...
WINDOW = 600        # ...en esta cantidad de segundos
MAX_BABIES = 5      # bebés nuevos permitidos...
BABY_WINDOW = 3600  # ...por hora
_fails = {}
_babies = {}


def _recent(store, ip, window, now):
    """Descarta los registros viejos de esa IP y devuelve los que siguen en la ventana."""
    store[ip] = [t for t in store.get(ip, []) if now - t < window]
    if not store[ip]:
        store.pop(ip, None)
    return store.get(ip, [])


def blocked(ip, now=None):
    now = time.time() if now is None else now
    return len(_recent(_fails, ip, WINDOW, now)) >= MAX_FAILS


def fail(ip, now=None):
    _fails.setdefault(ip, []).append(time.time() if now is None else now)


def allow_new_baby(ip, now=None):
    """True si esa IP todavía puede crear un bebé; si puede, lo cuenta."""
    now = time.time() if now is None else now
    if len(_recent(_babies, ip, BABY_WINDOW, now)) >= MAX_BABIES:
        return False
    _babies.setdefault(ip, []).append(now)
    return True


def reset():
    _fails.clear()
    _babies.clear()

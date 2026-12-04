import os
import re
from typing import Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, Field, model_validator

import db
import ratelimit

db.init_db()
TIME = r"^([01]\d|2[0-3]):[0-5]\d$"


class Feeding(BaseModel):
    id: str = Field(min_length=1, max_length=40, pattern=r"^[\w-]+$")
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    type: Literal["teti", "formula", "extraida"]
    start: str = Field(pattern=TIME)
    end: Optional[str] = Field(default=None, pattern=TIME)
    ml: Optional[int] = Field(default=None, ge=1, le=1000)
    laps: Optional[list[int]] = Field(default=None, max_length=6)  # segundos por vuelta

    @model_validator(mode="after")
    def check(self):
        if self.type == "teti":
            if not self.end:
                raise ValueError("La teti necesita hora de fin")
            if self.laps and any(x < 0 or x > 43200 for x in self.laps):
                raise ValueError("Duración de vuelta inválida")
            self.ml = None
        else:
            if self.ml is None:
                raise ValueError("La fórmula necesita mililitros")
            self.end = None
            self.laps = None
        return self


class Weight(BaseModel):
    id: str = Field(min_length=1, max_length=40, pattern=r"^[\w-]+$")
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(pattern=TIME)
    grams: int = Field(ge=300, le=30000)      # de 0,300 a 30,000 kg


class NewBaby(BaseModel):
    name: str = Field(default="", max_length=60)


LOCAL_PROXY = {"127.0.0.1", "::1"}
MAX_BULK = 2000     # tomas por envío en /api/feedings/bulk


def client_ip(request: Request):
    """IP de quien pide. Detrás de Tailscale Serve/Funnel todos llegan como 127.0.0.1: con
    TETI_TRUST_PROXY=1 se usa X-Forwarded-For, pero SOLO si el pedido viene del proxy local,
    y se toma el ÚLTIMO valor (el que agregó el proxy; los anteriores los puede inventar el cliente)."""
    host = request.client.host if request.client else "?"
    if os.environ.get("TETI_TRUST_PROXY") == "1" and host in LOCAL_PROXY:
        fwd = request.headers.get("x-forwarded-for", "")
        if fwd:
            return fwd.split(",")[-1].strip()
    return host


def current_baby(request: Request, x_baby_code: str = Header(default="")):
    """Identifica al bebé por el código que manda el dispositivo (cabecera X-Baby-Code)."""
    ip = client_ip(request)
    if ratelimit.blocked(ip):
        raise HTTPException(429, "Demasiados intentos. Esperá unos minutos.")
    baby = db.find_baby(x_baby_code)
    if baby is None:
        ratelimit.fail(ip)
        raise HTTPException(401, "Código de bebé inválido")
    return baby


app = FastAPI(title="Teti App")

# CORS: solo para clientes que NO comparten dirección con el API.
#   https://localhost      → la app Android hecha con Capacitor
#   http://localhost:8100  → `ionic serve` en la PC de desarrollo
# La web y la PWA servidas por este mismo proceso no lo necesitan.
# En producción se puede acotar con TETI_CORS_ORIGINS=https://localhost
CORS_ORIGINS = [o.strip() for o in os.environ.get(
    "TETI_CORS_ORIGINS", "https://localhost,http://localhost:8100").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["X-Baby-Code", "Content-Type"],
    allow_credentials=False,   # no usamos cookies: el código viaja en la cabecera
    max_age=600,               # el navegador recuerda el permiso 10 min y no repite la consulta previa
)


@app.post("/api/babies", status_code=201)
def create_baby(b: NewBaby, request: Request):
    if not ratelimit.allow_new_baby(client_ip(request)):
        raise HTTPException(429, "Creaste muchos bebés seguidos. Probá en un rato.")
    baby = db.create_baby(b.name)
    return {"name": baby["name"], "code": baby["code"]}


@app.get("/api/baby")
def get_baby(baby=Depends(current_baby)):
    return {"name": baby["name"], "code": baby["code"]}


@app.put("/api/baby")
def rename_baby(b: NewBaby, baby=Depends(current_baby)):
    db.rename_baby(baby["id"], b.name)
    return {"name": b.name.strip()[:60] or baby["name"], "code": baby["code"]}


@app.delete("/api/baby", status_code=204)
def delete_baby(baby=Depends(current_baby)):
    """Borra el bebé y TODAS sus tomas y pesos. No se puede deshacer."""
    db.delete_baby(baby["id"])
    return Response(status_code=204)


@app.get("/api/feedings")
def list_feedings(baby=Depends(current_baby)):
    return db.list_feedings(baby["id"])


@app.post("/api/feedings", status_code=201)
def create(f: Feeding, baby=Depends(current_baby)):
    if not db.add_feeding(baby["id"], f.model_dump()):
        raise HTTPException(409, "Ya existe una toma con ese id")
    return f


@app.post("/api/feedings/bulk")
def bulk(rows: list[Feeding], baby=Depends(current_baby)):
    if len(rows) > MAX_BULK:
        raise HTTPException(413, f"Máximo {MAX_BULK} tomas por envío")
    db.add_many(baby["id"], [r.model_dump() for r in rows])
    return {"received": len(rows)}


@app.put("/api/feedings/{fid}")
def update(fid: str, f: Feeding, baby=Depends(current_baby)):
    if f.id != fid:
        raise HTTPException(400, "El id no coincide")
    if not db.update_feeding(baby["id"], f.model_dump()):
        raise HTTPException(404, "Toma no encontrada")
    return f


@app.delete("/api/feedings/{fid}", status_code=204)
def delete(fid: str, baby=Depends(current_baby)):
    db.delete_feeding(baby["id"], fid)
    return Response(status_code=204)


@app.get("/api/weights")
def list_weights(baby=Depends(current_baby)):
    return db.list_weights(baby["id"])


@app.post("/api/weights", status_code=201)
def create_weight(w: Weight, baby=Depends(current_baby)):
    if not db.add_weight(baby["id"], w.model_dump()):
        raise HTTPException(409, "Ya existe un peso con ese id")
    return w


@app.put("/api/weights/{wid}")
def update_weight(wid: str, w: Weight, baby=Depends(current_baby)):
    if w.id != wid:
        raise HTTPException(400, "El id no coincide")
    if not db.update_weight(baby["id"], w.model_dump()):
        raise HTTPException(404, "Peso no encontrado")
    return w


@app.delete("/api/weights/{wid}", status_code=204)
def delete_weight(wid: str, baby=Depends(current_baby)):
    db.delete_weight(baby["id"], wid)
    return Response(status_code=204)


# ---------- La app (PWA hecha con Ionic) en /app/ ----------
# Es una "app de una sola página": cualquier pantalla (/app/home…) devuelve index.html y
# Angular decide qué mostrar. Los archivos con hash en el nombre (main-ABCD1234.js) no
# cambian nunca, así que el navegador puede guardarlos un año; el resto se revisa siempre.
APP_DIR = os.path.realpath(os.environ.get("TETI_APP_DIR", os.path.join(db.BASE, "app")))
NO_CACHE = {"Cache-Control": "no-cache"}
IMMUTABLE = {"Cache-Control": "public, max-age=31536000, immutable"}
HASHED = re.compile(r"-[A-Z0-9]{8,}\.(js|css)$")


@app.get("/app", include_in_schema=False)
def app_redirect():
    return RedirectResponse("/app/", status_code=308)


@app.get("/app/{path:path}", include_in_schema=False)
def app_files(path: str):
    index = os.path.join(APP_DIR, "index.html")
    if not os.path.isfile(index):
        raise HTTPException(404, "La app nueva todavía no está instalada en el servidor")
    f = os.path.realpath(os.path.join(APP_DIR, path))
    if path and f.startswith(APP_DIR + os.sep) and os.path.isfile(f):   # nunca sale de APP_DIR
        return FileResponse(f, headers=IMMUTABLE if HASHED.search(os.path.basename(f)) else NO_CACHE)
    if "." in os.path.basename(path):          # pidió un ARCHIVO que no existe (no una pantalla)
        raise HTTPException(404, "No encontrado")
    return FileResponse(index, headers=NO_CACHE)


@app.get("/", include_in_schema=False)
def root():
    # La web vieja (static/) se retiró: "/" lleva a la app. Comparten dirección y localStorage,
    # así que quien venía de la web vieja entra con su bebé (y su cronómetro) ya cargados.
    # 307 (temporal) y no 308: así "/" puede volver a ser otra cosa (una portada) sin que
    # los navegadores recuerden la redirección para siempre.
    return RedirectResponse("/app/", status_code=307)

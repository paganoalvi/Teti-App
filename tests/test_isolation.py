"""Pruebas: los datos de un bebé nunca se mezclan con los de otro. Correr con: pytest"""
import os
import sqlite3
import sys

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def load_app(tmp_path, monkeypatch):
    monkeypatch.setenv("TETI_DB", str(tmp_path / "t.db"))
    for m in ("db", "main", "ratelimit"):
        sys.modules.pop(m, None)
    import main
    return TestClient(main.app)


@pytest.fixture()
def client(tmp_path, monkeypatch):
    return load_app(tmp_path, monkeypatch)


def new_baby(c, name="X"):
    r = c.post("/api/babies", json={"name": name})
    assert r.status_code == 201
    return r.json()["code"]


H = lambda code: {"X-Baby-Code": code}
TOMA = {"id": "t1", "date": "2026-11-18", "type": "formula", "start": "10:00", "ml": 90}


def test_sin_codigo_o_con_codigo_invalido_no_hay_acceso(client):
    assert client.get("/api/feedings").status_code == 401
    assert client.get("/api/feedings", headers=H("AAAA-BBBB-CCCC-DDDD")).status_code == 401
    assert client.post("/api/feedings", json=TOMA).status_code == 401


def test_cada_bebe_ve_solo_lo_suyo(client):
    a, b = new_baby(client, "A"), new_baby(client, "B")
    assert client.post("/api/feedings", json=TOMA, headers=H(a)).status_code == 201
    assert len(client.get("/api/feedings", headers=H(a)).json()) == 1
    assert client.get("/api/feedings", headers=H(b)).json() == []


def test_no_se_pueden_editar_ni_borrar_tomas_ajenas(client):
    a, b = new_baby(client, "A"), new_baby(client, "B")
    client.post("/api/feedings", json=TOMA, headers=H(a))
    r = client.put("/api/feedings/t1", json={**TOMA, "ml": 1}, headers=H(b))
    assert r.status_code == 404
    client.delete("/api/feedings/t1", headers=H(b))
    assert client.get("/api/feedings", headers=H(a)).json()[0]["ml"] == 90


def test_el_mismo_id_en_dos_bebes_no_choca(client):
    a, b = new_baby(client, "A"), new_baby(client, "B")
    assert client.post("/api/feedings", json=TOMA, headers=H(a)).status_code == 201
    assert client.post("/api/feedings", json=TOMA, headers=H(b)).status_code == 201
    assert client.post("/api/feedings", json=TOMA, headers=H(a)).status_code == 409


def test_importar_va_solo_al_bebe_indicado(client):
    a, b = new_baby(client, "A"), new_baby(client, "B")
    client.post("/api/feedings/bulk", json=[TOMA], headers=H(a))
    assert client.get("/api/feedings", headers=H(b)).json() == []
    assert len(client.get("/api/feedings", headers=H(a)).json()) == 1


def test_el_codigo_tolera_minusculas_y_sin_guiones(client):
    a = new_baby(client, "A")
    assert client.get("/api/baby", headers=H(a.lower().replace("-", ""))).json()["name"] == "A"


def test_migracion_de_la_base_anterior(tmp_path, monkeypatch):
    con = sqlite3.connect(tmp_path / "t.db")
    con.execute("CREATE TABLE feedings (id TEXT PRIMARY KEY, date TEXT NOT NULL, type TEXT NOT NULL, "
                "start TEXT NOT NULL, end TEXT, ml INTEGER, laps TEXT)")
    con.execute("INSERT INTO feedings VALUES ('v1','2026-11-17','teti','23:50','00:20',NULL,'[600,1200]')")
    con.execute("INSERT INTO feedings VALUES ('v2','2026-11-17','formula','21:00',NULL,80,NULL)")
    con.commit(); con.close()
    client = load_app(tmp_path, monkeypatch)
    code = sqlite3.connect(tmp_path / "t.db").execute("SELECT code FROM babies").fetchone()[0]
    rows = client.get("/api/feedings", headers=H(code)).json()
    assert {r["id"] for r in rows} == {"v1", "v2"}
    assert next(r for r in rows if r["id"] == "v1")["laps"] == [600, 1200]
    assert client.get("/api/feedings", headers=H(new_baby(client))).json() == []


def test_los_codigos_nuevos_son_cortos_y_los_largos_siguen_valiendo(client):
    code = new_baby(client, "A")
    assert len(code.replace("-", "")) == 8
    import db
    with db.db() as c:
        c.execute("INSERT INTO babies (id, name, code) VALUES ('old', 'Viejo', 'ABCDEFGHJKMNPQRS')")
    assert client.get("/api/baby", headers=H("ABCD-EFGH-JKMN-PQRS")).json()["name"] == "Viejo"


def test_demasiados_intentos_fallidos_bloquean(client):
    for _ in range(10):
        assert client.get("/api/feedings", headers=H("ZZZZ-ZZZZ")).status_code == 401
    assert client.get("/api/feedings", headers=H("ZZZZ-ZZZZ")).status_code == 429


def test_leche_extraida_se_guarda_en_ml_y_no_se_mezcla(client):
    a, b = new_baby(client, "A"), new_baby(client, "B")
    ext = {"id": "e1", "date": "2026-11-18", "type": "extraida", "start": "11:00", "ml": 60}
    assert client.post("/api/feedings", json=ext, headers=H(a)).status_code == 201
    got = client.get("/api/feedings", headers=H(a)).json()[0]
    assert got["type"] == "extraida" and got["ml"] == 60 and got["end"] is None and got["laps"] is None
    assert client.get("/api/feedings", headers=H(b)).json() == []
    assert client.post("/api/feedings", json={**ext, "id": "e2", "ml": None}, headers=H(a)).status_code == 422
    assert client.post("/api/feedings", json={**ext, "id": "e3", "type": "otra"}, headers=H(a)).status_code == 422


PESO = {"id": "p1", "date": "2026-11-23", "time": "09:30", "grams": 3456}


def test_pesos_aislados_por_bebe_y_validados(client):
    a, b = new_baby(client, "A"), new_baby(client, "B")
    assert client.post("/api/weights", json=PESO, headers=H(a)).status_code == 201
    assert client.get("/api/weights", headers=H(a)).json() == [PESO]
    assert client.get("/api/weights", headers=H(b)).json() == []
    # peso válido (≥ 300 g): así la prueba mide el aislamiento y no la validación
    assert client.put("/api/weights/p1", json={**PESO, "grams": 3000}, headers=H(b)).status_code == 404
    client.delete("/api/weights/p1", headers=H(b))
    assert client.get("/api/weights", headers=H(a)).json()[0]["grams"] == 3456
    assert client.post("/api/weights", json=PESO, headers=H(a)).status_code == 409
    assert client.post("/api/weights", json=PESO, headers=H(b)).status_code == 201     # mismo id en otro bebé no choca
    assert client.put("/api/weights/p1", json={**PESO, "grams": 3500}, headers=H(a)).status_code == 200
    assert client.get("/api/weights", headers=H(a)).json()[0]["grams"] == 3500
    assert client.post("/api/weights", json={**PESO, "id": "p2", "grams": 100}, headers=H(a)).status_code == 422
    assert client.post("/api/weights", json={**PESO, "id": "p3", "grams": 31000}, headers=H(a)).status_code == 422
    assert client.get("/api/weights").status_code == 401


PREFLIGHT = {"Access-Control-Request-Method": "POST",
             "Access-Control-Request-Headers": "x-baby-code,content-type"}


def test_cors_permite_solo_los_origenes_de_la_app(client):
    for origin in ("https://localhost", "http://localhost:8100"):
        r = client.options("/api/feedings", headers={"Origin": origin, **PREFLIGHT})
        assert r.status_code == 200
        assert r.headers["access-control-allow-origin"] == origin
    r = client.options("/api/feedings", headers={"Origin": "https://sitio-malo.com", **PREFLIGHT})
    assert "access-control-allow-origin" not in r.headers
    a = new_baby(client, "A")
    r = client.get("/api/feedings", headers={**H(a), "Origin": "https://localhost"})
    assert r.headers["access-control-allow-origin"] == "https://localhost"


def test_los_origenes_cors_se_configuran_por_variable(tmp_path, monkeypatch):
    monkeypatch.setenv("TETI_CORS_ORIGINS", "https://localhost")
    client = load_app(tmp_path, monkeypatch)
    r = client.options("/api/feedings", headers={"Origin": "http://localhost:8100", **PREFLIGHT})
    assert "access-control-allow-origin" not in r.headers


def test_borrar_bebe_borra_todo_lo_suyo_y_nada_ajeno(client):
    a, b = new_baby(client, "A"), new_baby(client, "B")
    for code in (a, b):
        client.post("/api/feedings", json=TOMA, headers=H(code))
        client.post("/api/weights", json=PESO, headers=H(code))
    assert client.delete("/api/baby").status_code == 401           # sin código no se borra nada
    assert client.delete("/api/baby", headers=H(a)).status_code == 204
    assert client.get("/api/baby", headers=H(a)).status_code == 401  # el código ya no existe
    assert len(client.get("/api/feedings", headers=H(b)).json()) == 1
    assert len(client.get("/api/weights", headers=H(b)).json()) == 1
    import db
    with db.db() as c:
        assert c.execute("SELECT COUNT(*) FROM feedings").fetchone()[0] == 1
        assert c.execute("SELECT COUNT(*) FROM weights").fetchone()[0] == 1


def test_id_generado_en_el_celular_y_reintento_sin_duplicar(client):
    a = new_baby(client, "A")
    toma = {**TOMA, "id": "3f2b8c1e-9a4d-4e6b-b1c2-7d8e9f0a1b2c"}   # UUID, como lo va a generar la app
    assert client.post("/api/feedings", json=toma, headers=H(a)).status_code == 201
    assert client.post("/api/feedings", json=toma, headers=H(a)).status_code == 409  # reintento: ya estaba
    assert len(client.get("/api/feedings", headers=H(a)).json()) == 1


def test_la_tabla_de_pesos_se_crea_en_una_base_existente(tmp_path, monkeypatch):
    con = sqlite3.connect(tmp_path / "t.db")
    con.execute("CREATE TABLE babies (id TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
    con.execute("CREATE TABLE feedings (baby_id TEXT NOT NULL, id TEXT NOT NULL, date TEXT NOT NULL, type TEXT NOT NULL, start TEXT NOT NULL, end TEXT, ml INTEGER, laps TEXT, PRIMARY KEY (baby_id, id))")
    con.execute("INSERT INTO babies (id, name, code) VALUES ('b1', 'Mili', 'ABCDEFGH')")
    con.commit(); con.close()
    client = load_app(tmp_path, monkeypatch)
    assert client.get("/api/weights", headers=H("ABCD-EFGH")).json() == []


def app_client(tmp_path, monkeypatch, with_index=True):
    d = tmp_path / "app"
    d.mkdir()
    if with_index:
        (d / "index.html").write_text("<html>app nueva</html>")
    (d / "main-ABCD1234.js").write_text("console.log(1)")
    (d / "manifest.webmanifest").write_text("{}")
    (tmp_path / "secreto.txt").write_text("no")
    monkeypatch.setenv("TETI_APP_DIR", str(d))
    return load_app(tmp_path, monkeypatch)


def test_la_app_nueva_se_sirve_en_app(tmp_path, monkeypatch):
    c = app_client(tmp_path, monkeypatch)
    r = c.get("/app", follow_redirects=False)
    assert r.status_code == 308 and r.headers["location"] == "/app/"
    r = c.get("/app/")
    assert "app nueva" in r.text and r.headers["cache-control"] == "no-cache"
    assert "app nueva" in c.get("/app/home").text                     # pantallas → index.html
    r = c.get("/app/main-ABCD1234.js")
    assert r.status_code == 200 and "immutable" in r.headers["cache-control"]
    assert c.get("/app/manifest.webmanifest").headers["content-type"].startswith("application/manifest+json")
    assert c.get("/app/no-existe.js").status_code == 404
    assert c.get("/app/..%2Fsecreto.txt").status_code == 404           # no se sale de la carpeta
    assert c.get("/api/feedings").status_code == 401                   # el API sigue igual


def test_la_raiz_lleva_a_la_app(tmp_path, monkeypatch):
    # La web vieja se retiró: "/" redirige (temporal) a /app/, y sus archivos ya no existen.
    c = app_client(tmp_path, monkeypatch)
    r = c.get("/", follow_redirects=False)
    assert r.status_code == 307 and r.headers["location"] == "/app/"
    assert c.get("/app.js").status_code == 404
    assert c.get("/style.css").status_code == 404


def test_sin_app_instalada_responde_404(tmp_path, monkeypatch):
    c = app_client(tmp_path, monkeypatch, with_index=False)
    assert c.get("/app/").status_code == 404


def test_limite_de_bebes_nuevos_por_ip(client):
    for i in range(5):
        new_baby(client, f"B{i}")
    r = client.post("/api/babies", json={"name": "otro"})
    assert r.status_code == 429


def test_el_limite_de_bebes_se_libera_pasada_la_hora():
    import ratelimit
    ratelimit.reset()
    for _ in range(5):
        assert ratelimit.allow_new_baby("1.2.3.4", now=1000)
    assert not ratelimit.allow_new_baby("1.2.3.4", now=1000)
    assert ratelimit.allow_new_baby("5.6.7.8", now=1000)          # otra IP no se ve afectada
    assert ratelimit.allow_new_baby("1.2.3.4", now=1000 + 3600)   # pasó la hora


def test_bulk_acepta_hasta_2000_tomas(client):
    code = new_baby(client)
    filas = [dict(TOMA, id=f"b{i}") for i in range(2001)]
    assert client.post("/api/feedings/bulk", json=filas, headers=H(code)).status_code == 413
    r = client.post("/api/feedings/bulk", json=filas[:2000], headers=H(code))
    assert r.status_code == 200 and r.json() == {"received": 2000}


def test_ip_real_detras_del_proxy_sin_poder_falsificarla(client, monkeypatch):
    from types import SimpleNamespace
    import main

    def req(host, fwd=None):
        return SimpleNamespace(client=SimpleNamespace(host=host),
                               headers={"x-forwarded-for": fwd} if fwd else {})

    # sin TETI_TRUST_PROXY se ignora la cabecera
    assert main.client_ip(req("127.0.0.1", "9.9.9.9")) == "127.0.0.1"
    monkeypatch.setenv("TETI_TRUST_PROXY", "1")
    # vía Tailscale (proxy local): vale el último valor, el que agrega el proxy
    assert main.client_ip(req("127.0.0.1", "1.1.1.1, 200.5.5.5")) == "200.5.5.5"
    # alguien de la LAN directo al 8083 no puede inventarse la IP
    assert main.client_ip(req("192.168.1.77", "1.1.1.1")) == "192.168.1.77"

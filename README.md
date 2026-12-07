<p align="center">
  <img src="teti-ionic/public/icons/icon-192x192.png" width="96" alt="Ícono de Teti App: una gota de leche con un reloj">
</p>

<h1 align="center">Teti App</h1>

<p align="center">
  Registro de tomas y peso de un bebé, pensado para usar con una mano y a cualquier hora de la noche.
</p>

<p align="center">
  <a href="https://drive.google.com/drive/folders/1CfB6VdKARCFGETU_yvAD47MCqxg9B6CK?usp=sharing"><img alt="Descargar para Android (APK)" src="https://img.shields.io/badge/Android-Descargar%20APK-f4a9bd?style=for-the-badge&logo=android&logoColor=white"></a>
  <a href="https://access-server-01.tailb2cc78.ts.net/app/"><img alt="Abrir la app web en iPhone o PC" src="https://img.shields.io/badge/iPhone%20y%20PC-Abrir%20la%20app-8cc7ea?style=for-the-badge&logo=safari&logoColor=white"></a>
  <br><sub>Cómo instalarla: ver <a href="#instalar">Instalar</a></sub>
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-8cc7ea"></a>
  <img alt="Angular" src="https://img.shields.io/badge/Angular-22-f4a9bd">
  <img alt="Ionic" src="https://img.shields.io/badge/Ionic-9-f4a9bd">
  <img alt="Capacitor" src="https://img.shields.io/badge/Capacitor-8-f4a9bd">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Python-8cc7ea">
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-WAL-8cc7ea">
</p>

---

Teti App lleva la cuenta de las tomas de **teti** (con cronómetro y cambio de teta), de **mamadera**
(fórmula, en ml) y de **leche extraída**, más el **peso** del bebé. Su función principal es el
indicador **"Última toma"**: cuánto pasó desde el inicio de la última toma y cuándo toca la próxima.

Es de **código abierto** y sin fines de lucro: nació como un aporte a la comunidad.

<p align="center">
  <img src="docs/inicio.png" width="200" alt="Inicio: indicador de última toma en rojo y cronómetro de teti corriendo">
  <img src="docs/resumen.png" width="200" alt="Resumen: métricas del día">
  <img src="docs/graficos.png" width="200" alt="Resumen: gráficos de tomas, minutos de teti y mililitros de los últimos 7 días">
  <img src="docs/peso.png" width="200" alt="Resumen: historial de peso y gráfico de evolución">
</p>

## Características

- **Última toma de un vistazo**: cuenta desde el *inicio* de la última toma y cambia de color:
  verde (1.ª hora), naranja (2.ª), rojo (desde las 2 h) y late desde las 3 h, cuando estima la próxima.
- **Cronómetro de teti**: Iniciar / Pausar / Reanudar, *Cambiar de teta* (hasta 6 vueltas) y Guardar.
  Sigue contando aunque se cierre la app.
- **Mamadera y leche extraída** en ml, en dos toques; **carga manual** de tomas pasadas.
- **Peso** en kg con 3 decimales (los gramos), historial y gráfico de evolución.
- **Resumen**: últimas tomas, métricas del día y gráficos de 7 días (colores aptos para daltonismo).
- **Funciona sin conexión**: lo que se carga queda "pendiente" en el celular y se envía solo al volver la red.
- **Sin cuentas**: cada bebé tiene un código de 8 caracteres; quien lo tiene (por ejemplo, la pareja)
  ve las mismas tomas, y nadie más.
- **Copia de seguridad** en CSV (Excel / Google Sheets) e importación.
- **Modo claro y oscuro**, ayuda integrada.
- Se instala como **PWA** (iPhone, Android, PC) o como **APK de Android**.

## Instalar

**Android**: bajá el archivo `.apk` de la [carpeta de descarga](https://drive.google.com/drive/folders/1CfB6VdKARCFGETU_yvAD47MCqxg9B6CK?usp=sharing)
y abrilo. La primera vez, Android pide permiso para *instalar apps desconocidas* desde Drive o el
navegador; si Play Protect avisa "app no reconocida", tocá *Instalar de todas formas*.
Las versiones nuevas se instalan encima de la anterior, sin perder nada.

**iPhone** (o cualquier celular o PC): abrí la [app web](https://access-server-01.tailb2cc78.ts.net/app/)
en **Safari**, tocá *Compartir* → *Agregar a pantalla de inicio*. Queda con su ícono, a pantalla
completa, y se actualiza sola.

Después, **creá tu bebé** o, si alguien ya lo creó (por ejemplo tu pareja), **entrá con su código**
de 8 caracteres para ver las mismas tomas.

> Es un proyecto personal sin fines de lucro, alojado en un servidor casero: puede tener cortes.
> Descargá una copia (CSV) desde *Resumen* de vez en cuando.

## Cómo está armada

```mermaid
flowchart LR
  subgraph Celular
    PWA["PWA<br/>(navegador)"]
    APK["APK Android<br/>(Capacitor)"]
  end
  PWA -- "HTTPS + JSON<br/>cabecera X-Baby-Code" --> API
  APK -- "HTTPS + JSON" --> API
  subgraph Servidor
    API["FastAPI<br/>main.py"] --> DB[("SQLite<br/>data/teti.db")]
  end
```

- **Front** (`teti-ionic/`): Angular 22 + Ionic 9, componentes *standalone*, *signals* y sin zone.js.
  El mismo código sirve para la PWA (servida en `/app/`) y para la APK (empaquetada con Capacitor).
- **Back** (raíz): Python con FastAPI. Valida cada dato y filtra **todas** las consultas por bebé.
- **Base de datos**: SQLite en modo WAL, en `data/` (se crea sola y nunca se sube al repo).

## Estructura

```
teti-app/
├── main.py                  # API (FastAPI): rutas, validación, CORS; sirve la app en /app/
├── db.py                    # SQLite: tablas, migraciones y consultas (python db.py lista los bebés)
├── ratelimit.py             # Límites por IP (códigos inválidos, bebés nuevos)
├── requirements*.txt        # Dependencias de Python
├── tests/                   # Pruebas del back (pytest)
├── deploy/                  # Servicio systemd y ajuste para correr detrás de un proxy
├── scripts/                 # deploy-app.sh (PWA), build-apk.sh (APK firmada), android-icons.sh
└── teti-ionic/              # La app (front)
    ├── src/app/
    │   ├── core/            # Lógica pura con sus tests (*.spec.ts) y servicios (API, cola sin conexión…)
    │   ├── home/ entry/ weight/ stats/ settings/ welcome/   # Pantallas
    │   └── shared/          # Gráficos SVG y listas
    ├── src/theme/teti.scss  # Paleta y modo oscuro
    ├── src/environments/    # A qué servidor apunta (desarrollo, PWA, APK)
    ├── public/              # Íconos y manifest de la PWA
    └── android/             # Proyecto Android generado por Capacitor
```

## Desarrollo

Requisitos: **Python 3.10+** y **Node 22+**. Para la APK, además: Android SDK y **JDK 21**.

**Back**

```bash
python3 -m venv venv
./venv/bin/pip install -r requirements.txt -r requirements-dev.txt
./venv/bin/uvicorn main:app --reload --port 8000     # API en http://localhost:8000/api/
./venv/bin/pytest                                    # pruebas
```

**App**

```bash
cd teti-ionic
npm install
# Apuntá src/environments/environment.ts a tu back, por ejemplo apiBase: 'http://localhost:8000/'
npx ng serve --port 8100            # http://localhost:8100 (puerto permitido por el CORS del back)
npx ng test --watch=false           # pruebas (Vitest)
```

## Publicar

**Servidor (Linux con systemd)**

1. Copiá el repo al servidor y creá el entorno virtual como en *Desarrollo*.
2. Ajustá `deploy/teti-app.service` (usuario, carpeta, puerto) e instalalo:
   ```bash
   sudo cp deploy/teti-app.service /etc/systemd/system/
   sudo systemctl daemon-reload && sudo systemctl enable --now teti-app
   ```
3. Si queda detrás de un proxy (Tailscale Funnel, nginx, Caddy), instalá también
   `deploy/teti-app.service.d/proxy.conf` para que los límites cuenten por IP real.
4. Publicalo **solo con HTTPS**. Registros: `journalctl -u teti-app -f`.

**PWA**: `./scripts/deploy-app.sh` prueba, compila con base `/app/` y la sube al servidor
(variables `SERVER` y `REMOTE`). Quien la tenga instalada recibe un aviso de actualización.

**APK de Android**: `./scripts/build-apk.sh` prueba, compila, firma y verifica; deja la APK en `apk/`.
La llave de firma vive **fuera del repo**, en `~/teti-keys/keystore.properties`:

```properties
storeFile=/ruta/a/teti-release.jks
storePassword=...
keyAlias=teti
keyPassword=...
```

Para cada versión nueva: `cd teti-ionic && npm version patch` (Android solo actualiza si la versión sube).
Guardá copia de la llave: sin ella no se pueden publicar actualizaciones.

## Personalización

| Qué | Dónde |
|---|---|
| Horas de alerta y colores del indicador | `ALERT_MIN` y `TINTS` en `teti-ionic/src/app/core/feeding.ts` |
| Paleta y modo oscuro | `teti-ionic/src/theme/teti.scss` |
| Textos de la ayuda | `teti-ionic/src/app/settings/help.component.html` |
| Servidor de la APK | `teti-ionic/src/environments/environment.native.ts` |
| Ubicación de la base | variable `TETI_DB` (por defecto `data/teti.db`) |
| Orígenes CORS permitidos | variable `TETI_CORS_ORIGINS` |

## API

Todas las rutas de bebé, tomas y pesos exigen la cabecera `X-Baby-Code`. Sin ella o con un código
inválido responden `401`; tras 10 intentos fallidos en 10 minutos, `429`.

<details>
<summary>Ver rutas y formato de los datos</summary>

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/babies` | Crea un bebé (`{"name": "..."}`) y devuelve su código. Máx. 5 por IP por hora |
| `GET` / `PUT` | `/api/baby` | Datos del bebé / cambiar el nombre |
| `DELETE` | `/api/baby` | Borra el bebé y **todos** sus datos |
| `GET` / `POST` | `/api/feedings` | Lista / crea una toma (`409` si el id ya existe) |
| `PUT` / `DELETE` | `/api/feedings/{id}` | Edita / borra una toma |
| `POST` | `/api/feedings/bulk` | Importa hasta 2000 tomas (ignora ids repetidos) |
| `GET` / `POST` | `/api/weights` | Lista / registra pesos (`{"id", "date", "time", "grams"}`, 300–30000 g) |
| `PUT` / `DELETE` | `/api/weights/{id}` | Edita / borra un peso |

```json
{ "id": "3f2a…", "date": "2026-11-18", "type": "teti", "start": "00:18", "end": "00:55", "ml": null, "laps": [600, 900, 300] }
```

- `type`: `"teti"`, `"formula"` o `"extraida"`. El `id` lo genera el cliente (UUID).
- `teti`: exige `end`; `laps` son los segundos de cada vuelta (máx. 6); sin `ml`.
- `formula` / `extraida`: exigen `ml` (1–1000); sin `end` ni `laps`.
- Si `end` es menor que `start`, la toma terminó después de medianoche.

</details>

## Privacidad y seguridad

- Sin cuentas ni mails: los datos se asocian a un código por bebé. Quien tiene el código ve esos datos,
  así que compartilo solo con quien corresponda.
- Cada consulta se filtra por bebé y hay pruebas automáticas de que nadie ve datos ajenos.
- Límites contra abuso por IP; detrás de un proxy, solo se confía en la IP que agrega el proxy local.
- Los datos viven en **tu** servidor. Para respaldar la base usá la copia de SQLite
  (`sqlite3 data/teti.db ".backup copia.db"`), no `cp`, porque el modo WAL puede dejar una copia incompleta.
  También podés descargar un CSV desde la app.

## Hoja de ruta

- [x] PWA instalable y cola sin conexión
- [x] APK de Android firmada
- [ ] Aviso a las 3 h desde la última toma (notificación local en Android)
- [ ] Herramienta de administración por consola para recuperar códigos
- [ ] Servidor público con dominio propio, respaldos automáticos y política de privacidad
- [ ] Publicación en tiendas

## Contribuir

Las ideas, los reportes de errores y los *pull requests* son bienvenidos: abrí un *issue* o hacé un
*fork* para adaptarla a tu familia. Antes de enviar cambios, corré las pruebas del back y de la app.

## Licencia

[MIT](LICENSE): podés usarla, copiarla, modificarla y redistribuirla libremente.

## Apoyar el proyecto

Teti App no tiene fines de lucro. Si querés colaborar con una donación, el alias es **`alva.pagano`**.

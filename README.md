# Calendario de Adviento de Nubis 2026

**24 días de ciencia, valores y esperanza.**

Aplicación web estática (HTML, CSS y JavaScript sin dependencias) que revela cada día de diciembre un sticker original de Nubis con su frase, una reflexión educativa y una actividad científica o solidaria para hacer en familia.

- Desbloqueo automático a las **00:00 de Guatemala** (`America/Guatemala`, UTC-6), sin tocar el HTML cada día.
- Funciona igual para visitantes en cualquier zona horaria: siempre manda la fecha de Guatemala.
- Revelación animada con CSS y canvas sobre las **imágenes originales**: no se usa IA ni se redibuja nada.
- Descarga en PNG, Web Share API, WhatsApp, enlace individual (`?dia=07`).
- Sin registro, sin publicidad, sin rastreadores. El progreso se guarda sólo en el dispositivo (`localStorage`).
- Lista para GitHub Pages o GitLab Pages, y para integrarse en Nubis App mediante WebView.

---

## 1. Estructura

```text
nubis-adviento/
├── index.html                 Página única
├── manifest.webmanifest       Instalable como app (PWA básica)
├── package.json               Sólo para ejecutar las pruebas (node --test)
├── .github/workflows/deploy.yml   GitHub Pages (modo básico o diario)
├── .gitlab-ci.yml             GitLab Pages (modo básico o diario)
├── css/styles.css             Diseño (mobile-first)
├── css/animations.css         Animaciones + prefers-reduced-motion
├── js/config.js               ★ Año, zona horaria, fecha de inicio, nº de días
├── js/dates.js                Lógica de fechas pura (probada en Node)
├── js/calendar.js             Controlador: cuadrícula, reloj, modal, enlaces
├── js/animations.js           Resplandor, puertas, partículas, celebración
├── js/share.js                Descargar, compartir, WhatsApp, copiar enlace
├── data/adviento.json         Frases, reflexiones, actividades, rutas, video
├── assets/stickers/png/       24 PNG originales (recorte del PDF, sin reescalar)
├── assets/stickers/webp/      24 WebP alta calidad
├── assets/stickers/thumb/     24 WebP reducidos para la cuadrícula
├── assets/img/                Cabecera (de la plantilla) e imagen Open Graph
├── assets/icons/              Favicon e iconos de la app
├── assets/videos/             (vacío) MP4 opcionales por día
├── assets/audio/              (vacío)
├── tools/extract_stickers.py  Extrae los stickers desde el PDF
├── tools/build_site.py        Genera la carpeta publicable (básico / diario)
├── tools/preparar_privado.py  Separa el contenido sorpresa para el repo privado
├── docs/INTEGRACION_NUBIS_APP.md
└── tests/                     Pruebas de fechas (Node) y de navegador (Playwright)
```

---

## 2. Ejecutar localmente

Los módulos de JavaScript y la carga del JSON necesitan un servidor (no funciona abriendo el archivo con doble clic).

```bash
cd nubis-adviento
python3 -m http.server 8000
```

Abre <http://localhost:8000>.

### Modo de simulación (sólo desarrollo)

Funciona **únicamente** en `localhost`, `127.0.0.1` o `[::1]`. En cualquier otro dominio se ignora, y además el despliegue lo desactiva en `js/config.js`.

| URL | Qué hace |
|---|---|
| `http://localhost:8000/?simular=2026-11-30` | Antes del inicio: todo bloqueado |
| `http://localhost:8000/?simular=2026-12-12` | 12 de diciembre |
| `http://localhost:8000/?simular=2026-12-07T23:59:50` | Ver el cambio de día a medianoche |
| `http://localhost:8000/?simular=2026-12-24T09:00` | Cierre y celebración dorada |
| `…&borrar=1` | Además borra tu progreso guardado |
| `…&dia=05` | Prueba un enlace compartido |

La hora simulada es la de Guatemala y el reloj sigue avanzando desde ese punto.

---

## 3. Pruebas

```bash
# Lógica de fechas (21 pruebas, sin dependencias, Node 20+)
node --test

# Navegador real (48 comprobaciones + capturas en tests/capturas/)
pip install playwright && playwright install chromium
python3 tests/e2e_playwright.py
```

Las pruebas de navegador usan el reloj falso de Playwright, así que prueban la **ruta de producción** (sin `?simular`). Cubren: 30 nov, 1, 2, 12, 24 y 25 dic de 2026, 1 ene 2027; cambio de día a medianoche con la página abierta; visitantes en Madrid, Tokio y Los Ángeles; recarga; enlaces a días futuros; que `?simular` no funcione fuera de localhost; teléfonos de 320 y 390 px; teclado; movimiento reducido; modo de publicación diaria; y ausencia de errores en consola. El último resultado está en `tests/reporte-pruebas.md`.

---

## 4. Las dos modalidades de protección

Una página estática no puede ocultar del todo lo que ya publicó: cualquiera puede ver el código fuente o pedir un archivo por su URL.

| | Modo básico | Modo publicación diaria (recomendado) |
|---|---|---|
| Qué se publica | Los 24 stickers y el JSON completo | Sólo los días ya disponibles en Guatemala |
| Cómo se desbloquea | JavaScript según la fecha de Guatemala | Igual, y además el servidor no tiene los archivos futuros |
| ¿Se puede espiar? | **Sí**: escribiendo la URL `assets/stickers/png/dia-24.png` o leyendo `data/adviento.json` | **No**: los futuros no están en el repo público, su historial, el JSON ni el sitio desplegado |
| Requisitos | Ninguno | Un repositorio privado y un token de sólo lectura |

**Limitaciones del modo diario**

- La publicación depende de la programación de GitHub Actions. GitHub puede retrasar las tareas programadas de unos minutos a, en horas de mucha carga, más tiempo. Por eso hay un segundo intento a las 00:20. Mientras tanto, la casilla del día aparece como «Preparando la sorpresa…» y la página reintenta sola cada minuto.
- GitHub Pages guarda caché unos 10 minutos. El JSON se pide con una marca de fecha para evitar versiones viejas.
- GitHub desactiva las tareas programadas de un repositorio público después de 60 días sin actividad. No afecta a diciembre si se crea ahora. Para una edición futura, revisa la pestaña *Actions*.
- Quien tenga acceso al repositorio privado o al token puede ver todo. El token debe ser de **sólo lectura** y sólo para ese repositorio.
- El progreso del visitante en `localStorage` nunca decide qué se desbloquea. Borrarlo o editarlo no da acceso a nada.

---

## 5. Publicar en GitHub Pages: modo publicación diaria (paso a paso)

> **Alternativa 100 % por comandos:** en lugar del token (pasos 4 y 5) puedes usar una *deploy key* de solo lectura:
> `ssh-keygen -t ed25519 -N "" -f clave` → `gh repo deploy-key add clave.pub -R USUARIO/nubis-adviento-privado` →
> `gh secret set PRIVADO_SSH_KEY -R USUARIO/nubis-adviento < clave` → borra los archivos `clave` y `clave.pub`.

> El `.gitignore` ya viene preparado para este modo: `data/adviento.json`, `assets/stickers/` y los videos **no** se suben al repositorio público.

**Paso 1. Separa el contenido sorpresa.** Dentro de la carpeta del proyecto:

```bash
python3 tools/preparar_privado.py ../nubis-adviento-privado
```

**Paso 2. Crea el repositorio privado.** En GitHub, crea `nubis-adviento-privado` como **Private**, vacío. Luego:

```bash
cd ../nubis-adviento-privado
git init -b main
git add .
git commit -m "Contenido privado del Adviento 2026"
git remote add origin https://github.com/pandameteo-gt/nubis-adviento-privado.git
git push -u origin main
```

**Paso 3. Crea el repositorio público.** En GitHub, crea `nubis-adviento` como **Public**, vacío. Luego:

```bash
cd ../nubis-adviento
git init -b main
git add .
git status            # comprueba que NO aparecen data/adviento.json ni assets/stickers/
git ls-files | grep -c "dia-"    # debe mostrar 0
git commit -m "Calendario de Adviento de Nubis 2026"
git remote add origin https://github.com/pandameteo-gt/nubis-adviento.git
git push -u origin main
```

**Paso 4. Crea un token de sólo lectura.** En GitHub: *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token*.

- *Resource owner*: la cuenta u organización dueña del repositorio privado.
- *Expiration*: por ejemplo, 31 de enero de 2027.
- *Repository access*: **Only select repositories** → `nubis-adviento-privado`.
- *Permissions → Repository permissions → Contents*: **Read-only**.

Si el dueño es una organización, puede que un administrador deba aprobar el token.

**Paso 5. Guarda el token en el repositorio público.** En `nubis-adviento`: *Settings → Secrets and variables → Actions → New repository secret*.

- Nombre: `PRIVADO_TOKEN`
- Valor: el token del paso 4.

Si el repositorio privado está en otra cuenta, crea también la variable `REPO_PRIVADO` (pestaña *Variables*) con `cuenta/nubis-adviento-privado`.

**Paso 6. Activa Pages.** *Settings → Pages → Build and deployment → Source*: **GitHub Actions**.

**Paso 7. Publica.** *Actions → Publicar calendario → Run workflow*. En un minuto o dos quedará en `https://pandameteo-gt.github.io/nubis-adviento/`.

**Paso 8. Verifica.** Abre `https://pandameteo-gt.github.io/nubis-adviento/assets/stickers/png/dia-24.png`. Antes del 24 de diciembre debe dar **404**.

A partir de ahí, el workflow publica solo cada noche a las 00:01 de Guatemala. Para corregir una frase o un sticker, edítalo en el repositorio privado y ejecuta *Run workflow*.

### Modo básico en GitHub Pages

1. Borra del `.gitignore` las líneas de `data/adviento.json`, `assets/stickers/` y `assets/videos/*.mp4` **antes** del primer commit.
2. Haz los pasos 3, 6 y 7. No hace falta token ni repositorio privado.

---

## 6. Publicar en GitLab Pages

**Modo básico:** borra del `.gitignore` las líneas del contenido sorpresa, sube el proyecto y el pipeline publicará `public/` automáticamente. La URL aparece en *Deploy → Pages*.

**Modo publicación diaria:**

1. Crea el proyecto como **privado**.
2. En el `.gitignore`, borra la línea `privado/`.
3. Ejecuta `python3 tools/preparar_privado.py privado` para copiar el contenido a la carpeta `privado/` dentro del mismo proyecto.
4. *Settings → General → Visibility → Pages*: **Everyone** (el sitio será público aunque el código sea privado).
5. *Build → Pipeline schedules → New schedule*: patrón `1 0 * 11,12 *`, zona horaria **America/Guatemala**, rama `main`.
6. Ejecuta el pipeline una vez manualmente.

El pipeline detecta el modo solo: diario si existe `privado/data/adviento.json`.

---

## 7. Agregar videos animados (opcional)

1. Copia el MP4 a `assets/videos/dia-07.mp4` (en el modo diario, en el repositorio privado).
2. En `data/adviento.json`, cambia `"video": null` por `"video": "assets/videos/dia-07.mp4"` en el día correspondiente.

En el modal aparecerá **Ver animación**. El video empieza silenciado y hay un botón **Activar sonido**; nunca se reproduce audio automáticamente. Si el archivo no existe, se muestra el sticker original. Recomendación: H.264, 720 px de ancho, menos de 4 MB.

---

## 8. Volver a extraer los stickers

```bash
pip install pymupdf pillow
python3 tools/extract_stickers.py Nubis_Adviento_Stickers_A4.pdf
```

El script toma la imagen original incrustada en el PDF (2291 × 3319 px, 300 ppp). Si no hay imagen incrustada, renderiza la página a 300 ppp. Luego recorta cada tarjeta por su marco dorado, sin escalar ni deformar, y genera PNG (con esquinas transparentes), WebP y miniaturas. Si PyMuPDF no está instalado, usa `pypdf`.

> **Nota sobre el material recibido:** los PDF traen los 24 stickers en una sola hoja A4, no en 24 páginas. El script recorta la hoja en su cuadrícula de 4 × 6. Se verificó visualmente que cada archivo corresponde a su número.

---

## 9. Nueva edición (por ejemplo, 2027)

1. En `js/config.js`, cambia `anio: 2027` y `claveAlmacenamiento: 'nubis-adviento-2027-abiertos'`.
2. Reemplaza los stickers y `data/adviento.json`.
3. Ajusta las pruebas de `tests/` a las fechas nuevas.

---

## 10. Contenido

Las 24 frases son exactamente las de los stickers. Las reflexiones y actividades usan «tiempo» para las condiciones meteorológicas, evitan presentar la nieve como algo habitual en Guatemala y respetan el sentido religioso del Adviento. Algunas aprovechan fechas reales de diciembre de 2026:

- Máximo de las Gemínidas a mediados de mes (día 12).
- Solsticio el 21 de diciembre (día 21).
- 30 años de los Acuerdos de Paz el 29 de diciembre (día 23).

Puedes editarlas en `data/adviento.json`.

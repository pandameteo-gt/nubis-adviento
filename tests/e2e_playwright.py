#!/usr/bin/env python3
"""
Pruebas de extremo a extremo en Chromium con Playwright.

Usan el reloj falso de Playwright (page.clock), por lo que prueban la ruta de
PRODUCCIÓN (sin el parámetro ?simular). Generan capturas en tests/capturas/
y un resumen en tests/reporte-pruebas.md.

    pip install playwright && playwright install chromium
    python3 tests/e2e_playwright.py               # usa el Chromium de Playwright
    python3 tests/e2e_playwright.py --chrome /usr/bin/google-chrome
"""
import argparse
import sys
import datetime as dt
import functools
import http.server
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
CAPTURAS = RAIZ / "tests" / "capturas"
GT = dt.timezone(dt.timedelta(hours=-6))
resultados = []


def gt(a, m, d, h=0, mi=0, s=0):
    return dt.datetime(a, m, d, h, mi, s, tzinfo=GT)


class Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def servidor(directorio=RAIZ):
    h = functools.partial(Silencioso, directory=str(directorio))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def comprobar(nombre, cond, detalle=""):
    resultados.append((nombre, bool(cond), detalle))
    print(("✔" if cond else "✘"), nombre, detalle)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", help="ruta a un Chrome/Chromium existente")
    args = ap.parse_args()
    CAPTURAS.mkdir(parents=True, exist_ok=True)
    srv = servidor()
    puerto = srv.server_address[1]
    base = f"http://127.0.0.1:{puerto}/"
    base_prod = f"http://nubis.test:{puerto}/"  # host "de producción" (no local)

    with sync_playwright() as p:
        nav = p.chromium.launch(
            executable_path=args.chrome,
            args=["--host-resolver-rules=MAP nubis.test 127.0.0.1"],
        )
        errores_consola = []

        def pagina(instante, vp=(1366, 900), tz="America/Guatemala", movil=False, reducido=False, ctx_existente=None):
            ctx = ctx_existente or nav.new_context(
                viewport={"width": vp[0], "height": vp[1]}, timezone_id=tz, locale="es-GT",
                is_mobile=movil, has_touch=movil, device_scale_factor=2 if movil else 1,
                reduced_motion="reduce" if reducido else "no-preference",
            )
            # Umami se sustituye por un falso local (las pruebas no usan red ni cuentan visitas)
            ctx.route("https://cloud.umami.is/**", lambda r: r.fulfill(
                content_type="text/javascript",
                body="window.umami={track:function(e,d){(window.__eventos=window.__eventos||[]).push([e,d])}};"))
            pg = ctx.new_page()
            pg.clock.install(time=instante)
            pg.on("console", lambda m: errores_consola.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
            pg.on("pageerror", lambda e: errores_consola.append(f"pageerror: {e}"))
            return ctx, pg

        def estados(pg):
            pg.wait_for_selector(".casilla[data-estado]")
            return pg.eval_on_selector_all(".casilla", "els => els.map(e => e.dataset.estado)")

        def cuenta(pg, estado):
            return sum(1 for e in estados(pg) if e == estado)

        def abiertas(pg):
            return 24 - cuenta(pg, "bloqueada")

        # 1. Fechas clave --------------------------------------------------
        fechas = [
            ("30 nov 2026", gt(2026, 11, 30, 12), 0),
            ("1 dic 2026 00:00:05", gt(2026, 12, 1, 0, 0, 5), 1),
            ("2 dic 2026", gt(2026, 12, 2, 9), 2),
            ("12 dic 2026", gt(2026, 12, 12, 18), 12),
            ("24 dic 2026", gt(2026, 12, 24, 8), 24),
            ("25 dic 2026", gt(2026, 12, 25, 10), 24),
            ("1 ene 2027", gt(2027, 1, 1, 0, 30), 24),
        ]
        for nombre, t, esperado in fechas:
            ctx, pg = pagina(t)
            pg.goto(base)
            n = abiertas(pg)
            hoy = cuenta(pg, "hoy")
            comprobar(f"{nombre}: {esperado} días disponibles", n == esperado, f"(obtenido {n})")
            comprobar(f"{nombre}: casilla 'hoy' correcta", hoy == (1 if 1 <= esperado and t.month == 12 and t.day <= 24 else 0), f"(hoy={hoy})")
            if esperado == 24:
                comprobar(f"{nombre}: mensaje de cierre visible y sin cuenta regresiva",
                          pg.is_visible("#cierre") and not pg.is_visible("#bloque-cuenta"))
            if esperado == 0:
                comprobar(f"{nombre}: cuenta regresiva hacia el día 1", "primer" in pg.text_content("#cuenta-etiqueta").lower())
            ctx.close()

        # 2. Cambio de día a medianoche con la página abierta -------------
        ctx, pg = pagina(gt(2026, 12, 7, 23, 59, 56))
        pg.goto(base)
        antes = abiertas(pg)
        pg.clock.run_for(6000)
        pg.wait_for_timeout(300)
        despues = abiertas(pg)
        comprobar("Medianoche 7→8 dic con la página abierta", antes == 7 and despues == 8, f"({antes}→{despues})")
        comprobar("Aviso de nuevo Nubis tras medianoche", "día 8" in pg.inner_text("#aviso"))
        ctx.close()

        # 3. Visitantes en otras zonas horarias ---------------------------
        for tz, instante, esperado in [
            ("Europe/Madrid", dt.datetime(2026, 12, 1, 0, 0, tzinfo=dt.timezone.utc), 0),   # 1 dic 01:00 en Madrid
            ("Asia/Tokyo", dt.datetime(2026, 12, 1, 23, 0, tzinfo=dt.timezone.utc), 1),     # 2 dic 08:00 en Tokio
            ("America/Los_Angeles", dt.datetime(2026, 12, 2, 7, 0, tzinfo=dt.timezone.utc), 2),  # 1 dic 23:00 en L.A.
        ]:
            ctx, pg = pagina(instante, tz=tz)
            pg.goto(base)
            n = abiertas(pg)
            comprobar(f"Zona {tz}: usa la fecha de Guatemala", n == esperado, f"(obtenido {n}, esperado {esperado})")
            ctx.close()

        # 4. Revelación, persistencia y recarga ---------------------------
        ctx, pg = pagina(gt(2026, 12, 5, 10))
        pg.goto(base)
        pg.click('.casilla[data-dia="5"]')
        pg.wait_for_timeout(400)
        pg.screenshot(path=str(CAPTURAS / "escritorio-apertura.png"))
        pg.wait_for_selector("#modal[open]")
        pg.wait_for_timeout(1500)
        ev = pg.evaluate("window.__eventos || []")
        comprobar("Umami registra la apertura del día 5", any(e[0] == "abrir-sticker" and e[1]["dia"] == "05" for e in ev), str(ev))
        comprobar("Modal abierto con la frase del día 5", pg.inner_text("#modal-frase") == "Comparte tu conocimiento.")
        comprobar("URL actualizada con ?dia=05", "dia=05" in pg.url)
        pg.screenshot(path=str(CAPTURAS / "escritorio-modal.png"))
        # vecinos inmóviles
        pos = pg.eval_on_selector('.casilla[data-dia="6"]', "e => JSON.stringify(e.getBoundingClientRect())")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)
        pos2 = pg.eval_on_selector('.casilla[data-dia="6"]', "e => JSON.stringify(e.getBoundingClientRect())")
        comprobar("Casilla vecina inmóvil durante la revelación", pos == pos2)
        comprobar("Escape cierra el modal y limpia la URL", not pg.is_visible("#modal") and "dia=" not in pg.url)
        comprobar("Foco vuelve a la casilla", pg.evaluate("document.activeElement.dataset.dia") == "5")
        pg.reload()
        comprobar("Tras recargar, el día 5 sigue revelado", estados(pg)[4] == "revelada")
        comprobar("Contador de descubiertos = 1", pg.inner_text("#num-descubiertos") == "1")
        pg.screenshot(path=str(CAPTURAS / "escritorio-cuadricula.png"), full_page=True)
        ctx.close()

        # 5. Enlace a un día futuro ---------------------------------------
        ctx, pg = pagina(gt(2026, 12, 5, 10))
        pedidas = []
        pg.on("request", lambda r: pedidas.append(r.url))
        pg.goto(base + "?dia=20")
        pg.wait_for_timeout(800)
        comprobar("?dia=20 el 5 dic: modal cerrado", not pg.is_visible("#modal"))
        comprobar("?dia=20 el 5 dic: aviso de bloqueo", "20" in pg.inner_text("#aviso"))
        comprobar("?dia=20 el 5 dic: no se solicita la imagen futura", not any("dia-20" in u for u in pedidas))
        comprobar("?dia=20 el 5 dic: casilla 20 sigue bloqueada", estados(pg)[19] == "bloqueada")
        pg.goto(base + "?dia=03")
        pg.wait_for_selector("#modal[open]")
        pg.wait_for_timeout(300)
        ev = pg.evaluate("window.__eventos || []")
        comprobar("Umami marca el origen 'enlace' en ?dia=03", any(e[1].get("origen") == "enlace" and e[1]["dia"] == "03" for e in ev), str(ev))
        comprobar("?dia=03 el 5 dic: abre el día 3", "Abriga" in pg.inner_text("#modal-frase"))
        ctx.close()

        # 6. El modo simulación NO funciona en un host de producción -------
        ctx, pg = pagina(gt(2026, 12, 3, 10))
        pg.goto(base_prod + "?simular=2026-12-20")
        n = abiertas(pg)
        comprobar("?simular ignorado fuera de localhost", n == 3 and not pg.is_visible("#dev-banner"), f"(obtenido {n})")
        ctx.close()

        # 7. 24 de diciembre: celebración ---------------------------------
        ctx, pg = pagina(gt(2026, 12, 24, 9))
        pg.goto(base)
        pg.click('.casilla[data-dia="24"]')
        pg.wait_for_selector("#modal[open]")
        pg.wait_for_timeout(700)
        comprobar("Día 24: animación dorada de celebración", "celebracion" in pg.get_attribute("#modal", "class"))
        pg.screenshot(path=str(CAPTURAS / "escritorio-dia24.png"))
        ctx.close()

        # 8. Teléfonos pequeños y movimiento reducido ---------------------
        for nombre, vp in [("movil-320", (320, 568)), ("movil-390", (390, 844))]:
            ctx, pg = pagina(gt(2026, 12, 12, 10), vp=vp, movil=True)
            pg.goto(base)
            pg.wait_for_timeout(500)
            ancho = pg.evaluate("document.documentElement.scrollWidth")
            comprobar(f"{nombre}: sin desplazamiento horizontal", ancho <= vp[0], f"(scrollWidth={ancho})")
            orden = pg.eval_on_selector_all(".casilla", "els => els.map(e => +e.dataset.dia)")
            comprobar(f"{nombre}: orden consecutivo 1..24", orden == list(range(1, 25)))
            pg.screenshot(path=str(CAPTURAS / f"{nombre}.png"), full_page=True)
            pg.click('.casilla[data-dia="12"]')
            pg.wait_for_selector("#modal[open]")
            pg.wait_for_timeout(1600)
            pg.screenshot(path=str(CAPTURAS / f"{nombre}-modal.png"))
            ctx.close()

        ctx, pg = pagina(gt(2026, 12, 12, 10), reducido=True)
        pg.goto(base)
        pg.click('.casilla[data-dia="1"]')
        pg.wait_for_selector("#modal[open]", timeout=1500)
        comprobar("prefers-reduced-motion: el modal abre sin animación larga", pg.is_visible("#modal-img"))
        ctx.close()

        # 9. Teclado ------------------------------------------------------
        ctx, pg = pagina(gt(2026, 12, 2, 10))
        pg.goto(base)
        pg.focus('.casilla[data-dia="1"]')
        pg.keyboard.press("ArrowRight")
        comprobar("Flecha derecha mueve el foco al día 2", pg.evaluate("document.activeElement.dataset.dia") == "2")
        pg.keyboard.press("Enter")
        pg.wait_for_selector("#modal[open]")
        comprobar("Enter abre el día 2", "Nunca dejes" in pg.inner_text("#modal-frase"))
        ctx.close()

        # 10. Modo publicación diaria: sitio construido el 7 dic, visitado el 8 a las 00:05
        import subprocess, tempfile
        tmp = Path(tempfile.mkdtemp()) / "dist"
        subprocess.run([sys.executable, str(RAIZ / "tools" / "build_site.py"), "--modo", "diario", "--privado", str(RAIZ),
                        "--salida", str(tmp), "--fecha", "2026-12-07"], check=True, capture_output=True)
        comprobar("Modo diario: no se publican stickers del día 8 en adelante",
                  not any(int(f.stem[4:6]) > 7 for f in tmp.rglob("dia-*")))
        srv2 = servidor(tmp)
        ctx, pg = pagina(gt(2026, 12, 8, 0, 5))
        pedidas = []
        pg.on("request", lambda r: pedidas.append(r.url))
        pg.goto(f"http://127.0.0.1:{srv2.server_address[1]}/")
        e = estados(pg)
        comprobar("Modo diario: día 8 en estado 'preparando' hasta el despliegue", e[7] == "preparando" and e[8] == "bloqueada", f"({e[7]}, {e[8]})")
        comprobar("Modo diario: sin peticiones a archivos inexistentes", not any("dia-08" in u for u in pedidas))
        ctx.close()
        srv2.shutdown()

        comprobar("Sin errores ni advertencias en la consola", not errores_consola, "; ".join(errores_consola[:5]))
        nav.close()
    srv.shutdown()

    ok = sum(1 for _, c, _ in resultados if c)
    lineas = [f"# Reporte de pruebas en navegador\n", f"**{ok} de {len(resultados)} comprobaciones superadas.**\n",
              "| Resultado | Prueba | Detalle |", "|---|---|---|"]
    lineas += [f"| {'✅' if c else '❌'} | {n} | {d} |" for n, c, d in resultados]
    (RAIZ / "tests" / "reporte-pruebas.md").write_text("\n".join(lineas) + "\n", encoding="utf-8")
    print(f"\n{ok}/{len(resultados)} comprobaciones superadas")
    raise SystemExit(0 if ok == len(resultados) else 1)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Construye la carpeta publicable del Calendario de Adviento de Nubis.

Modos:
  basico  Publica todos los stickers y el JSON completo. El desbloqueo es sólo
          visual (JavaScript según la fecha de Guatemala).
  diario  Publica ÚNICAMENTE los stickers y textos de los días ya disponibles
          en Guatemala. El contenido completo vive en una carpeta privada
          (--privado) que nunca se sube al repositorio público.
  auto    (predeterminado) diario si existe --privado/data/adviento.json;
          básico si el contenido completo está en el propio repositorio.

Estructura de la carpeta privada (misma que la del proyecto):
  privado/data/adviento.json
  privado/assets/stickers/{png,webp,thumb}/dia-NN.*
  privado/assets/videos/dia-NN.mp4   (opcional)

Ejemplos:
  python3 tools/build_site.py --salida dist
  python3 tools/build_site.py --modo diario --privado privado --salida dist --url https://usuario.github.io/nubis-adviento/
  python3 tools/build_site.py --modo diario --privado privado --fecha 2026-12-07   # prueba
"""
import argparse
import datetime as dt
import json
import re
import shutil
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PUBLICOS = ["index.html", "manifest.webmanifest", "css", "js", "assets/img", "assets/icons", "assets/audio", "goes3d"]


def leer_config():
    txt = (RAIZ / "js" / "config.js").read_text(encoding="utf-8")
    num = lambda k: int(re.search(rf"{k}:\s*(\d+)", txt).group(1))
    zona = re.search(r"zonaHoraria:\s*'([^']+)'", txt).group(1)
    return {"anio": num("anio"), "mes": num("mes"), "inicio": num("diaInicio"), "total": num("totalDias"), "zona": zona}


def hoy_en_zona(zona):
    try:
        from zoneinfo import ZoneInfo
        return dt.datetime.now(ZoneInfo(zona)).date()
    except Exception:  # sin base de datos de zonas: Guatemala es UTC-6 fijo
        return (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=6)).date()


def dias_disponibles(hoy, c):
    inicio = dt.date(c["anio"], c["mes"], c["inicio"])
    fin = inicio + dt.timedelta(days=c["total"] - 1)
    if hoy < inicio:
        return 0
    if hoy >= fin:
        return c["total"]
    return (hoy - inicio).days + 1


def copiar(origen: Path, destino: Path):
    if origen.is_dir():
        shutil.copytree(origen, destino, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".gitkeep", ".DS_Store"))
    elif origen.exists():
        destino.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(origen, destino)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--modo", choices=["auto", "basico", "diario"], default="auto")
    ap.add_argument("--privado", type=Path, default=RAIZ / "privado", help="carpeta con el contenido privado")
    ap.add_argument("--salida", type=Path, default=RAIZ / "dist")
    ap.add_argument("--url", default="", help="URL pública del sitio (para Open Graph absoluto)")
    ap.add_argument("--fecha", help="AAAA-MM-DD: fecha de Guatemala a usar (sólo pruebas)")
    a = ap.parse_args()

    c = leer_config()
    privado = a.privado.resolve()
    modo = a.modo
    if modo == "auto":
        modo = "diario" if (privado / "data" / "adviento.json").exists() else "basico"
    fuente = privado if modo == "diario" else RAIZ
    if not (fuente / "data" / "adviento.json").exists():
        sys.exit(f"[error] No se encontró {fuente / 'data' / 'adviento.json'}. "
                 "En modo diario indica --privado; en modo básico el contenido debe estar en el repositorio.")

    hoy = dt.date.fromisoformat(a.fecha) if a.fecha else hoy_en_zona(c["zona"])
    disp = dias_disponibles(hoy, c) if modo == "diario" else c["total"]

    salida = a.salida.resolve()
    if salida.exists():
        shutil.rmtree(salida)
    salida.mkdir(parents=True)
    for p in PUBLICOS:
        copiar(RAIZ / p, salida / p)
    (salida / ".nojekyll").write_text("")

    # Producción: desactivar el modo de simulación
    cfg = salida / "js" / "config.js"
    cfg.write_text(cfg.read_text(encoding="utf-8").replace("simulacionHabilitada: true", "simulacionHabilitada: false"), encoding="utf-8")

    # Open Graph con URL absoluta
    if a.url:
        base = a.url if a.url.endswith("/") else a.url + "/"
        idx = salida / "index.html"
        html = idx.read_text(encoding="utf-8")
        html = html.replace('content="assets/img/og-image.jpg"', f'content="{base}assets/img/og-image.jpg"')
        html = html.replace('<meta property="og:type"', f'<meta property="og:url" content="{base}">\n  <meta property="og:type"', 1)
        idx.write_text(html, encoding="utf-8")

    datos = json.loads((fuente / "data" / "adviento.json").read_text(encoding="utf-8"))
    datos["dias"] = [d for d in datos["dias"] if d["dia"] <= disp]
    if disp < c["total"]:
        datos.pop("cierre", None)
    datos["publicado"] = {"modo": modo, "fecha": hoy.isoformat(), "dias": disp}

    for d in datos["dias"]:
        n = f"{d['dia']:02d}"
        for sub, ext in (("png", "png"), ("webp", "webp"), ("thumb", "webp")):
            copiar(fuente / "assets" / "stickers" / sub / f"dia-{n}.{ext}", salida / "assets" / "stickers" / sub / f"dia-{n}.{ext}")
        if d.get("video"):
            copiar(fuente / d["video"], salida / d["video"])
    (salida / "data").mkdir(exist_ok=True)
    (salida / "data" / "adviento.json").write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding="utf-8")

    # Autocomprobación: nada de días futuros en la salida
    futuros = [p for p in salida.rglob("dia-*") if int(re.search(r"dia-(\d+)", p.name).group(1)) > disp]
    if futuros:
        sys.exit(f"[error] Se colaron archivos de días futuros: {futuros[:3]}")
    faltan = [d["dia"] for d in datos["dias"] if not (salida / d["imagen"]["png"]).exists()]
    if faltan:
        sys.exit(f"[error] Faltan stickers para los días {faltan}")

    print(f"Modo {modo} · fecha Guatemala {hoy} · {disp} de {c['total']} días publicados → {salida}")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Copia el contenido "sorpresa" (JSON completo, stickers y videos) a una carpeta
separada para el repositorio PRIVADO del modo publicación diaria.

    python3 tools/preparar_privado.py ../nubis-adviento-privado

Después:
    cd ../nubis-adviento-privado
    git init -b main && git add . && git commit -m "Contenido privado del Adviento"
    git remote add origin https://github.com/USUARIO/nubis-adviento-privado.git
    git push -u origin main
"""
import shutil
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

destino = Path(sys.argv[1] if len(sys.argv) > 1 else RAIZ.parent / "nubis-adviento-privado").resolve()
for rel in ["data/adviento.json", "assets/stickers", "assets/videos"]:
    o, d = RAIZ / rel, destino / rel
    if o.is_dir():
        shutil.copytree(o, d, dirs_exist_ok=True)
    elif o.exists():
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(o, d)
(destino / "README.md").write_text(
    "# nubis-adviento-privado\n\n"
    "Contenido privado del Calendario de Adviento de Nubis (frases, stickers y videos).\n"
    "**Este repositorio debe permanecer PRIVADO.** El workflow del repositorio público\n"
    "lo lee cada medianoche de Guatemala y publica sólo los días ya disponibles.\n",
    encoding="utf-8",
)
print(f"Contenido privado copiado en {destino}")

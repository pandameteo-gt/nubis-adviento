#!/usr/bin/env python3
"""
Extrae los 24 stickers originales de Nubis desde el PDF de la hoja de stickers.

Proceso (sin IA generativa, sin redibujar nada):
  1. Extrae la imagen original incrustada en el PDF (PyMuPDF si está instalado;
     si no, pypdf). Si el PDF no trae una imagen incrustada utilizable,
     renderiza la página a 300 ppp.
  2. Localiza cada tarjeta de la cuadrícula 4 x 6 con los límites de los marcos
     dorados medidos sobre la hoja original (escalados si cambia la resolución).
  3. Recorta cada tarjeta conservando marco, número, frase, pose y proporción
     (solo recorte, nunca se escala de forma no proporcional).
  4. Exporta PNG original (con fondo transparente fuera del marco) y WebP de
     alta calidad, más una versión WebP reducida para la cuadrícula.

Uso:
    python3 tools/extract_stickers.py ruta/Nubis_Adviento_Stickers_A4.pdf
    python3 tools/extract_stickers.py hoja.pdf --out assets/stickers

Requisitos: Pillow y (PyMuPDF o pypdf).
    pip install pymupdf pillow
"""
import argparse
import io
import sys
from pathlib import Path

from PIL import Image

COLS, ROWS = 4, 6


def load_sheet(pdf_path: Path) -> Image.Image:
    """Devuelve la imagen original de la hoja de stickers."""
    try:
        import fitz  # PyMuPDF
        doc = fitz.open(pdf_path)
        page = doc[0]
        imgs = page.get_images(full=True)
        if imgs:
            xref = max(imgs, key=lambda i: i[2] * i[3])[0]
            data = doc.extract_image(xref)
            print(f"[PyMuPDF] imagen incrustada {data['width']}x{data['height']}")
            return Image.open(io.BytesIO(data["image"])).convert("RGB")
        pix = page.get_pixmap(dpi=300)
        print("[PyMuPDF] sin imagen incrustada: página renderizada a 300 ppp")
        return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    except ImportError:
        pass
    from pypdf import PdfReader
    reader = PdfReader(str(pdf_path))
    images = list(reader.pages[0].images)
    if not images:
        sys.exit("El PDF no contiene imágenes incrustadas; instala PyMuPDF para renderizarlo.")
    best = max(images, key=lambda i: i.image.width * i.image.height)
    print(f"[pypdf] imagen incrustada {best.image.width}x{best.image.height}")
    return best.image.convert("RGB")


# Límites de los marcos dorados medidos sobre la imagen original de 2291 x 3319 px
# (hoja Nubis_Adviento_Stickers_A4.pdf, 300 ppp). Se expresan como fracción del
# tamaño de la hoja para que funcionen también si la página se renderiza a otra
# resolución. Cada tarjeta es: [izquierda, derecha] x [arriba, abajo].
REF_W, REF_H = 2291, 3319
COL_EDGES = [(65, 594), (607, 1136), (1152, 1681), (1697, 2227)]
ROW_EDGES = [(319, 787), (810, 1275), (1297, 1764), (1787, 2253), (2280, 2743), (2766, 3251)]
PAD = 4          # px de margen alrededor del marco
RADIUS = 40      # radio de las esquinas del marco (px a 300 ppp)


def rounded_mask(w, h, radius, scale=4):
    """Máscara antialias de rectángulo redondeado."""
    from PIL import ImageDraw
    m = Image.new("L", (w * scale, h * scale), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w * scale - 1, h * scale - 1), radius * scale, fill=255)
    return m.resize((w, h), Image.LANCZOS)


def extract_card(sheet: Image.Image, row: int, col: int) -> Image.Image:
    sx, sy = sheet.width / REF_W, sheet.height / REF_H
    (l, r), (t, b) = COL_EDGES[col], ROW_EDGES[row]
    box = (round((l - PAD) * sx), round((t - PAD) * sy), round((r + PAD) * sx), round((b + PAD) * sy))
    card = sheet.crop(box).convert("RGBA")
    card.putalpha(rounded_mask(card.width, card.height, round(RADIUS * sx)))
    return card


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("pdf", type=Path)
    p.add_argument("--out", type=Path, default=Path(__file__).resolve().parent.parent / "assets" / "stickers")
    p.add_argument("--thumb", type=int, default=480, help="ancho de la miniatura WebP para la cuadrícula")
    args = p.parse_args()

    sheet = load_sheet(args.pdf)

    (args.out / "png").mkdir(parents=True, exist_ok=True)
    (args.out / "webp").mkdir(parents=True, exist_ok=True)
    (args.out / "thumb").mkdir(parents=True, exist_ok=True)
    for r in range(ROWS):
        for col in range(COLS):
            day = r * COLS + col + 1
            img = extract_card(sheet, r, col)
            name = f"dia-{day:02d}"
            img.save(args.out / "png" / f"{name}.png", optimize=True)
            img.save(args.out / "webp" / f"{name}.webp", quality=92, method=6)
            t = img.copy()
            t.thumbnail((args.thumb, args.thumb), Image.LANCZOS)
            t.save(args.out / "thumb" / f"{name}.webp", quality=85, method=6)
            print(f"{name}: {img.width}x{img.height}")
    print("Listo. Revisa visualmente que cada número corresponde a su archivo.")


if __name__ == "__main__":
    main()

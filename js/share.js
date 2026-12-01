/**
 * Descarga y divulgación de stickers desbloqueados.
 * Si la página corre dentro de Nubis App y ésta expone `window.NubisApp`
 * (JavascriptInterface de Android / mensaje de iOS), se usa ese puente.
 */

const n2 = (n) => String(n).padStart(2, '0');

/** Enlace público del día: misma página, sólo con ?dia=NN (sin parámetros de prueba). */
export function enlaceDia(n) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('dia', n2(n));
  return url.toString();
}

export function textoCompartir(dia) {
  return `Nubis del ${dia.dia} de diciembre: «${dia.frase.replace(/\.$/, '')}». Calendario de Adviento de Nubis · 24 días de ciencia, valores y esperanza.`;
}

export function enlaceWhatsApp(dia) {
  return `https://wa.me/?text=${encodeURIComponent(`${textoCompartir(dia)}\n${enlaceDia(dia.dia)}`)}`;
}

export const nombreDescarga = (n) => `nubis-adviento-dia-${n2(n)}.png`;

const puente = () => (typeof window !== 'undefined' && window.NubisApp) || null;

export const puedeCompartir = () => !!(puente()?.compartir || navigator.share);

/** Web Share API: intenta compartir la imagen; si no, el enlace. */
export async function compartir(dia, urlPng) {
  const url = enlaceDia(dia.dia);
  const texto = textoCompartir(dia);
  const app = puente();
  if (app?.compartir) { app.compartir(JSON.stringify({ titulo: 'Nubis de Adviento', texto, url, imagen: new URL(urlPng, location.href).toString() })); return 'app'; }
  if (!navigator.share) return 'no-disponible';
  try {
    if (navigator.canShare) {
      const resp = await fetch(urlPng);
      if (resp.ok) {
        const archivo = new File([await resp.blob()], nombreDescarga(dia.dia), { type: 'image/png' });
        if (navigator.canShare({ files: [archivo] })) {
          await navigator.share({ files: [archivo], title: 'Nubis de Adviento', text: `${texto}\n${url}` });
          return 'compartido';
        }
      }
    }
    await navigator.share({ title: 'Nubis de Adviento', text: texto, url });
    return 'compartido';
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelado';
    try { await navigator.share({ title: 'Nubis de Adviento', text: texto, url }); return 'compartido'; } catch { return 'error'; }
  }
}

export async function copiarEnlace(n) {
  const url = enlaceDia(n);
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = url; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    t.remove();
    return ok;
  }
}

/** Devuelve true si la descarga fue gestionada por Nubis App (evita el enlace normal). */
export function descargarConApp(n, urlPng) {
  const app = puente();
  if (app?.descargar) { app.descargar(new URL(urlPng, location.href).toString(), nombreDescarga(n)); return true; }
  return false;
}

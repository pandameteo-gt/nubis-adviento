/**
 * Calendario de Adviento de Nubis — controlador principal.
 *
 * Reglas clave:
 *  - Qué días están desbloqueados lo decide SOLO la fecha civil de Guatemala
 *    (js/dates.js). localStorage únicamente recuerda qué casillas abrió el visitante.
 *  - Un enlace ?dia=NN de un día futuro nunca muestra su contenido.
 */
import { CONFIG } from './config.js';
import {
  diasDisponibles, estaDisponible, diaDeHoy, proximaRevelacion, descomponer,
  parsearDia, instanteDesdeZona, instanteDesbloqueo, claveFecha,
} from './dates.js';
import { crearLuces, abrirCasilla, limpiarCasilla, negar, lluviaDorada, reduceMovimiento } from './animations.js';
import { enlaceDia, enlaceWhatsApp, compartir, copiarEnlace, puedeCompartir, nombreDescarga, descargarConApp } from './share.js';

const $ = (id) => document.getElementById(id);

/** Registra un evento anónimo en Umami, si está cargado (nunca rompe la página). */
function registrar(evento, datos) {
  try { if (window.umami && typeof window.umami.track === 'function') window.umami.track(evento, datos); } catch { /* sin estadísticas */ }
}

/** Escribe texto plano en `el`, mostrando en cursiva lo que va entre *asteriscos* (sin usar innerHTML). */
function textoConCursiva(el, texto = '') {
  el.textContent = '';
  texto.split(/\*([^*\n]+)\*/).forEach((parte, i) => {
    if (!parte) return;
    if (i % 2) { const em = document.createElement('em'); em.textContent = parte; el.appendChild(em); }
    else el.appendChild(document.createTextNode(parte));
  });
}
const n2 = (n) => String(n).padStart(2, '0');

/* ------------------------------------------------------------------ */
/* Reloj (real o simulado sólo en desarrollo local)                    */
/* ------------------------------------------------------------------ */
const params = new URLSearchParams(location.search);
const esHostDesarrollo = CONFIG.hostsDesarrollo.includes(location.hostname);
let desplazamiento = 0; // ms a sumar a Date.now() cuando se simula

function configurarSimulacion() {
  const valor = params.get('simular');
  if (!valor) return false;
  if (!CONFIG.simulacionHabilitada || !esHostDesarrollo) {
    console.info('[Nubis] El modo de simulación sólo está disponible en desarrollo local.');
    return false;
  }
  const m = valor.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return false;
  const [, a, me, d, h = '0', mi = '0', s = '0'] = m;
  const objetivo = instanteDesdeZona(+a, +me, +d, +h, +mi, +s, CONFIG.zonaHoraria);
  desplazamiento = objetivo - Date.now();
  if (params.has('borrar')) try { localStorage.removeItem(CONFIG.claveAlmacenamiento); } catch { /* sin almacenamiento */ }
  document.documentElement.classList.add('modo-dev');
  const banner = $('dev-banner');
  banner.hidden = false;
  banner.textContent = `MODO DESARROLLO · simulando ${valor} (hora de Guatemala) · no disponible en producción`;
  return true;
}
const ahora = () => Date.now() + desplazamiento;

/* ------------------------------------------------------------------ */
/* Progreso del visitante (localStorage, tolerante a fallos)           */
/* ------------------------------------------------------------------ */
const abiertos = new Set();
function cargarAbiertos() {
  try {
    const v = JSON.parse(localStorage.getItem(CONFIG.claveAlmacenamiento) || '[]');
    if (Array.isArray(v)) v.forEach((n) => Number.isInteger(n) && n >= 1 && n <= CONFIG.totalDias && abiertos.add(n));
  } catch { /* modo privado o WebView sin DOM storage */ }
}
function guardarAbiertos() {
  try { localStorage.setItem(CONFIG.claveAlmacenamiento, JSON.stringify([...abiertos].sort((a, b) => a - b))); } catch { /* ignorar */ }
}

/* ------------------------------------------------------------------ */
/* Datos                                                              */
/* ------------------------------------------------------------------ */
let datos = { dias: [] };
const porDia = new Map();

async function cargarDatos() {
  const url = `${CONFIG.datos}?v=${claveFecha(ahora(), CONFIG.zonaHoraria)}-${Math.floor(Date.now() / CONFIG.reintentoDatos)}`;
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    datos = await r.json();
    porDia.clear();
    for (const d of datos.dias || []) if (d && d.frase && d.imagen) porDia.set(d.dia, d);
  } catch (e) {
    console.warn('[Nubis] No se pudieron cargar los datos del calendario.', e);
  }
}

/* ------------------------------------------------------------------ */
/* Iconos                                                             */
/* ------------------------------------------------------------------ */
const ICONOS = {
  candado: `<svg class="casilla__icono" viewBox="0 0 48 48" aria-hidden="true"><rect x="10" y="21" width="28" height="21" rx="5" fill="#c9d3e6" opacity=".85"/><path d="M16 21v-6a8 8 0 0 1 16 0v6" fill="none" stroke="#c9d3e6" stroke-width="4" opacity=".85"/><circle cx="24" cy="31" r="3" fill="#10234d"/><rect x="22.5" y="31" width="3" height="6" rx="1.5" fill="#10234d"/></svg>`,
  regalo: `<svg class="casilla__icono" viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="19" width="34" height="9" rx="2" fill="#e2414d"/><rect x="10" y="28" width="28" height="15" rx="2" fill="#c4202f"/><rect x="21" y="19" width="6" height="24" fill="#f2c14e"/><path d="M24 19c-3-7-12-8-12-3s9 3 12 3zm0 0c3-7 12-8 12-3s-9 3-12 3z" fill="#ffe6a3" stroke="#e0a52c" stroke-width="1.5"/></svg>`,
  preparando: `<svg class="casilla__icono" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4l4.7 12.6L42 18l-10.5 8.3L35 40l-11-7.6L13 40l3.5-13.7L6 18l13.3-1.4z" fill="#f2c14e"/></svg>`,
};

/* ------------------------------------------------------------------ */
/* Formato de fechas                                                  */
/* ------------------------------------------------------------------ */
const fmtFechaLarga = new Intl.DateTimeFormat(CONFIG.locale, {
  timeZone: CONFIG.zonaHoraria, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const fmtDiaMes = new Intl.DateTimeFormat(CONFIG.locale, { timeZone: CONFIG.zonaHoraria, weekday: 'long', day: 'numeric', month: 'long' });
const fmtCorto = new Intl.DateTimeFormat(CONFIG.locale, { timeZone: CONFIG.zonaHoraria, day: 'numeric', month: 'short' });

/* ------------------------------------------------------------------ */
/* Cuadrícula                                                         */
/* ------------------------------------------------------------------ */
const casillas = new Map(); // n -> button

function estadoDe(n, t) {
  if (!estaDisponible(n, t, CONFIG)) return 'bloqueada';
  if (!porDia.has(n)) return 'preparando';
  if (abiertos.has(n)) return 'revelada';
  return n === diaDeHoy(t, CONFIG) ? 'hoy' : 'disponible';
}

function construirCuadricula() {
  const ol = $('cuadricula');
  ol.textContent = '';
  for (let n = 1; n <= CONFIG.totalDias; n++) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'casilla';
    b.dataset.dia = n;
    li.appendChild(b);
    ol.appendChild(li);
    casillas.set(n, b);
  }
}

function pintarCasilla(n, t, { recien = false, forzar = false } = {}) {
  const b = casillas.get(n);
  const estado = estadoDe(n, t);
  if (b.dataset.estado === estado && !recien && !forzar) return;
  b.dataset.estado = estado;
  b.classList.toggle('recien', recien);
  const fecha = fmtCorto.format(instanteDesbloqueo(n, CONFIG));
  const puertas = '<span class="casilla__puerta casilla__puerta--izq"></span><span class="casilla__puerta casilla__puerta--der"></span>';
  const numero = `<span class="casilla__numero" aria-hidden="true">${n}</span>`;
  const d = porDia.get(n);

  if (estado === 'bloqueada') {
    b.innerHTML = `${numero}<span class="casilla__centro">${ICONOS.candado}<span class="casilla__texto">${CONFIG.textos.bloqueado}</span><span class="casilla__fecha">${fecha}</span></span>`;
    b.setAttribute('aria-label', `Día ${n}: bloqueado. Se revela el ${fmtDiaMes.format(instanteDesbloqueo(n, CONFIG))}.`);
    b.setAttribute('aria-disabled', 'true');
  } else if (estado === 'preparando') {
    b.innerHTML = `${numero}<span class="casilla__centro">${ICONOS.preparando}<span class="casilla__texto">Preparando la sorpresa…</span></span>`;
    b.setAttribute('aria-label', `Día ${n}: disponible en unos instantes.`);
    b.setAttribute('aria-disabled', 'true');
  } else if (estado === 'revelada') {
    const esHoy = n === diaDeHoy(t, CONFIG);
    b.innerHTML = `<img class="casilla__sticker" src="${d.imagen.webp || d.imagen.miniatura}" alt="" loading="lazy" decoding="async" width="480" height="440">${esHoy ? '<span class="casilla__hoy-tag">Hoy</span>' : ''}`;
    b.setAttribute('aria-label', `Día ${n}: ${d.frase} Abrir sticker.`);
    b.removeAttribute('aria-disabled');
  } else {
    const esHoy = estado === 'hoy';
    b.innerHTML = `${puertas}${numero}${esHoy ? '<span class="casilla__nuevo" aria-hidden="true">¡Nuevo!</span>' : ''}<span class="casilla__centro">${ICONOS.regalo}<span class="casilla__texto">${esHoy ? CONFIG.textos.hoy : CONFIG.textos.anterior}</span></span>`;
    b.setAttribute('aria-label', `Día ${n}: ${esHoy ? 'nueva sorpresa. Descubre el Nubis de hoy' : 'disponible. Descubre este Nubis'}.`);
    b.removeAttribute('aria-disabled');
  }
}

function pintarTodo(t) {
  for (let n = 1; n <= CONFIG.totalDias; n++) pintarCasilla(n, t, { forzar: true });
  actualizarProgreso(t);
  const fin = diasDisponibles(t, CONFIG) >= CONFIG.totalDias;
  $('cierre').hidden = !fin;
  if (fin && datos.cierre) {
    $('cierre-titulo').textContent = datos.cierre.titulo;
    textoConCursiva($('cierre-mensaje'), datos.cierre.mensaje);
  }
}

function actualizarProgreso(t) {
  const disp = diasDisponibles(t, CONFIG);
  const desc = [...abiertos].filter((n) => n <= disp).length;
  $('num-disponibles').textContent = disp;
  $('num-descubiertos').textContent = desc;
  $('barra-disponibles').style.width = `${(disp / CONFIG.totalDias) * 100}%`;
  $('barra-descubiertos').style.width = `${(desc / CONFIG.totalDias) * 100}%`;
  const barra = $('barra');
  barra.setAttribute('aria-valuenow', disp);
  barra.setAttribute('aria-valuetext', `${disp} de ${CONFIG.totalDias} disponibles, ${desc} descubiertos`);
}

/* ------------------------------------------------------------------ */
/* Reloj, cuenta regresiva y cambio de día                             */
/* ------------------------------------------------------------------ */
let ultimoDisponibles = -1;

function tic() {
  const t = ahora();
  $('fecha-actual').textContent = fmtFechaLarga.format(t);

  const disp = diasDisponibles(t, CONFIG);
  if (disp !== ultimoDisponibles) {
    const huboCambio = ultimoDisponibles >= 0 && disp > ultimoDisponibles;
    ultimoDisponibles = disp;
    pintarTodo(t);
    if (huboCambio) {
      aviso(disp >= CONFIG.totalDias ? '¡Ya está disponible el último Nubis! ¡Feliz Nochebuena!' : `¡Ya está disponible el Nubis del día ${disp}!`);
      if (!porDia.has(disp)) cargarDatos().then(() => pintarTodo(ahora()));
    }
  }

  const prox = proximaRevelacion(t, CONFIG);
  const bloque = $('bloque-cuenta');
  if (!prox) { bloque.hidden = true; return; }
  bloque.hidden = false;
  $('cuenta-etiqueta').textContent = prox.dia === 1 ? 'El primer Nubis llega en' : `Nubis del día ${prox.dia} en`;
  const c = descomponer(prox.instante - t);
  $('cuenta-dias-bloque').hidden = c.dias === 0;
  $('cuenta-dias').textContent = c.dias;
  $('cuenta-horas').textContent = n2(c.horas);
  $('cuenta-minutos').textContent = n2(c.minutos);
  $('cuenta-segundos').textContent = n2(c.segundos);
}

/* ------------------------------------------------------------------ */
/* Aviso flotante                                                     */
/* ------------------------------------------------------------------ */
let temporizadorAviso;
function aviso(texto) {
  const el = $('aviso');
  el.textContent = texto;
  el.classList.add('visible');
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => el.classList.remove('visible'), 4200);
}

function avisarBloqueado(n) {
  aviso(`El Nubis del día ${n} se revelará el ${fmtDiaMes.format(instanteDesbloqueo(n, CONFIG))}. ¡Vuelve ese día!`);
}

/* ------------------------------------------------------------------ */
/* Modal                                                              */
/* ------------------------------------------------------------------ */
const modal = $('modal');
let diaModal = null;
let origenFoco = null;

function actualizarURL(n) {
  const url = new URL(location.href);
  if (n) url.searchParams.set('dia', n2(n)); else url.searchParams.delete('dia');
  try { history.replaceState(null, '', url); } catch { /* WebView o visor restringido */ }
}

function precargar(src) {
  return new Promise((res) => {
    const img = new Image();
    const fin = () => res();
    img.onload = () => (img.decode ? img.decode().then(fin, fin) : fin());
    img.onerror = fin;
    img.src = src;
    setTimeout(fin, 2500);
  });
}

function rellenarModal(n, t) {
  const d = porDia.get(n);
  diaModal = n;
  $('modal-webp').srcset = d.imagen.webp;
  const img = $('modal-img');
  img.src = d.imagen.png;
  img.alt = d.alt || `Sticker de Nubis del día ${n}: ${d.frase}`;
  img.onclick = () => window.open(d.imagen.png, '_blank', 'noopener');
  img.style.cursor = 'zoom-in';
  img.title = 'Ver en alta resolución';
  $('modal-dia').textContent = `Día ${n} · ${fmtDiaMes.format(instanteDesbloqueo(n, CONFIG))}`;
  $('modal-frase').textContent = d.frase;
  textoConCursiva($('modal-reflexion'), d.reflexion || '');
  textoConCursiva($('modal-actividad'), d.actividad || '');
  $('modal-actividad').hidden = !d.actividad;

  const desc = $('btn-descargar');
  desc.href = d.imagen.png;
  desc.download = nombreDescarga(n);
  $('btn-whatsapp').href = enlaceWhatsApp(d);
  $('btn-compartir').hidden = !puedeCompartir();

  // Video opcional (MP4). Nunca se reproduce con sonido automáticamente.
  const video = $('modal-video');
  video.pause();
  video.hidden = true;
  video.muted = true;
  video.removeAttribute('src');
  img.hidden = false;
  $('video-controles').hidden = !d.video;
  $('btn-video').textContent = 'Ver animación';
  $('btn-audio').hidden = true;

  $('btn-anterior').disabled = n <= 1;
  $('btn-siguiente').disabled = n >= CONFIG.totalDias || !estaDisponible(n + 1, t, CONFIG) || !porDia.has(n + 1);
}

async function abrirModal(n, { animar = false, boton = null, origen = 'calendario' } = {}) {
  const t = ahora();
  if (!estaDisponible(n, t, CONFIG)) { avisarBloqueado(n); return; }
  const d = porDia.get(n);
  if (!d) { aviso('Estamos preparando esta sorpresa. Vuelve a intentarlo en unos minutos.'); return; }

  origenFoco = boton || casillas.get(n);
  const carga = precargar(d.imagen.webp);
  if (animar && boton) await Promise.all([abrirCasilla(boton), carga]);
  else await carga;

  rellenarModal(n, t);
  modal.classList.toggle('revelando', animar);
  modal.classList.toggle('celebracion', animar && n === CONFIG.totalDias);
  if (!modal.open) modal.showModal();
  $('modal-cerrar').focus({ preventScroll: true });
  actualizarURL(n);
  if (animar && n === CONFIG.totalDias) lluviaDorada();

  const nuevo = !abiertos.has(n);
  registrar('abrir-sticker', { dia: n2(n), origen, primera_vez: nuevo });
  abiertos.add(n);
  guardarAbiertos();
  if (boton) limpiarCasilla(boton);
  pintarCasilla(n, t, { recien: nuevo });
  actualizarProgreso(t);
}

function cerrarModal() {
  if (modal.open) modal.close();
}

modal.addEventListener('close', () => {
  $('modal-video').pause();
  modal.classList.remove('revelando', 'celebracion');
  actualizarURL(null);
  diaModal = null;
  if (origenFoco && document.contains(origenFoco)) origenFoco.focus({ preventScroll: false });
});
modal.addEventListener('click', (e) => { if (e.target === modal) cerrarModal(); }); // clic en el fondo
$('modal-cerrar').addEventListener('click', cerrarModal);

function navegar(delta) {
  if (diaModal == null) return;
  const n = diaModal + delta;
  if (n < 1 || n > CONFIG.totalDias) return;
  const t = ahora();
  if (!estaDisponible(n, t, CONFIG) || !porDia.has(n)) { avisarBloqueado(n); return; }
  const animar = !abiertos.has(n) && !reduceMovimiento();
  origenFoco = casillas.get(n);
  rellenarModal(n, t);
  modal.classList.remove('revelando');
  void modal.offsetWidth;
  modal.classList.toggle('revelando', animar);
  actualizarURL(n);
  registrar('abrir-sticker', { dia: n2(n), origen: 'navegacion', primera_vez: !abiertos.has(n) });
  if (!abiertos.has(n)) { abiertos.add(n); guardarAbiertos(); pintarCasilla(n, t, { recien: true }); actualizarProgreso(t); }
}
$('btn-whatsapp').addEventListener('click', () => registrar('whatsapp', { dia: n2(diaModal) }));
$('btn-anterior').addEventListener('click', () => navegar(-1));
$('btn-siguiente').addEventListener('click', () => navegar(1));
modal.addEventListener('keydown', (e) => {
  if (e.target.closest('button, a, video')) return;
  if (e.key === 'ArrowLeft') navegar(-1);
  if (e.key === 'ArrowRight') navegar(1);
});

$('btn-compartir').addEventListener('click', async () => {
  registrar('compartir', { dia: n2(diaModal) });
  const d = porDia.get(diaModal);
  if (!d) return;
  const r = await compartir(d, d.imagen.png);
  if (r === 'error') aviso('No se pudo compartir. Prueba con «Copiar enlace».');
});
$('btn-copiar').addEventListener('click', async () => {
  registrar('copiar-enlace', { dia: n2(diaModal) });
  const ok = await copiarEnlace(diaModal);
  aviso(ok ? 'Enlace copiado. ¡Compártelo con quien quieras!' : `Copia este enlace: ${enlaceDia(diaModal)}`);
});
$('btn-descargar').addEventListener('click', (e) => {
  registrar('descargar', { dia: n2(diaModal) });
  const d = porDia.get(diaModal);
  if (d && descargarConApp(diaModal, d.imagen.png)) e.preventDefault();
});
$('btn-video').addEventListener('click', () => {
  const d = porDia.get(diaModal);
  const video = $('modal-video');
  const img = $('modal-img');
  if (video.hidden) {
    video.src = d.video;
    video.poster = d.imagen.webp;
    video.muted = true;
    video.hidden = false;
    img.hidden = true;
    $('btn-audio').hidden = false;
    $('btn-audio').textContent = 'Activar sonido';
    $('btn-audio').setAttribute('aria-pressed', 'false');
    $('btn-video').textContent = 'Ver sticker';
    video.play().catch(() => {});
  } else {
    video.pause();
    video.hidden = true;
    img.hidden = false;
    $('btn-audio').hidden = true;
    $('btn-video').textContent = 'Ver animación';
  }
});
$('btn-audio').addEventListener('click', () => {
  const video = $('modal-video');
  video.muted = !video.muted;
  $('btn-audio').textContent = video.muted ? 'Activar sonido' : 'Silenciar';
  $('btn-audio').setAttribute('aria-pressed', String(!video.muted));
  if (!video.muted) video.play().catch(() => {});
});
$('modal-video').addEventListener('error', () => {
  // Si el MP4 no existe, se vuelve al sticker original sin mensajes de error.
  $('modal-video').hidden = true;
  $('modal-img').hidden = false;
  $('video-controles').hidden = true;
});

/* ------------------------------------------------------------------ */
/* Interacción con la cuadrícula                                       */
/* ------------------------------------------------------------------ */
let ocupado = false;
$('cuadricula').addEventListener('click', async (e) => {
  const b = e.target.closest('.casilla');
  if (!b || ocupado) return;
  const n = Number(b.dataset.dia);
  const estado = b.dataset.estado;
  if (estado === 'bloqueada') { negar(b); avisarBloqueado(n); return; }
  if (estado === 'preparando') { aviso('Estamos publicando el Nubis de hoy. Estará listo en unos minutos.'); return; }
  ocupado = true;
  try { await abrirModal(n, { animar: estado !== 'revelada', boton: b }); }
  finally { ocupado = false; }
});

// Navegación con flechas dentro de la cuadrícula
$('cuadricula').addEventListener('keydown', (e) => {
  const b = e.target.closest('.casilla');
  if (!b) return;
  const cols = getComputedStyle($('cuadricula')).gridTemplateColumns.split(' ').length;
  const mapa = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, Home: -99, End: 99 };
  if (!(e.key in mapa)) return;
  e.preventDefault();
  const destino = Math.min(CONFIG.totalDias, Math.max(1, Number(b.dataset.dia) + mapa[e.key]));
  casillas.get(destino).focus();
});

/* ------------------------------------------------------------------ */
/* Inicio                                                             */
/* ------------------------------------------------------------------ */
async function iniciar() {
  if (params.get('app') === '1') document.documentElement.classList.add('modo-app');
  configurarSimulacion();
  cargarAbiertos();
  crearLuces();
  construirCuadricula();
  await cargarDatos();
  tic();
  setInterval(tic, CONFIG.intervaloReloj);

  // Al volver a la pestaña (o al reactivar el teléfono) se recalcula todo.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tic(); });
  addEventListener('pageshow', () => tic());

  // Modo publicación diaria: si hay un día desbloqueado sin datos, reintentar.
  setInterval(async () => {
    const disp = diasDisponibles(ahora(), CONFIG);
    for (let n = 1; n <= disp; n++) if (!porDia.has(n)) { await cargarDatos(); pintarTodo(ahora()); break; }
  }, CONFIG.reintentoDatos);

  // Enlace directo ?dia=NN
  const pedido = parsearDia(params.get('dia') || '', CONFIG.totalDias);
  if (pedido) {
    const b = casillas.get(pedido);
    if (estaDisponible(pedido, ahora(), CONFIG)) {
      b.scrollIntoView({ block: 'center', behavior: 'instant' });
      await abrirModal(pedido, { animar: !abiertos.has(pedido), boton: b, origen: 'enlace' });
    } else {
      actualizarURL(null);
      b.scrollIntoView({ block: 'center', behavior: 'instant' });
      negar(b);
      b.focus({ preventScroll: true });
      avisarBloqueado(pedido);
    }
  }
}

iniciar();

// Exposición mínima para depuración local (no afecta la lógica de desbloqueo).
if (esHostDesarrollo) window.__nubis = { ahora, diasDisponibles: () => diasDisponibles(ahora(), CONFIG), abiertos };

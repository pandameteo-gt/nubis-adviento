/**
 * Lógica de fechas pura (sin DOM) — se usa en el navegador y en las pruebas de Node.
 * Toda comparación se hace con la fecha civil de la zona horaria configurada
 * (America/Guatemala), nunca con la hora local del visitante.
 */

const cacheFormatos = new Map();
function formateador(zona) {
  if (!cacheFormatos.has(zona)) {
    cacheFormatos.set(zona, new Intl.DateTimeFormat('en-US', {
      timeZone: zona, year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
    }));
  }
  return cacheFormatos.get(zona);
}

/** Partes de fecha/hora civiles de `instante` en `zona`. */
export function partesEnZona(instante, zona) {
  const p = {};
  for (const { type, value } of formateador(zona).formatToParts(new Date(instante))) {
    if (type !== 'literal') p[type] = Number(value);
  }
  if (p.hour === 24) p.hour = 0; // algunos motores antiguos
  return { anio: p.year, mes: p.month, dia: p.day, hora: p.hour, minuto: p.minute, segundo: p.second };
}

/** Diferencia (ms) entre la hora civil en `zona` y UTC para un instante. */
function desfase(instante, zona) {
  const p = partesEnZona(instante, zona);
  const comoUTC = Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
  return comoUTC - Math.floor(instante / 1000) * 1000;
}

/** Instante (ms UTC) que corresponde a una hora civil en `zona`. */
export function instanteDesdeZona(anio, mes, dia, hora, minuto, segundo, zona) {
  const ingenuo = Date.UTC(anio, mes - 1, dia, hora, minuto, segundo);
  let t = ingenuo - desfase(ingenuo, zona);
  t = ingenuo - desfase(t, zona); // segunda pasada por si hubiera horario de verano
  return t;
}

/** Compara dos fechas civiles {anio, mes, dia}. */
function comparar(a, b) {
  return (a.anio - b.anio) || (a.mes - b.mes) || (a.dia - b.dia);
}

/**
 * Número de días disponibles (0..total) para un instante dado.
 * Antes del inicio: 0. Durante: el día del mes. Después del último día: total
 * (no se reinicia en enero ni en años posteriores).
 */
export function diasDisponibles(instante, cfg) {
  const hoy = partesEnZona(instante, cfg.zonaHoraria);
  const inicio = { anio: cfg.anio, mes: cfg.mes, dia: cfg.diaInicio };
  const fin = { anio: cfg.anio, mes: cfg.mes, dia: cfg.diaInicio + cfg.totalDias - 1 };
  if (comparar(hoy, inicio) < 0) return 0;
  if (comparar(hoy, fin) >= 0) return cfg.totalDias;
  return hoy.dia - cfg.diaInicio + 1;
}

/** ¿Está desbloqueado el día `n` (1..total)? */
export function estaDisponible(n, instante, cfg) {
  return Number.isInteger(n) && n >= 1 && n <= cfg.totalDias && n <= diasDisponibles(instante, cfg);
}

/** Día del calendario que corresponde a "hoy" (o null fuera del rango). */
export function diaDeHoy(instante, cfg) {
  const hoy = partesEnZona(instante, cfg.zonaHoraria);
  if (hoy.anio !== cfg.anio || hoy.mes !== cfg.mes) return null;
  const n = hoy.dia - cfg.diaInicio + 1;
  return n >= 1 && n <= cfg.totalDias ? n : null;
}

/** Instante de desbloqueo (00:00 en la zona) del día `n`. */
export function instanteDesbloqueo(n, cfg) {
  return instanteDesdeZona(cfg.anio, cfg.mes, cfg.diaInicio + n - 1, 0, 0, 0, cfg.zonaHoraria);
}

/** Próxima revelación: { dia, instante } o null si ya están todas. */
export function proximaRevelacion(instante, cfg) {
  const n = diasDisponibles(instante, cfg);
  if (n >= cfg.totalDias) return null;
  return { dia: n + 1, instante: instanteDesbloqueo(n + 1, cfg) };
}

/** Descompone ms en {dias, horas, minutos, segundos}. */
export function descomponer(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { dias: Math.floor(s / 86400), horas: Math.floor(s / 3600) % 24, minutos: Math.floor(s / 60) % 60, segundos: s % 60 };
}

/** Normaliza el parámetro ?dia= ("01", "7", "24") → número o null. */
export function parsearDia(valor, total = 24) {
  if (typeof valor !== 'string' || !/^\d{1,2}$/.test(valor.trim())) return null;
  const n = Number(valor);
  return n >= 1 && n <= total ? n : null;
}

/** Clave de fecha civil "AAAA-MM-DD" en la zona (útil para invalidar caché). */
export function claveFecha(instante, zona) {
  const p = partesEnZona(instante, zona);
  return `${p.anio}-${String(p.mes).padStart(2, '0')}-${String(p.dia).padStart(2, '0')}`;
}

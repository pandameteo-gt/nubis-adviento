/**
 * Configuración central del Calendario de Adviento de Nubis.
 * Para una nueva edición basta con cambiar `anio` (y los stickers/JSON).
 */
export const CONFIG = Object.freeze({
  anio: 2026,
  mes: 12,               // diciembre (1-12)
  diaInicio: 1,          // primer día del calendario
  totalDias: 24,
  zonaHoraria: 'America/Guatemala',
  locale: 'es-GT',

  datos: 'data/adviento.json',
  claveAlmacenamiento: 'nubis-adviento-2026-abiertos',

  // Cada cuántos ms se comprueba si cambió el día (además del reloj de 1 s).
  intervaloReloj: 1000,
  // En modo publicación diaria: si el día ya se desbloqueó pero el despliegue
  // aún no publicó su sticker, reintentar la carga del JSON cada X ms.
  reintentoDatos: 60000,

  // Modo de simulación de fechas: SOLO funciona en estos hosts locales.
  // El workflow de despliegue además lo pone en `false`.
  simulacionHabilitada: true,
  hostsDesarrollo: ['localhost', '127.0.0.1', '[::1]', ''],

  textos: {
    hoy: 'Descubre el Nubis de hoy',
    anterior: 'Descubre este Nubis',
    bloqueado: 'Se revela pronto',
  },
});

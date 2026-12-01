// Pruebas unitarias de la lógica de fechas: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/config.js';
import {
  diasDisponibles, estaDisponible, diaDeHoy, proximaRevelacion, instanteDesbloqueo,
  instanteDesdeZona, parsearDia, partesEnZona,
} from '../js/dates.js';

// Instante a partir de hora de Guatemala (UTC-6 fijo, sin horario de verano)
const gt = (a, m, d, h = 0, mi = 0, s = 0) => Date.UTC(a, m - 1, d, h + 6, mi, s);

test('instanteDesdeZona coincide con UTC-6', () => {
  assert.equal(instanteDesdeZona(2026, 12, 1, 0, 0, 0, 'America/Guatemala'), Date.parse('2026-12-01T06:00:00Z'));
  assert.equal(instanteDesbloqueo(24, CONFIG), Date.parse('2026-12-24T06:00:00Z'));
});

const casos = [
  ['30 nov 2026 23:59:59', gt(2026, 11, 30, 23, 59, 59), 0],
  ['1 dic 2026 00:00:00', gt(2026, 12, 1), 1],
  ['1 dic 2026 12:00', gt(2026, 12, 1, 12), 1],
  ['2 dic 2026', gt(2026, 12, 2, 9), 2],
  ['12 dic 2026', gt(2026, 12, 12, 18), 12],
  ['23 dic 2026 23:59:59', gt(2026, 12, 23, 23, 59, 59), 23],
  ['24 dic 2026', gt(2026, 12, 24), 24],
  ['25 dic 2026', gt(2026, 12, 25, 10), 24],
  ['31 dic 2026', gt(2026, 12, 31, 23), 24],
  ['1 ene 2027', gt(2027, 1, 1, 0, 30), 24],
  ['15 jun 2027', gt(2027, 6, 15), 24],
  ['1 dic 2027 (no se reinicia)', gt(2027, 12, 1), 24],
  ['1 dic 2025 (año anterior)', gt(2025, 12, 1), 0],
  ['24 dic 2025 (año anterior)', gt(2025, 12, 24), 0],
];
for (const [nombre, t, esperado] of casos) {
  test(`días disponibles: ${nombre} → ${esperado}`, () => assert.equal(diasDisponibles(t, CONFIG), esperado));
}

test('cambio de día a medianoche en Guatemala', () => {
  assert.equal(diasDisponibles(gt(2026, 12, 7, 23, 59, 59), CONFIG), 7);
  assert.equal(diasDisponibles(gt(2026, 12, 8, 0, 0, 0), CONFIG), 8);
  assert.equal(diasDisponibles(gt(2026, 12, 8, 0, 0, 0) - 1, CONFIG), 7);
});

test('visitantes en otras zonas horarias: sólo cuenta la hora de Guatemala', () => {
  // 1 dic 2026 01:00 en Madrid (UTC+1) = 30 nov 18:00 en Guatemala → nada disponible
  const madrid = Date.parse('2026-12-01T00:00:00Z');
  assert.equal(diasDisponibles(madrid, CONFIG), 0);
  // 1 dic 2026 23:00 en Los Ángeles (UTC-8) = 2 dic 01:00 en Guatemala → 2 días
  const la = Date.parse('2026-12-02T07:00:00Z');
  assert.equal(diasDisponibles(la, CONFIG), 2);
  // 2 dic 2026 08:00 en Tokio (UTC+9) = 1 dic 17:00 en Guatemala → 1 día
  const tokio = Date.parse('2026-12-01T23:00:00Z');
  assert.equal(diasDisponibles(tokio, CONFIG), 1);
});

test('estaDisponible rechaza días futuros y valores inválidos', () => {
  const t = gt(2026, 12, 5, 12);
  assert.ok(estaDisponible(5, t, CONFIG));
  assert.ok(!estaDisponible(6, t, CONFIG));
  for (const v of [0, 25, -1, 1.5, NaN, '3']) assert.ok(!estaDisponible(v, t, CONFIG));
});

test('diaDeHoy y próxima revelación', () => {
  assert.equal(diaDeHoy(gt(2026, 11, 30, 12), CONFIG), null);
  assert.equal(diaDeHoy(gt(2026, 12, 9, 12), CONFIG), 9);
  assert.equal(diaDeHoy(gt(2026, 12, 25, 12), CONFIG), null);
  assert.deepEqual(proximaRevelacion(gt(2026, 11, 20), CONFIG), { dia: 1, instante: gt(2026, 12, 1) });
  assert.deepEqual(proximaRevelacion(gt(2026, 12, 12, 10), CONFIG), { dia: 13, instante: gt(2026, 12, 13) });
  assert.equal(proximaRevelacion(gt(2026, 12, 24, 1), CONFIG), null);
});

test('parsearDia', () => {
  assert.equal(parsearDia('01'), 1);
  assert.equal(parsearDia('7'), 7);
  assert.equal(parsearDia('24'), 24);
  for (const v of ['00', '25', 'abc', '', '1e1', '-3', '03x']) assert.equal(parsearDia(v), null);
});

test('partesEnZona', () => {
  assert.deepEqual(partesEnZona(Date.parse('2026-12-24T05:59:59Z'), 'America/Guatemala'),
    { anio: 2026, mes: 12, dia: 23, hora: 23, minuto: 59, segundo: 59 });
});

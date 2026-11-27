import { Feeding } from './feeding';
import { barLayout, dayStats, itemText, recentOfDay, shift, week } from './stats';

const teti = (id: string, date: string, start: string, end: string, laps?: number[]): Feeding =>
  ({ id, date, type: 'teti', start, end, laps: laps ?? null });
const ml = (id: string, date: string, start: string, n: number, type: 'formula' | 'extraida' = 'formula'): Feeding =>
  ({ id, date, type, start, ml: n });

const DATA: Feeding[] = [
  teti('t1', '2026-11-27', '02:00', '02:30', [900, 900]),
  ml('f1', '2026-11-27', '05:00', 90),
  teti('t2', '2026-11-27', '08:00', '08:20'),
  ml('e1', '2026-11-27', '11:00', 60, 'extraida'),
  ml('f2', '2026-11-27', '14:00', 120),
  ml('f0', '2026-11-26', '23:00', 80),
];

describe('fechas', () => {
  it('shift mueve días cruzando meses y años', () => {
    expect(shift('2026-11-30', 1)).toBe('2026-12-01');
    expect(shift('2027-01-01', -1)).toBe('2026-12-31');
  });
});

describe('listas del Resumen', () => {
  it('las últimas 4 del día elegido, de la más nueva a la más vieja', () => {
    expect(recentOfDay(DATA, '2026-11-27').map(r => r.id)).toEqual(['f2', 'e1', 't2', 'f1']);
    expect(recentOfDay(DATA, '2026-11-26').map(r => r.id)).toEqual(['f0']);
    expect(recentOfDay(DATA, '2026-11-25')).toEqual([]);
  });

  it('el texto de cada fila', () => {
    expect(itemText(DATA[0])).toEqual({ main: 'Teti · 30 min', sub: '02:00 a 02:30 · 15 + 15 min' });
    expect(itemText(DATA[2])).toEqual({ main: 'Teti · 20 min', sub: '08:00 a 08:20' });
    expect(itemText(DATA[1])).toEqual({ main: 'Fórmula · 90 ml', sub: 'desde 05:00' });
    expect(itemText(DATA[3])).toEqual({ main: 'Leche extraída · 60 ml', sub: 'desde 11:00' });
  });
});

describe('métricas del día', () => {
  it('cuenta cada tipo, suma minutos de teti y ml, y promedia el tiempo entre tomas', () => {
    expect(dayStats(DATA, '2026-11-27')).toEqual({
      teti: 2, formula: 2, extraida: 1,
      min: 50,            // 30 + 20
      ml: 210,            // 90 + 120
      mlEx: 60,
      gap: 180,           // de 02:00 a 14:00 = 720 min en 4 intervalos
    });
  });

  it('con una sola toma no hay promedio entre tomas', () => {
    expect(dayStats(DATA, '2026-11-26').gap).toBeNull();
  });
});

describe('gráficos de 7 días', () => {
  it('arma los 7 días que terminan en la fecha elegida', () => {
    const w = week(DATA, '2026-11-27');
    expect(w.days[0]).toBe('2026-11-21');
    expect(w.days[6]).toBe('2026-11-27');
    expect(w.stats[6].formula).toBe(2);
    expect(w.stats[5].formula).toBe(1);
  });

  it('las barras se escalan a la más alta y no dibuja barras vacías', () => {
    const L = barLayout(['a', 'b', 'c'], [[2, 0, 4], [2, 0, 0]], ['#f00', '#00f'], ' ml');
    expect(L.rects.length).toBe(3);                         // a: 2 tramos, b: nada, c: 1 tramo
    const c = L.rects[2];
    expect(Math.round(c.h)).toBe(150 - 22 - 16);            // c (total 4) usa todo el alto
    expect(L.texts.filter(t => t.text.endsWith(' ml')).map(t => t.text)).toEqual(['4 ml', '4 ml']);
  });

  it('deja 2 px entre tramos apilados y arma el detalle de cada barra', () => {
    const L = barLayout(['vie'], [[1], [1]], ['#f00', '#00f'], '', ['Teti', 'Fórmula']);
    const [abajo, arriba] = L.rects;
    expect(Math.round(abajo.h - arriba.h)).toBe(2);          // el de arriba es 2 px más bajo
    expect(arriba.title).toBe('vie · Fórmula: 1');
  });
});

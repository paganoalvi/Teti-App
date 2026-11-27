import { Weight } from './api.service';
import { lineLayout, weightRows } from './weights';

const W: Weight[] = [
  { id: 'a', date: '2026-11-20', time: '12:00', grams: 3200 },
  { id: 'c', date: '2026-11-27', time: '09:30', grams: 3456 },
  { id: 'b', date: '2026-11-24', time: '10:00', grams: 3400 },
];

describe('lista de pesos', () => {
  it('ordena de más nuevo a más viejo y muestra la diferencia con el anterior', () => {
    const rows = weightRows(W);
    expect(rows.map(r => r.w.id)).toEqual(['c', 'b', 'a']);
    expect(rows.map(r => r.kg)).toEqual(['3,456', '3,400', '3,200']);
    expect(rows.map(r => r.delta)).toEqual([' · +56 g', ' · +200 g', '']);
  });

  it('una baja se muestra con signo menos', () => {
    const rows = weightRows([...W, { id: 'd', date: '2026-11-28', time: '09:00', grams: 3436 }], 1);
    expect(rows).toHaveLength(1);
    expect(rows[0].delta).toBe(' · −20 g');
  });
});

describe('gráfico de peso', () => {
  it('sin pesos no hay gráfico', () => {
    expect(lineLayout([])).toBeNull();
  });

  it('un solo peso queda centrado, con su valor arriba', () => {
    const L = lineLayout([W[0]])!;
    expect(L.dots).toHaveLength(1);
    expect(L.dots[0].cx).toBe((38 + 320 - 20) / 2);
    expect(L.vals).toEqual([expect.objectContaining({ text: '3,200', anchor: 'middle' })]);
  });

  it('con varios pesos: primero a la izquierda, último a la derecha, guías con coma', () => {
    const L = lineLayout(W)!;
    expect(L.dots[0].cx).toBe(38);
    expect(L.dots[2].cx).toBe(300);
    expect(L.xLabels.map(x => x.text)).toEqual(['20/11', '23/11', '27/11']);
    expect(L.grid.every(g => /^\d+(,\d+)?$/.test(g.label))).toBe(true);
    expect(L.vals.map(v => v.text)).toEqual(['3,200', '3,456']);
  });
});

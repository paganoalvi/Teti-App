import { buildWeight, kg3 } from './weight-form';

const NOW = new Date(2026, 10, 27, 9, 30);   // 27/11/2026 09:30
const ok = (kg: string, manual = false, date = '') => buildWeight({ kg, manual, date }, NOW);

describe('formulario de peso', () => {
  it('acepta coma o punto y guarda gramos enteros, con la fecha y hora de ahora', () => {
    expect(ok('3,456')).toEqual({ ok: true, weight: { date: '2026-11-27', time: '09:30', grams: 3456 } });
    expect(ok('3.456')).toEqual({ ok: true, weight: { date: '2026-11-27', time: '09:30', grams: 3456 } });
    expect(ok('4')).toEqual({ ok: true, weight: { date: '2026-11-27', time: '09:30', grams: 4000 } });
  });

  it('"Fue en otro momento" usa la fecha escrita y las 12:00 para ordenar', () => {
    expect(ok('3,2', true, '2026-11-20')).toEqual({ ok: true, weight: { date: '2026-11-20', time: '12:00', grams: 3200 } });
  });

  it('rechaza pesos fuera de rango, más de 3 decimales, fechas vacías o futuras', () => {
    expect(ok('0,2')).toEqual({ ok: false, error: 'Ingresá un peso entre 0,300 y 30 kg.' });
    expect(ok('31')).toEqual({ ok: false, error: 'Ingresá un peso entre 0,300 y 30 kg.' });
    expect(ok('')).toEqual({ ok: false, error: 'Ingresá un peso entre 0,300 y 30 kg.' });
    expect(ok('3,4567')).toEqual({ ok: false, error: 'Usá hasta 3 decimales (por ejemplo 3,456).' });
    expect(ok('3,4', true, '')).toEqual({ ok: false, error: 'Completá la fecha.' });
    expect(ok('3,4', true, '2026-11-28')).toEqual({ ok: false, error: 'La fecha no puede ser futura.' });
  });

  it('al editar conserva la hora original', () => {
    const r = buildWeight({ kg: '3,5', manual: false, date: '2026-11-25' }, NOW, { id: 'p', date: '2026-11-25', time: '18:40', grams: 3400 });
    expect(r).toEqual({ ok: true, weight: { date: '2026-11-25', time: '18:40', grams: 3500 } });
  });

  it('muestra los kg con 3 decimales y coma', () => {
    expect(kg3(3456)).toBe('3,456');
    expect(kg3(4000)).toBe('4,000');
  });
});

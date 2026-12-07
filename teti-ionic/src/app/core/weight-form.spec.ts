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

  // Solo el primer error (campo + texto), que es al que se lleva el foco.
  const first = (kg: string, manual = false, date = '') => {
    const r = buildWeight({ kg, manual, date }, NOW);
    return r.ok ? 'ok' : [r.field, r.error];
  };

  it('peso vacío, fuera de rango o que no es un número', () => {
    for (const kg of ['', '  ', '0,2', '0,299', '31', '30,001', 'abc', '3,4abc', '3,4,5', '-3']) {
      expect(first(kg)).toEqual(['kg', 'Ingresá un peso entre 0,300 y 30 kg']);
    }
    expect(first('0,300')).toBe('ok');
    expect(first('30')).toBe('ok');
  });

  it('más de 3 decimales', () => {
    expect(first('3,4567')).toEqual(['kg', 'Usá hasta 3 decimales (por ejemplo 3,456)']);
    expect(first('3.4567')).toEqual(['kg', 'Usá hasta 3 decimales (por ejemplo 3,456)']);
  });

  it('fecha vacía o futura en "Fue en otro momento"', () => {
    expect(first('3,4', true, '')).toEqual(['date', 'Completá la fecha']);
    expect(first('3,4', true, '2026-11-28')).toEqual(['date', 'La fecha no puede ser futura']);
  });

  it('con peso y fecha mal, marca los dos y el primero es el peso (está arriba)', () => {
    expect(buildWeight({ kg: '', manual: true, date: '' }, NOW)).toEqual({
      ok: false, field: 'kg', error: 'Ingresá un peso entre 0,300 y 30 kg',
      errors: [
        { field: 'kg', error: 'Ingresá un peso entre 0,300 y 30 kg' },
        { field: 'date', error: 'Completá la fecha' },
      ],
    });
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

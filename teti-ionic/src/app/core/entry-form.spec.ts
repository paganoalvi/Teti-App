import { EntryInput, addMin, buildEntry, fieldsFrom } from './entry-form';

const NOW = new Date(2026, 10, 27, 14, 35);   // 27/11/2026 14:35
const base: EntryInput = { kind: 'teti', manual: true, date: '2026-11-26', start: '09:10', m1: '', m2: '', ml: '' };

describe('formulario de carga', () => {
  it('teti a mano con una sola vuelta', () => {
    const r = buildEntry({ ...base, m1: '12' }, NOW);
    expect(r).toEqual({ ok: true, feeding: { date: '2026-11-26', type: 'teti', start: '09:10', end: '09:22', ml: null, laps: [720] } });
  });

  it('teti a mano con dos vueltas suma las dos para la hora de fin', () => {
    const r = buildEntry({ ...base, m1: '10', m2: '15' }, NOW);
    expect(r.ok && r.feeding.end).toBe('09:35');
    expect(r.ok && r.feeding.laps).toEqual([600, 900]);
  });

  it('teti que termina pasada la medianoche', () => {
    const r = buildEntry({ ...base, start: '23:50', m1: '25', m2: '15' }, NOW);
    expect(r.ok && r.feeding.end).toBe('00:30');
  });

  it('fórmula "Registrar ahora" usa la fecha y hora del toque, no las del formulario', () => {
    const r = buildEntry({ ...base, kind: 'formula', manual: false, ml: '90' }, NOW);
    expect(r).toEqual({ ok: true, feeding: { date: '2026-11-27', type: 'formula', start: '14:35', end: null, ml: 90, laps: null } });
  });

  it('fórmula "Fue en otro momento" usa la fecha y hora escritas', () => {
    const r = buildEntry({ ...base, kind: 'formula', manual: true, ml: '120' }, NOW);
    expect(r.ok && [r.feeding.date, r.feeding.start]).toEqual(['2026-11-26', '09:10']);
  });

  it('leche extraída se guarda en ml con su propio tipo', () => {
    const r = buildEntry({ ...base, kind: 'extraida', manual: false, ml: '60' }, NOW);
    expect(r.ok && [r.feeding.type, r.feeding.ml]).toEqual(['extraida', 60]);
  });

  it('avisa lo que falta o está mal', () => {
    expect(buildEntry({ ...base, m1: '' }, NOW)).toEqual({ ok: false, error: 'La vuelta 1 tiene que ser de 1 a 180 minutos.' });
    expect(buildEntry({ ...base, m1: '10', m2: '200' }, NOW).ok).toBe(false);
    expect(buildEntry({ ...base, kind: 'formula', manual: false, ml: '0' }, NOW).ok).toBe(false);
    expect(buildEntry({ ...base, kind: 'formula', manual: false, ml: 'abc' }, NOW).ok).toBe(false);
    expect(buildEntry({ ...base, date: '', m1: '10' }, NOW))
      .toEqual({ ok: false, error: 'Completá la fecha y la hora de inicio.' });
  });

  it('addMin da la vuelta al reloj', () => {
    expect(addMin('23:59', 2)).toBe('00:01');
    expect(addMin('10:00', 0)).toBe('10:00');
  });
});

describe('editar: completar el formulario desde una toma', () => {
  it('teti con dos vueltas', () => {
    expect(fieldsFrom({ id: 'a', date: '2026-11-27', type: 'teti', start: '10:00', end: '10:25', laps: [600, 900] }))
      .toEqual({ choice: 'teti', extract: false, date: '2026-11-27', start: '10:00', m1: '10', m2: '15', ml: '' });
  });

  it('teti con 3 vueltas: la vuelta 2 suma el resto; sin vueltas usa inicio → fin', () => {
    expect(fieldsFrom({ id: 'a', date: '2026-11-27', type: 'teti', start: '10:00', end: '10:30', laps: [600, 600, 600] }).m2).toBe('20');
    expect(fieldsFrom({ id: 'a', date: '2026-11-27', type: 'teti', start: '10:00', end: '10:20' }).m1).toBe('20');
  });

  it('fórmula y leche extraída', () => {
    expect(fieldsFrom({ id: 'f', date: '2026-11-27', type: 'formula', start: '11:00', ml: 90 }))
      .toEqual({ choice: 'formula', extract: false, date: '2026-11-27', start: '11:00', m1: '', m2: '', ml: '90' });
    const e = fieldsFrom({ id: 'e', date: '2026-11-27', type: 'extraida', start: '12:00', ml: 60 });
    expect([e.choice, e.extract, e.ml]).toEqual(['teti', true, '60']);
  });
});

describe('tomas cargadas a mano que quedarían en el futuro', () => {
  const NOCHE = new Date(2026, 10, 28, 0, 35);   // 28/11 a las 00:35

  it('si es "de hoy" y la hora todavía no pasó, se guarda como de ayer y avisa', () => {
    const r = buildEntry({ ...base, date: '2026-11-28', start: '23:30', m1: '20' }, NOCHE);
    expect(r).toEqual({
      ok: true, note: 'Se guardó como de ayer: las 23:30 todavía no pasaron hoy.',
      feeding: { date: '2026-11-27', type: 'teti', start: '23:30', end: '23:50', ml: null, laps: [1200] },
    });
  });

  it('también con fórmula "Fue en otro momento"', () => {
    const r = buildEntry({ ...base, kind: 'formula', manual: true, date: '2026-11-28', start: '22:26', ml: '90' }, NOCHE);
    expect(r.ok && r.feeding.date).toBe('2026-11-27');
  });

  it('una hora que ya pasó hoy queda como está, sin aviso', () => {
    const r = buildEntry({ ...base, date: '2026-11-28', start: '00:10', m1: '15' }, NOCHE);
    expect(r.ok && [r.feeding.date, r.note]).toEqual(['2026-11-28', undefined]);
  });

  it('tolera 1 minuto de diferencia entre relojes', () => {
    expect(buildEntry({ ...base, date: '2026-11-28', start: '00:36', m1: '5' }, NOCHE).ok && true).toBe(true);
    const r = buildEntry({ ...base, date: '2026-11-28', start: '00:36', m1: '5' }, NOCHE);
    expect(r.ok && r.feeding.date).toBe('2026-11-28');
  });

  it('una fecha futura elegida a propósito se rechaza', () => {
    expect(buildEntry({ ...base, date: '2026-11-29', start: '10:00', m1: '10' }, NOCHE))
      .toEqual({ ok: false, error: 'La fecha no puede ser futura.' });
  });
});

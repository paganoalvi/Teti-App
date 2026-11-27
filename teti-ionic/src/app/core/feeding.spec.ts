/**
 * Pruebas del indicador "Última toma". Se corren con: npm test
 * Usamos fechas locales (new Date(año, mes-1, día, hora, min)) para que den igual
 * en cualquier zona horaria. Los meses en JavaScript empiezan en 0: 10 = noviembre.
 */
import { Feeding, durMin, heroState, lastFeeding, secs } from './feeding';

const at = (d: number, h: number, m: number) => new Date(2026, 10, d, h, m).getTime();
const teti = (id: string, date: string, start: string, end: string, laps?: number[]): Feeding =>
  ({ id, date, type: 'teti', start, end, laps: laps ?? null });
const formula = (id: string, date: string, start: string, ml: number): Feeding =>
  ({ id, date, type: 'formula', start, ml });

describe('heroState: indicador "Última toma"', () => {
  it('sin tomas muestra el guion y el aviso', () => {
    const h = heroState([], at(27, 10, 0));
    expect(h.empty).toBe(true);
    expect(h.time).toBe('—');
    expect(h.sub).toBe('Todavía no hay tomas cargadas');
    expect(h.tint).toBeNull();
  });

  it('dice "recién" en el primer minuto', () => {
    expect(heroState([formula('a', '2026-11-27', '10:00', 90)], at(27, 10, 0)).time).toBe('recién');
  });

  it('cuenta desde el INICIO de la toma, no desde el fin', () => {
    const h = heroState([teti('a', '2026-11-27', '10:00', '10:40')], at(27, 11, 0));
    expect(h.time).toBe('hace 1 h 0 min');
    expect(h.next).toBe('Próxima toma: 13:00');
  });

  it('cambia de color en los tramos de 1, 2 y 3 horas, y late desde las 3 h', () => {
    const list = [formula('a', '2026-11-27', '08:00', 90)];
    const tint = (h: number, m: number) => heroState(list, at(27, h, m));
    expect(tint(8, 30).tint!.from).toBe(0);     // 30 min: verde
    expect(tint(8, 59).tint!.from).toBe(0);     // 59 min: verde
    expect(tint(9, 0).tint!.from).toBe(60);     // 60 min: naranja
    expect(tint(9, 59).tint!.from).toBe(60);
    expect(tint(10, 0).tint!.from).toBe(120);   // 120 min: rojo
    expect(tint(10, 59).late).toBe(false);      // 179 min: rojo, todavía sin latido
    expect(tint(11, 0).late).toBe(true);        // 180 min: late
    expect(tint(11, 0).next).toBe('Toca desde las 11:00');
  });

  it('una toma que cruzó la medianoche sigue contando bien', () => {
    const h = heroState([teti('a', '2026-11-26', '23:50', '00:20', [900, 900])], at(27, 0, 30));
    expect(h.time).toBe('hace 40 min');
    expect(h.next).toBe('Próxima toma: 02:50');
    expect(h.sub).toBe('Teti · 30 min · 23:50 a 00:20');
  });

  it('marca "(mañana)" si la próxima toma cae al día siguiente', () => {
    expect(heroState([formula('a', '2026-11-27', '22:30', 90)], at(27, 22, 40)).next)
      .toBe('Próxima toma: 01:30 (mañana)');
  });

  it('marca "(ayer)" si ya tocaba desde el día anterior', () => {
    expect(heroState([formula('a', '2026-11-26', '20:00', 90)], at(27, 1, 0)).next)
      .toBe('Toca desde las 23:00 (ayer)');
  });

  it('el detalle de fórmula y de leche extraída muestra los ml', () => {
    expect(heroState([formula('a', '2026-11-27', '10:00', 90)], at(27, 10, 5)).sub).toBe('Fórmula · 90 ml · 10:00');
    const ext: Feeding = { id: 'e', date: '2026-11-27', type: 'extraida', start: '10:00', ml: 60 };
    expect(heroState([ext], at(27, 10, 5)).sub).toBe('Leche extraída · 60 ml · 10:00');
  });
});

describe('lastFeeding: cuál es la última toma', () => {
  it('elige la de inicio más reciente, sin importar el tipo ni el orden de la lista', () => {
    const list = [formula('f', '2026-11-27', '09:30', 90), teti('t', '2026-11-27', '08:00', '08:45')];
    expect(lastFeeding(list, at(27, 10, 0))!.feeding.id).toBe('f');
  });

  it('ignora tomas que empiezan en el futuro, pero tolera 1 minuto de diferencia entre relojes', () => {
    const list = [formula('vieja', '2026-11-27', '09:00', 90), formula('futura', '2026-11-27', '10:05', 90)];
    expect(lastFeeding(list, at(27, 10, 0))!.feeding.id).toBe('vieja');
    const adelantada = [formula('ok', '2026-11-27', '10:01', 90)];
    expect(lastFeeding(adelantada, at(27, 10, 0))!.feeding.id).toBe('ok');
  });
});

describe('duración de la teti', () => {
  it('suma las vueltas cuando las hay', () => {
    const r = teti('a', '2026-11-27', '10:00', '10:50', [600, 1230]);   // 10 min + 20,5 min
    expect(secs(r)).toBe(1830);
    expect(durMin(r)).toBe(31);                                          // redondea
  });

  it('sin vueltas usa inicio → fin', () => {
    expect(durMin(teti('a', '2026-11-27', '10:00', '10:25'))).toBe(25);
  });

  it('fórmula no suma tiempo de teti', () => {
    expect(secs(formula('a', '2026-11-27', '10:00', 90))).toBe(0);
  });
});

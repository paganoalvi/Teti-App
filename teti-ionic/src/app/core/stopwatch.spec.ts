import {
  MAX_MARKS, blank, canLap, clock, elapsed, lap, lapRows, lapSeconds, parse, toFeeding, toggle,
} from './stopwatch';

const T0 = new Date(2026, 10, 27, 10, 0, 0).getTime();   // 27/11/2026 10:00:00
const s = (sec: number) => T0 + sec * 1000;               // T0 + segundos

describe('cronómetro', () => {
  it('Iniciar → Pausar → Reanudar acumula solo el tiempo corrido', () => {
    let w = toggle(blank(), s(0));            // Iniciar a las 10:00:00
    expect(elapsed(w, s(60))).toBe(60_000);
    w = toggle(w, s(120));                    // Pausar a los 2 min
    expect(elapsed(w, s(500))).toBe(120_000); // en pausa no avanza
    w = toggle(w, s(600));                    // Reanudar
    expect(elapsed(w, s(630))).toBe(150_000); // 2 min + 30 s
    expect(w.startTs).toBe(s(0));             // el inicio de la toma no cambia
  });

  it('sigue bien aunque "pase el tiempo" sin mirar (celular bloqueado)', () => {
    const w = toggle(blank(), s(0));
    expect(clock(elapsed(w, s(25 * 60)))).toBe('25:00');
  });

  it('muestra horas cuando pasa de 60 minutos', () => {
    expect(clock(3_725_000)).toBe('1:02:05');
    expect(clock(0)).toBe('00:00');
  });

  it('Cambiar de teta marca vueltas, corriendo o en pausa', () => {
    let w = toggle(blank(), s(0));
    w = lap(w, s(600));                       // vuelta 1: 10 min
    w = toggle(w, s(900));                    // pausa a los 15 min
    expect(canLap(w, s(1000))).toBe(true);    // en pausa también se puede
    w = lap(w, s(1000));                      // vuelta 2: 5 min
    expect(canLap(w, s(1100))).toBe(false);   // pero no dos veces en el mismo punto
    expect(lapRows(w, s(1100)).map(r => r.time)).toEqual(['10:00', '05:00', '00:00']);
  });

  it('no deja marcar más de 6 vueltas', () => {
    let w = toggle(blank(), s(0));
    for (let i = 1; i <= 8; i++) w = lap(w, s(i * 60));
    expect(w.marks.length).toBe(MAX_MARKS);
    expect(lapSeconds(w, s(9 * 60)).length).toBe(6);
  });

  it('la vuelta actual dice "en curso" solo mientras corre', () => {
    let w = toggle(blank(), s(0));
    expect(lapRows(w, s(30))[0].label).toBe('Vuelta 1 · en curso');
    w = toggle(w, s(40));
    expect(lapRows(w, s(50))[0].label).toBe('Vuelta 1');
  });

  it('arma la toma con inicio, fin y segundos por vuelta', () => {
    let w = toggle(blank(), s(0));
    w = lap(w, s(600));
    w = toggle(w, s(1500));                   // pausa a los 25 min
    const f = toFeeding(w, s(2000), 'id-1')!;
    expect(f).toEqual({ id: 'id-1', date: '2026-11-27', type: 'teti', start: '10:00', end: '10:25', laps: [600, 900] });
  });

  it('si sigue corriendo al guardar, el fin es "ahora"', () => {
    const w = toggle(blank(), s(0));
    expect(toFeeding(w, s(20 * 60), 'x')!.end).toBe('10:20');
  });

  it('una toma que empieza antes de medianoche queda con la fecha de inicio', () => {
    const t = new Date(2026, 10, 26, 23, 50).getTime();
    const w = toggle(blank(), t);
    const f = toFeeding(w, t + 30 * 60_000, 'x')!;
    expect([f.date, f.start, f.end]).toEqual(['2026-11-26', '23:50', '00:20']);
  });

  it('menos de 5 segundos no se guarda', () => {
    expect(toFeeding(toggle(blank(), s(0)), s(4), 'x')).toBeNull();
    expect(toFeeding(blank(), s(100), 'x')).toBeNull();
  });

  it('lee lo que guardó la web vieja, y tolera datos rotos', () => {
    expect(parse('{"startTs":5,"endTs":0,"acc":0,"seg":5,"marks":[]}').startTs).toBe(5);
    expect(parse('no es json')).toEqual(blank());
    expect(parse(null)).toEqual(blank());
    expect(parse('{"marks":"x"}').marks).toEqual([]);
  });
});

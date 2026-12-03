/**
 * Formulario de carga (fórmula, leche extraída y teti a mano): función pura que
 * convierte lo que escribió la persona en una toma lista para mandar, o en un
 * mensaje de error. Misma lógica que static/app.js.
 */
import { Feeding, FeedingType, hhmm, pad, span, toMin, ymd } from './feeding';
import { shift } from './stats';

/** Suma minutos a una hora "HH:MM", dando la vuelta a medianoche (23:50 + 40 = 00:30). */
export const addMin = (t: string, n: number): string => {
  const x = (((toMin(t) + n) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`;
};

export interface EntryInput {
  kind: FeedingType;
  manual: boolean;    // "Fue en otro momento" / "Cargar a mano": usar la fecha y hora escritas
  date: string;
  start: string;
  m1: string;         // minutos de la vuelta 1 (teti)
  m2: string;         // minutos de la vuelta 2 (teti, opcional)
  ml: string;         // mililitros (fórmula y leche extraída)
}

export type EntryResult =
  | { ok: true; feeding: Omit<Feeding, 'id'>; note?: string }
  | { ok: false; error: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const int = (v: string): number => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN);
const fail = (error: string): EntryResult => ({ ok: false, error });

export function buildEntry(i: EntryInput, now: Date): EntryResult {
  // La teti a mano siempre usa fecha y hora escritas; fórmula y extraída, solo si es "en otro momento".
  const useFields = i.kind === 'teti' || i.manual;
  let date = useFields ? i.date : ymd(now);
  const start = useFields ? i.start : hhmm(now);
  if (!DATE.test(date) || !TIME.test(start)) return fail('Completá la fecha y la hora de inicio.');

  // Una toma no puede ser del futuro. Si es "de hoy" pero la hora todavía no pasó
  // (por ejemplo, a las 00:30 se carga una de las 23:30), en realidad fue ayer.
  let note: string | undefined;
  if (new Date(`${date}T${start}:00`).getTime() > now.getTime() + 60_000) {
    if (date !== ymd(now)) return fail('La fecha no puede ser futura.');
    date = shift(date, -1);
    note = `Se guardó como de ayer: las ${start} todavía no pasaron hoy.`;
  }

  if (i.kind === 'teti') {
    const m1 = int(i.m1);
    const m2 = i.m2.trim() ? int(i.m2) : 0;
    if (!(m1 >= 1 && m1 <= 180)) return fail('La vuelta 1 tiene que ser de 1 a 180 minutos.');
    if (!(m2 >= 0 && m2 <= 180)) return fail('La vuelta 2 tiene que ser de 0 a 180 minutos.');
    return {
      ok: true, note,
      feeding: { date, type: 'teti', start, end: addMin(start, m1 + m2), ml: null, laps: m2 ? [m1 * 60, m2 * 60] : [m1 * 60] },
    };
  }

  const ml = int(i.ml);
  if (!(ml >= 1 && ml <= 500)) return fail('Escribí los mililitros (de 1 a 500).');
  return { ok: true, note, feeding: { date, type: i.kind, start, end: null, ml, laps: null } };
}

/** Al tocar "Editar": los valores del formulario a partir de una toma guardada (como edit() de app.js). */
export function fieldsFrom(r: Feeding): {
  choice: 'teti' | 'formula'; extract: boolean; date: string; start: string; m1: string; m2: string; ml: string;
} {
  const f = { choice: (r.type === 'formula' ? 'formula' : 'teti') as 'teti' | 'formula', extract: r.type === 'extraida',
    date: r.date, start: r.start, m1: '', m2: '', ml: '' };
  if (r.type === 'teti') {
    // Si tenía más de 2 vueltas, la 2 suma todas las demás (el formulario tiene dos campos).
    const l = r.laps && r.laps.length ? r.laps : [span(r) * 60];
    const rest = l.slice(1).reduce((a, b) => a + b, 0);
    f.m1 = String(Math.max(1, Math.round(l[0] / 60)));
    f.m2 = rest ? String(Math.max(1, Math.round(rest / 60))) : '';
  } else {
    f.ml = String(r.ml ?? '');
  }
  return f;
}

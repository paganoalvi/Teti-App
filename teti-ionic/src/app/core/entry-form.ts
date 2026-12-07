/**
 * Formulario de carga (fórmula, leche extraída y teti a mano): función pura que
 * convierte lo que escribió la persona en una toma lista para mandar, o en los
 * errores de cada campo (para marcarlos en rojo y llevar a la persona al primero).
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

/** Campos del formulario, en el orden en que aparecen en pantalla. */
export type EntryField = 'date' | 'start' | 'm1' | 'm2' | 'ml';
export interface EntryError { field: EntryField; error: string }

/**
 * Si falla: `error` y `field` son el PRIMER problema en pantalla (al que se lleva el foco),
 * y `errors` trae todos (para marcar en rojo cada campo con su texto).
 */
export type EntryResult =
  | { ok: true; feeding: Omit<Feeding, 'id'>; note?: string }
  | { ok: false; error: string; field: EntryField; errors: EntryError[] };

/** Textos de error (los mismos en todos lados). */
export const ENTRY_ERRORS = {
  when: 'Completá la fecha y la hora',
  future: 'La fecha no puede ser futura',
  minutes: 'Ingresá los minutos de teti',
  range: 'Los minutos tienen que ser entre 1 y 180',
  ml: 'Ingresá los mililitros (de 1 a 500)',
} as const;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ORDER: EntryField[] = ['date', 'start', 'm1', 'm2', 'ml'];
const int = (v: string): number => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN);
const inRange = (n: number, max: number): boolean => n >= 1 && n <= max;

export function buildEntry(i: EntryInput, now: Date): EntryResult {
  const errors: EntryError[] = [];
  const bad = (field: EntryField, error: string) => errors.push({ field, error });

  // La teti a mano siempre usa fecha y hora escritas; fórmula y extraída, solo si es "en otro momento".
  const useFields = i.kind === 'teti' || i.manual;
  let date = useFields ? i.date.trim() : ymd(now);
  const start = useFields ? i.start.trim() : hhmm(now);
  if (!DATE.test(date)) bad('date', ENTRY_ERRORS.when);
  if (!TIME.test(start)) bad('start', ENTRY_ERRORS.when);

  // Una toma no puede ser del futuro. Si es "de hoy" pero la hora todavía no pasó
  // (por ejemplo, a las 00:30 se carga una de las 23:30), en realidad fue ayer.
  let note: string | undefined;
  if (!errors.length && new Date(`${date}T${start}:00`).getTime() > now.getTime() + 60_000) {
    if (date !== ymd(now)) bad('date', ENTRY_ERRORS.future);
    else {
      date = shift(date, -1);
      note = `Se guardó como de ayer: las ${start} todavía no pasaron hoy.`;
    }
  }

  let m1 = 0, m2 = 0, ml = 0;
  if (i.kind === 'teti') {
    // Vuelta 1: obligatoria. Vacía o 0 → falta; otra cosa fuera de 1–180 → fuera de rango.
    const t1 = i.m1.trim();
    m1 = int(t1);
    if (!t1 || m1 === 0) bad('m1', ENTRY_ERRORS.minutes);
    else if (!inRange(m1, 180)) bad('m1', ENTRY_ERRORS.range);
    // Vuelta 2: opcional. Vacía o 0 = no hubo segunda vuelta.
    const t2 = i.m2.trim();
    m2 = t2 ? int(t2) : 0;
    if (t2 && m2 !== 0 && !inRange(m2, 180)) bad('m2', ENTRY_ERRORS.range);
  } else {
    ml = int(i.ml);
    if (!inRange(ml, 500)) bad('ml', ENTRY_ERRORS.ml);
  }

  if (errors.length) {
    errors.sort((a, b) => ORDER.indexOf(a.field) - ORDER.indexOf(b.field));
    return { ok: false, error: errors[0].error, field: errors[0].field, errors };
  }
  if (i.kind === 'teti') {
    return {
      ok: true, note,
      feeding: { date, type: 'teti', start, end: addMin(start, m1 + m2), ml: null, laps: m2 ? [m1 * 60, m2 * 60] : [m1 * 60] },
    };
  }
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

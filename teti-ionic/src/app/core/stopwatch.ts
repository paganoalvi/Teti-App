/**
 * Cronómetro de teti: funciones puras (la misma lógica que static/app.js).
 *
 * El cronómetro NO cuenta segundos en un contador que se pierde si el celular se
 * bloquea: guarda MARCAS DE RELOJ (Date.now()) y calcula el tiempo restando.
 *   startTs → cuándo empezó la toma (primera vez que se tocó Iniciar)
 *   seg     → cuándo empezó el tramo actual (0 = en pausa)
 *   acc     → milisegundos acumulados de los tramos anteriores
 *   endTs   → última vez que se pausó
 *   marks   → milisegundos acumulados en cada "Cambiar de teta"
 * Es el mismo formato que guarda la web actual en localStorage (teti-timer-v1).
 */
import { Feeding, hhmm, pad, ymd } from './feeding';

export interface Stopwatch {
  startTs: number;
  endTs: number;
  acc: number;
  seg: number;
  marks: number[];
  /** id con el que se intentó guardar: si se reintenta, el servidor no duplica la toma. */
  saveId?: string;
}

export const MAX_MARKS = 5;      // 5 cambios de teta = 6 vueltas (el máximo del servidor)
export const MIN_SAVE_MS = 5000; // menos de 5 s no se guarda

export const blank = (): Stopwatch => ({ startTs: 0, endTs: 0, acc: 0, seg: 0, marks: [] });

/** Lee lo guardado, tolerando datos viejos o rotos. */
export function parse(raw: string | null): Stopwatch {
  try {
    const o = JSON.parse(raw ?? 'null');
    if (!o || typeof o !== 'object') return blank();
    const s = { ...blank(), ...o } as Stopwatch;
    if (!Array.isArray(s.marks)) s.marks = [];
    return s;
  } catch {
    return blank();
  }
}

export const isRunning = (s: Stopwatch): boolean => !!s.seg;
export const elapsed = (s: Stopwatch, now: number): number => s.acc + (s.seg ? now - s.seg : 0);

/** "05:12" o "1:05:12". */
export const clock = (ms: number): string => {
  const t = Math.floor(ms / 1000), h = Math.floor(t / 3600);
  return `${h ? h + ':' : ''}${pad(Math.floor((t % 3600) / 60))}:${pad(t % 60)}`;
};

/** Botón grande: Iniciar → Pausar → Reanudar → Pausar… */
export function toggle(s: Stopwatch, now: number): Stopwatch {
  if (s.seg) return { ...s, acc: s.acc + (now - s.seg), seg: 0, endTs: now };
  return { ...s, startTs: s.startTs || now, seg: now };
}

/** "Cambiar de teta": funciona corriendo o en pausa, pero no dos veces en el mismo punto. */
export function canLap(s: Stopwatch, now: number): boolean {
  const el = elapsed(s, now);
  const last = s.marks.length ? s.marks[s.marks.length - 1] : 0;
  return el > 0 && s.marks.length < MAX_MARKS && !(!s.seg && el <= last);
}
export const lap = (s: Stopwatch, now: number): Stopwatch =>
  canLap(s, now) ? { ...s, marks: [...s.marks, elapsed(s, now)] } : s;

/** Filas de la lista de vueltas. */
export function lapRows(s: Stopwatch, now: number): { label: string; time: string }[] {
  const el = elapsed(s, now);
  if (!el) return [];
  const cuts = [...s.marks, el];
  return cuts.map((c, i) => ({
    label: `Vuelta ${i + 1}${i === cuts.length - 1 && s.seg ? ' · en curso' : ''}`,
    time: clock(c - (cuts[i - 1] || 0)),
  }));
}

/** Segundos de cada vuelta (las vueltas de 0 s se descartan). */
export function lapSeconds(s: Stopwatch, now: number): number[] {
  const cuts = [...s.marks, elapsed(s, now)];
  return cuts.map((c, i) => Math.round((c - (cuts[i - 1] || 0)) / 1000)).filter(x => x > 0);
}

/**
 * La toma que se guarda: inicio = primera vez que se tocó Iniciar; fin = ahora si sigue
 * corriendo, o la última pausa. Devuelve null si es demasiado corta.
 */
export function toFeeding(s: Stopwatch, now: number, id: string): Feeding | null {
  const laps = lapSeconds(s, now);
  if (elapsed(s, now) < MIN_SAVE_MS || !laps.length) return null;
  const st = new Date(s.startTs), en = new Date(s.seg ? now : s.endTs);
  return { id, date: ymd(st), type: 'teti', start: hhmm(st), end: hhmm(en), laps };
}

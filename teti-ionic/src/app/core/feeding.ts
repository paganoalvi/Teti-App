/**
 * Lógica de las tomas, sin Angular: funciones "puras".
 * Una función pura recibe datos y devuelve un resultado, sin leer la hora del sistema,
 * la pantalla ni el servidor. Por eso se puede probar con datos inventados.
 * Todo esto es la misma lógica que static/app.js, pasada a TypeScript.
 */

export type FeedingType = 'teti' | 'formula' | 'extraida';

export interface Feeding {
  id: string;
  date: string;            // AAAA-MM-DD
  type: FeedingType;
  start: string;           // HH:MM
  end?: string | null;     // solo teti
  ml?: number | null;      // fórmula y leche extraída
  laps?: number[] | null;  // segundos de cada vuelta (solo teti)
}

export const KIND: Record<FeedingType, { name: string; letter: string }> = {
  teti: { name: 'Teti', letter: 'T' },
  formula: { name: 'Fórmula', letter: 'F' },
  extraida: { name: 'Leche extraída', letter: 'E' },
};

/** A partir de los 180 minutos (3 h) el indicador late y la próxima toma "ya toca". */
export const ALERT_MIN = 180;

/* ---------- Ayudas de fecha y hora ---------- */
export const pad = (n: number): string => String(n).padStart(2, '0');
export const toMin = (t: string): number => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const hhmm = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const ymd = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fmtDur = (m: number): string => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);

/* ---------- Duraciones ---------- */
/** Minutos entre inicio y fin; si el fin es "menor", la toma cruzó la medianoche. */
export const span = (r: Feeding): number => {
  let d = toMin(r.end ?? r.start) - toMin(r.start);
  if (d < 0) d += 1440;
  return d;
};
/** Segundos de teti: la suma de las vueltas, o si no hay vueltas, inicio→fin. */
export const secs = (r: Feeding): number =>
  r.type !== 'teti' ? 0 : r.laps && r.laps.length ? r.laps.reduce((a, b) => a + b, 0) : span(r) * 60;
export const durMin = (r: Feeding): number => Math.round(secs(r) / 60);
/** Fecha y hora de INICIO de la toma, en la hora local del dispositivo. */
export const startDate = (r: Feeding): Date => new Date(`${r.date}T${r.start}:00`);

/* ---------- Indicador "Última toma" ---------- */
export interface Tint { from: number; a: string; b: string; ink: string; line: string; }

/** Colores por tramo: [desde el minuto, color 1 y 2 del degradé, texto, borde]. */
export const TINTS: Tint[] = [
  { from: 0,   a: '#bfe8c8', b: '#8fd4a0', ink: '#1d3b27', line: '#5cb872' },   // 1.ª hora: verde
  { from: 60,  a: '#fbd7a6', b: '#f7b267', ink: '#4a2a0a', line: '#e8913a' },   // 2.ª hora: naranja
  { from: 120, a: '#f59a9a', b: '#ef7b7b', ink: '#2b1212', line: '#e05a5a' },   // 3.ª hora en adelante: rojo
];
export const tintFor = (m: number): Tint => [...TINTS].reverse().find(t => m >= t.from)!;

/**
 * La última toma que ya empezó: la de inicio más reciente que no esté en el futuro.
 * Se tolera 1 minuto adelantado, por si los relojes de dos celulares no coinciden.
 */
export function lastFeeding(list: Feeding[], now: number): { feeding: Feeding; startMs: number } | null {
  let best: Feeding | null = null, t = 0;
  for (const r of list) {
    const s = startDate(r).getTime();
    if (s <= now + 60_000 && s > t) { t = s; best = r; }
  }
  return best ? { feeding: best, startMs: t } : null;
}

export interface HeroState {
  empty: boolean;
  minutes: number;          // minutos desde el inicio de la última toma (0 si no hay)
  time: string;             // "hace 1 h 4 min"
  next: string;             // "Próxima toma: 13:05" / "Toca desde las 13:05 (ayer)"
  sub: string;              // detalle de la última toma
  tint: Tint | null;        // colores del tramo (null = colores normales)
  late: boolean;            // ≥ 3 h: el indicador late
}

/** Todo lo que muestra el indicador, calculado a partir de las tomas y la hora "now". */
export function heroState(list: Feeding[], now: number): HeroState {
  const last = lastFeeding(list, now);
  if (!last) {
    return { empty: true, minutes: 0, time: '—', next: '', sub: 'Todavía no hay tomas cargadas', tint: null, late: false };
  }
  const { feeding: r, startMs } = last;
  const m = Math.floor((now - startMs) / 60_000);
  const mm = Math.max(0, m);

  const nt = new Date(startMs + ALERT_MIN * 60_000);
  const future = nt.getTime() > now;
  const day = ymd(nt) === ymd(new Date(now)) ? '' : future ? ' (mañana)' : ' (ayer)';

  const sub = r.type === 'teti'
    ? `Teti · ${fmtDur(durMin(r))} · ${r.start} a ${r.end}`
    : `${KIND[r.type].name} · ${r.ml} ml · ${r.start}`;

  return {
    empty: false,
    minutes: mm,
    time: m < 1 ? 'recién' : 'hace ' + fmtDur(m),
    next: (future ? 'Próxima toma: ' : 'Toca desde las ') + hhmm(nt) + day,
    sub,
    tint: tintFor(mm),
    late: mm >= ALERT_MIN,
  };
}

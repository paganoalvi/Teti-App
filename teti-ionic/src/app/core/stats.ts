/**
 * Resumen: listas, métricas y gráficos. Funciones puras, misma lógica que static/app.js.
 */
import { Feeding, KIND, durMin, fmtDur, pad, secs, toMin } from './feeding';

/* ---------- Fechas ---------- */
/** Mueve una fecha "AAAA-MM-DD" n días (se usa el mediodía para esquivar cambios de horario). */
export const shift = (s: string, n: number): string => {
  const d = new Date(s + 'T12:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** "vie, 27 nov" */
export const fmtDate = (s: string): string =>
  new Date(s + 'T12:00').toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
/** "vie" */
export const weekday3 = (s: string): string =>
  new Date(s + 'T12:00').toLocaleDateString('es-AR', { weekday: 'short' }).slice(0, 3);

/* ---------- Listas ---------- */
/** De la más nueva a la más vieja. */
export const sortedDesc = (list: Feeding[]): Feeding[] =>
  [...list].sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));

export const recentOfDay = (list: Feeding[], date: string, n = 4): Feeding[] =>
  sortedDesc(list).filter(r => r.date === date).slice(0, n);

/** Textos de una fila: "Teti · 25 min" y "10:00 a 10:25 · 10 + 15 min". */
export function itemText(r: Feeding): { main: string; sub: string } {
  if (r.type === 'teti') {
    const laps = r.laps && r.laps.length > 1 ? ' · ' + r.laps.map(l => Math.round(l / 60)).join(' + ') + ' min' : '';
    return { main: `Teti · ${fmtDur(durMin(r))}`, sub: `${r.start} a ${r.end}${laps}` };
  }
  return { main: `${KIND[r.type].name} · ${r.ml} ml`, sub: `desde ${r.start}` };
}

/* ---------- Métricas de un día ---------- */
export interface DayStats {
  teti: number; formula: number; extraida: number;
  min: number;      // minutos de teti (todas las vueltas)
  ml: number;       // ml de fórmula
  mlEx: number;     // ml de leche extraída
  gap: number | null; // minutos promedio entre inicios de tomas
}

export function dayStats(list: Feeding[], date: string): DayStats {
  const rs = list.filter(r => r.date === date).sort((a, b) => a.start.localeCompare(b.start));
  const te = rs.filter(r => r.type === 'teti'), fo = rs.filter(r => r.type === 'formula'), ex = rs.filter(r => r.type === 'extraida');
  let gap: number | null = null;
  if (rs.length > 1) {
    let t = 0;
    for (let i = 1; i < rs.length; i++) t += toMin(rs[i].start) - toMin(rs[i - 1].start);
    gap = Math.round(t / (rs.length - 1));
  }
  return {
    teti: te.length, formula: fo.length, extraida: ex.length,
    min: Math.round(te.reduce((s, r) => s + secs(r), 0) / 60),
    ml: fo.reduce((s, r) => s + (r.ml ?? 0), 0),
    mlEx: ex.reduce((s, r) => s + (r.ml ?? 0), 0),
    gap,
  };
}

/** Los 7 días que terminan en "end" (incluido), con sus métricas. */
export function week(list: Feeding[], end: string): { days: string[]; labels: string[]; stats: DayStats[] } {
  const days = Array.from({ length: 7 }, (_, i) => shift(end, i - 6));
  return { days, labels: days.map(weekday3), stats: days.map(d => dayStats(list, d)) };
}

/* ---------- Gráfico de barras apiladas (SVG) ---------- */
export interface BarLayout {
  W: number; H: number;
  rects: { x: number; y: number; w: number; h: number; fill: string; title: string }[];
  texts: { x: number; y: number; text: string }[];
}

/** Calcula dónde va cada barra y cada texto; el componente solo los dibuja. */
export function barLayout(labels: string[], series: number[][], colors: string[], unit = '', names: string[] = []): BarLayout {
  const GAP = 2;   // separación entre tramos apilados, para ver dónde termina cada uno
  const W = 320, H = 150, pb = 22, pt = 16, n = labels.length || 1, bw = W / n;
  const totals = labels.map((_, i) => series.reduce((s, a) => s + (a[i] ?? 0), 0));
  const max = Math.max(...totals, 1);
  const rects: BarLayout['rects'] = [], texts: BarLayout['texts'] = [];
  labels.forEach((l, i) => {
    let y = H - pb;
    series.forEach((a, k) => {
      const h = ((a[i] ?? 0) / max) * (H - pb - pt);
      if (h > 0) {
        const below = y < H - pb;                 // hay un tramo debajo: dejamos la separación
        const hh = below && h > GAP ? h - GAP : h;
        const title = `${l} · ${names[k] ? names[k] + ': ' : ''}${a[i]}${unit}`;
        rects.push({ x: i * bw + bw * 0.2, y: y - h, w: bw * 0.6, h: hh, fill: colors[k], title });
      }
      y -= h;
    });
    texts.push({ x: i * bw + bw / 2, y: y - 4, text: totals[i] ? totals[i] + unit : '' });
    texts.push({ x: i * bw + bw / 2, y: H - 6, text: l });
  });
  return { W, H, rects, texts };
}

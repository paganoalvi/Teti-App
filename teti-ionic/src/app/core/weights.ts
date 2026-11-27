/**
 * Pesos en el Resumen: la lista con la diferencia contra el peso anterior y el gráfico
 * de evolución (línea en SVG). Funciones puras, misma lógica que static/app.js.
 */
import { Weight } from './api.service';
import { fmtDate } from './stats';
import { kg3 } from './weight-form';

export const weightsDesc = (list: Weight[]): Weight[] =>
  [...list].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));

export interface WeightRow { w: Weight; kg: string; day: string; delta: string; }

/** Filas de la lista, de la más nueva a la más vieja, con "+56 g" o "−20 g" contra la anterior. */
export function weightRows(list: Weight[], n?: number): WeightRow[] {
  const all = weightsDesc(list);
  return all.slice(0, n ?? all.length).map((w, i) => {
    const prev = all[i + 1];
    const d = prev ? w.grams - prev.grams : null;
    return {
      w, kg: kg3(w.grams), day: fmtDate(w.date),
      delta: d === null ? '' : ` · ${d >= 0 ? '+' : '−'}${Math.abs(d)} g`,
    };
  });
}

/* ---------- Gráfico de línea ---------- */
export interface LineLayout {
  W: number; H: number; L: number; R: number;
  grid: { y: number; label: string }[];
  xLabels: { x: number; anchor: string; text: string }[];
  points: string;
  dots: { cx: number; cy: number; title: string }[];
  vals: { x: number; y: number; anchor: string; text: string }[];
}

const dm = (t: number): string => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1}`; };

/** Calcula escalas, líneas de guía y etiquetas. null si no hay pesos. */
export function lineLayout(list: Weight[]): LineLayout | null {
  const pts = [...weightsDesc(list)].reverse()
    .map(w => ({ t: new Date(`${w.date}T${w.time}:00`).getTime(), kg: w.grams / 1000 }));
  if (!pts.length) return null;

  const W = 320, H = 190, L = 38, R = 20, T = 18, B = 26;
  const xs = pts.map(p => p.t), ys = pts.map(p => p.kg);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (y1 - y0 < 0.02) { y0 -= 0.05; y1 += 0.05; }

  // Paso "redondo" para las líneas de guía: el más chico que deje 4 divisiones o menos.
  const steps = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5];
  const step = steps.find(s => Math.ceil(y1 / s) - Math.floor(y0 / s) <= 4) || 5;
  const a = Math.floor(y0 / step), n = Math.ceil(y1 / step) - a;
  const lo = a * step, hi = (a + n) * step;
  const X = (t: number) => (x1 === x0 ? (L + W - R) / 2 : L + ((t - x0) / (x1 - x0)) * (W - L - R));
  const Y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const dec = step < 0.1 ? 2 : step < 1 ? 1 : 0;

  const grid = Array.from({ length: n + 1 }, (_, i) => {
    const v = lo + i * step;
    return { y: Y(v), label: v.toFixed(dec).replace('.', ',') };
  });

  const xLabels = [{ x: X(x0), anchor: x1 === x0 ? 'middle' : 'start', text: dm(x0) }];
  if (x1 - x0 >= 3 * 864e5) xLabels.push({ x: X((x0 + x1) / 2), anchor: 'middle', text: dm((x0 + x1) / 2) });
  if (x1 > x0) xLabels.push({ x: X(x1), anchor: 'end', text: dm(x1) });

  const lab = (p: { t: number; kg: number }, anchor: string) =>
    ({ x: X(p.t) + (anchor === 'start' ? 6 : 0), y: Y(p.kg) - 8, anchor, text: kg3(Math.round(p.kg * 1000)) });
  const vals = [lab(pts[pts.length - 1], pts.length > 1 ? 'end' : 'middle')];
  if (pts.length > 1) vals.unshift(lab(pts[0], 'start'));

  return {
    W, H, L, R, grid, xLabels, vals,
    points: pts.map(p => `${X(p.t)},${Y(p.kg)}`).join(' '),
    dots: pts.map(p => ({ cx: X(p.t), cy: Y(p.kg), title: `${kg3(Math.round(p.kg * 1000))} kg · ${dm(p.t)}` })),
  };
}

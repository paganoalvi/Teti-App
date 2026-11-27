/**
 * Copia de seguridad en CSV, compatible con la web actual y con Excel en español:
 * separador ";" y UTF-8 con BOM (una marca invisible al principio que le dice a Excel
 * que el archivo está en UTF-8, así las tildes se ven bien).
 * Importar acepta también copias separadas por "," (Google Sheets) y las viejas en JSON.
 */
import { Weight } from './api.service';
import { Feeding, FeedingType, durMin, pad } from './feeding';
import { addMin } from './entry-form';
import { kg3 } from './weight-form';

const BOM = '﻿';
const TIPO: Record<FeedingType, string> = { teti: 'Teti', formula: 'Fórmula', extraida: 'Leche extraída' };

/** Saca tildes y pasa a minúsculas: "Fórmula" → "formula". */
const plain = (t: unknown): string => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const csvCell = (v: unknown): string => {
  const s = v == null ? '' : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Nombre de archivo seguro: "Oliv Pérez" → "oliv-perez". */
export const slug = (t: string): string => plain(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Lo que identifica una toma para no importarla dos veces (fecha, tipo, inicio, fin o ml). */
export const keyOf = (r: Pick<Feeding, 'date' | 'type' | 'start' | 'end' | 'ml'>): string =>
  [r.date, r.type, r.start, r.type === 'teti' ? r.end : '', r.type === 'teti' ? '' : r.ml].join('|');
/** Huella corta de un texto (FNV-1a): mismo texto → mismo id. */
const hash = (t: string): string => {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
};

/* ---------- Exportar ---------- */
export function toCSV(rows: Feeding[], ws: Weight[] = []): string {
  const list = [...rows].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const nl = Math.max(2, ...list.map(r => (r.laps ? r.laps.length : 0)));
  const head = ['Fecha', 'Tipo', 'Hora de inicio', 'Hora de fin', 'Duración (min)',
    ...Array.from({ length: nl }, (_, i) => `Vuelta ${i + 1} (min)`), 'Mililitros', 'Peso (kg)'];
  const lines: unknown[][] = list.map(r => {
    const t = r.type === 'teti', laps = (t && r.laps) || [];
    return [r.date, TIPO[r.type] ?? r.type, r.start, t ? r.end : '', t ? durMin(r) : '',
      ...Array.from({ length: nl }, (_, i) => (laps[i] ? Math.max(1, Math.round(laps[i] / 60)) : '')),
      t ? '' : r.ml, ''];
  });
  for (const w of [...ws].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
    lines.push([w.date, 'Peso', '', '', '', ...Array.from({ length: nl }, () => ''), '', kg3(w.grams)]);
  }
  return BOM + [head, ...lines].map(l => l.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

/* ---------- Importar ---------- */
/** Lee CSV con comillas, separador ";" o "," (el que más aparezca en la primera línea). */
export function parseCSV(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0];
  const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

export function fromCSV(rows: string[][]): { recs: Feeding[]; wrecs: Weight[]; skipped: number } {
  const head = (rows[0] || []).map(plain), col = (n: string) => head.indexOf(n);
  const [cF, cT, cI, cE, cM, cP] = ['fecha', 'tipo', 'hora de inicio', 'hora de fin', 'mililitros', 'peso (kg)'].map(col);
  const cL = head.map((h, i) => (/^vuelta \d+/.test(h) ? i : -1)).filter(i => i >= 0);
  if (cF < 0 || cT < 0 || cI < 0) throw new Error('columnas');

  const fixT = (t: string) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '').trim());
    return m && +m[1] < 24 && +m[2] < 60 ? `${pad(+m[1])}:${m[2]}` : null;
  };
  const fixD = (t: string) => {
    t = String(t || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);          // 27/11/2026 (Excel en español)
    return m ? `${m[3]}-${pad(+m[2])}-${pad(+m[1])}` : null;
  };
  const num = (t: string) => { const n = parseInt(String(t || '').trim().replace(',', '.'), 10); return Number.isFinite(n) ? n : 0; };

  const recs: Feeding[] = [], wrecs: Weight[] = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const date = fixD(r[cF]), start = fixT(r[cI]), k = plain(r[cT]);
    if (k.startsWith('peso')) {
      const kg = parseFloat(String(cP >= 0 ? r[cP] : '').trim().replace(',', '.')), grams = Math.round(kg * 1000);
      if (!date || !(grams >= 300 && grams <= 30000)) { skipped++; continue; }
      wrecs.push({ id: 'csv-w-' + hash(date + '|' + grams), date, time: '12:00', grams });
      continue;
    }
    const type: FeedingType | null = k.startsWith('teti') ? 'teti' : k.startsWith('formula') ? 'formula' : k.includes('extra') ? 'extraida' : null;
    if (!date || !start || !type) { skipped++; continue; }
    let rec: Omit<Feeding, 'id'>;
    if (type === 'teti') {
      const laps = cL.map(i => num(r[i]) * 60).filter(s => s > 0 && s <= 43200).slice(0, 6);
      let end = cE >= 0 ? fixT(r[cE]) : null;
      if (!end && laps.length) end = addMin(start, Math.round(laps.reduce((x, y) => x + y, 0) / 60));
      if (!end) { skipped++; continue; }
      rec = { date, type, start, end, ml: null, laps: laps.length ? laps : null };
    } else {
      const ml = cM >= 0 ? num(r[cM]) : 0;
      if (ml < 1 || ml > 1000) { skipped++; continue; }
      rec = { date, type, start, end: null, ml, laps: null };
    }
    recs.push({ id: 'csv-' + hash(keyOf(rec)), ...rec });
  }
  return { recs, wrecs, skipped };
}

export interface ImportPlan { recs: Feeding[]; wrecs: Weight[]; dups: number; skipped: number; }

/**
 * Decide qué importar: lee el archivo (CSV o JSON viejo) y descarta lo que ya está cargado.
 * Lanza un error si el archivo no es una copia válida.
 */
export function planImport(text: string, have: Feeding[], haveW: Weight[]): ImportPlan {
  text = text.replace(/^﻿/, '');
  if (text.trimStart().startsWith('[')) {                       // copias viejas en JSON
    const recs = JSON.parse(text);
    if (!Array.isArray(recs)) throw new Error('json');
    return { recs, wrecs: [], dups: 0, skipped: 0 };
  }
  const { recs, wrecs, skipped } = fromCSV(parseCSV(text));
  const keys = new Set(have.map(keyOf)), wkeys = new Set(haveW.map(w => w.date + '|' + w.grams));
  const nr = recs.filter(r => !keys.has(keyOf(r))), nw = wrecs.filter(w => !wkeys.has(w.date + '|' + w.grams));
  return { recs: nr, wrecs: nw, skipped, dups: recs.length - nr.length + wrecs.length - nw.length };
}

/** Textos del aviso final, iguales a los de la web. */
export function importMessage(p: ImportPlan): { nothing: boolean; text: string } {
  const yaEst = p.dups ? ` ${p.dups} ya ${p.dups === 1 ? 'estaba cargado' : 'estaban cargados'}.` : '';
  const omit = p.skipped ? ` Se ${p.skipped === 1 ? 'omitió 1 fila' : `omitieron ${p.skipped} filas`} con datos incompletos.` : '';
  if (!p.recs.length && !p.wrecs.length) return { nothing: true, text: 'No hay datos nuevos para importar.' + yaEst + omit };
  const partes: string[] = [];
  if (p.recs.length) partes.push(p.recs.length === 1 ? '1 toma' : `${p.recs.length} tomas`);
  if (p.wrecs.length) partes.push(p.wrecs.length === 1 ? '1 peso' : `${p.wrecs.length} pesos`);
  return { nothing: false, text: 'Se importó ' + partes.join(' y ') + '.' + yaEst + omit };
}

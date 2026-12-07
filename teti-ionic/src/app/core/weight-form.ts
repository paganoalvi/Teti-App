/**
 * Peso del bebé: función pura que convierte lo escrito (en kg) en un registro en
 * GRAMOS enteros, o en los errores de cada campo.
 * Se guarda en gramos para no tener errores de decimales (0,1 + 0,2 ≠ 0,3 en las computadoras).
 */
import { Weight } from './api.service';
import { hhmm, ymd } from './feeding';

export interface WeightInput {
  kg: string;        // lo que se escribió: "3,456" o "3.456"
  manual: boolean;   // "Fue en otro momento": usar la fecha escrita
  date: string;
}

/** Campos del formulario, en el orden en que aparecen en pantalla. */
export type WeightField = 'kg' | 'date';
export interface WeightError { field: WeightField; error: string }

/** Si falla: `error` y `field` son el primer problema en pantalla; `errors`, todos. */
export type WeightResult =
  | { ok: true; weight: Omit<Weight, 'id'> }
  | { ok: false; error: string; field: WeightField; errors: WeightError[] };

/** Textos de error (los mismos en todos lados). */
export const WEIGHT_ERRORS = {
  range: 'Ingresá un peso entre 0,300 y 30 kg',
  decimals: 'Usá hasta 3 decimales (por ejemplo 3,456)',
  date: 'Completá la fecha',
  future: 'La fecha no puede ser futura',
} as const;

/** "3,456" a partir de 3456 gramos. */
export const kg3 = (g: number): string => (g / 1000).toFixed(3).replace('.', ',');

const NUMBER = /^\d+([.,]\d+)?$/;   // "3", "3,456" o "3.456" (nada de letras ni dos comas)

export function buildWeight(i: WeightInput, now: Date, editing?: Weight): WeightResult {
  const errors: WeightError[] = [];

  const txt = i.kg.trim();
  const kg = NUMBER.test(txt) ? Number(txt.replace(',', '.')) : NaN;
  const grams = Math.round(kg * 1000);
  if (!Number.isFinite(kg) || grams < 300 || grams > 30000) errors.push({ field: 'kg', error: WEIGHT_ERRORS.range });
  else if (Math.abs(kg * 1000 - grams) > 1e-6) errors.push({ field: 'kg', error: WEIGHT_ERRORS.decimals });

  const today = ymd(now);
  const date = (i.manual || editing ? i.date : today).trim();
  if (!date) errors.push({ field: 'date', error: WEIGHT_ERRORS.date });
  else if (date > today) errors.push({ field: 'date', error: WEIGHT_ERRORS.future });

  if (errors.length) return { ok: false, error: errors[0].error, field: errors[0].field, errors };

  // La hora no se muestra: sirve solo para ordenar varios pesos del mismo día.
  const time = editing ? editing.time : date === today ? hhmm(now) : '12:00';
  return { ok: true, weight: { date, time, grams } };
}

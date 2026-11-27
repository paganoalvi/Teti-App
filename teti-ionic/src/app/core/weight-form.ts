/**
 * Peso del bebé: función pura que convierte lo escrito (en kg) en un registro en
 * GRAMOS enteros, o en un mensaje de error. Misma lógica que static/app.js.
 * Se guarda en gramos para no tener errores de decimales (0,1 + 0,2 ≠ 0,3 en las computadoras).
 */
import { Weight } from './api.service';
import { hhmm, ymd } from './feeding';

export interface WeightInput {
  kg: string;        // lo que se escribió: "3,456" o "3.456"
  manual: boolean;   // "Fue en otro momento": usar la fecha escrita
  date: string;
}

export type WeightResult =
  | { ok: true; weight: Omit<Weight, 'id'> }
  | { ok: false; error: string };

/** "3,456" a partir de 3456 gramos. */
export const kg3 = (g: number): string => (g / 1000).toFixed(3).replace('.', ',');

export function buildWeight(i: WeightInput, now: Date, editing?: Weight): WeightResult {
  const kg = parseFloat(i.kg.trim().replace(',', '.'));
  const grams = Math.round(kg * 1000);
  if (!Number.isFinite(kg) || grams < 300 || grams > 30000) return { ok: false, error: 'Ingresá un peso entre 0,300 y 30 kg.' };
  if (Math.abs(kg * 1000 - grams) > 1e-6) return { ok: false, error: 'Usá hasta 3 decimales (por ejemplo 3,456).' };

  const today = ymd(now);
  const date = i.manual || editing ? i.date : today;
  if (!date) return { ok: false, error: 'Completá la fecha.' };
  if (date > today) return { ok: false, error: 'La fecha no puede ser futura.' };

  // La hora no se muestra: sirve solo para ordenar varios pesos del mismo día.
  const time = editing ? editing.time : date === today ? hhmm(now) : '12:00';
  return { ok: true, weight: { date, time, grams } };
}

import { Weight } from './api.service';
import { Feeding } from './feeding';
import { fromCSV, importMessage, parseCSV, planImport, slug, toCSV } from './backup';

const F: Feeding[] = [
  { id: 'a', date: '2026-11-27', type: 'teti', start: '10:00', end: '10:25', laps: [600, 900] },
  { id: 'b', date: '2026-11-27', type: 'formula', start: '12:00', ml: 90 },
  { id: 'c', date: '2026-11-26', type: 'extraida', start: '23:00', ml: 60 },
];
const W: Weight[] = [{ id: 'w', date: '2026-11-25', time: '09:00', grams: 3456 }];

describe('copia de seguridad CSV', () => {
  it('exporta con BOM, ";" y encabezados en español, ordenado por fecha', () => {
    const csv = toCSV(F, W);
    expect(csv.startsWith('﻿')).toBe(true);
    const lines = csv.slice(1).trim().split('\r\n');
    expect(lines[0]).toBe('Fecha;Tipo;Hora de inicio;Hora de fin;Duración (min);Vuelta 1 (min);Vuelta 2 (min);Mililitros;Peso (kg)');
    expect(lines[1]).toBe('2026-11-26;Leche extraída;23:00;;;;;60;');
    expect(lines[2]).toBe('2026-11-27;Teti;10:00;10:25;25;10;15;;');
    expect(lines[4]).toBe('2026-11-25;Peso;;;;;;;3,456');
  });

  it('lo exportado se vuelve a importar igual (ida y vuelta)', () => {
    const { recs, wrecs, skipped } = fromCSV(parseCSV(toCSV(F, W).slice(1)));
    expect(skipped).toBe(0);
    expect(recs.map(r => [r.date, r.type, r.start, r.end ?? null, r.ml ?? null, r.laps ?? null])).toEqual([
      ['2026-11-26', 'extraida', '23:00', null, 60, null],
      ['2026-11-27', 'teti', '10:00', '10:25', null, [600, 900]],
      ['2026-11-27', 'formula', '12:00', null, 90, null],
    ]);
    expect(wrecs.map(w => [w.date, w.grams])).toEqual([['2026-11-25', 3456]]);
  });

  it('acepta fechas de Excel (27/11/2026), separador "," y celdas con comillas', () => {
    const csv = 'Fecha,Tipo,Hora de inicio,Hora de fin,Mililitros\n27/11/2026,"Formula",9:05,,120\n';
    const { recs } = fromCSV(parseCSV(csv));
    expect(recs[0]).toEqual(expect.objectContaining({ date: '2026-11-27', type: 'formula', start: '09:05', ml: 120 }));
  });

  it('omite filas incompletas y avisa cuántas', () => {
    const csv = 'Fecha;Tipo;Hora de inicio;Mililitros\n2026-11-27;Fórmula;10:00;\n2026-11-27;Otra cosa;10:00;50\n2026-11-27;Fórmula;10:00;50\n';
    expect(fromCSV(parseCSV(csv)).skipped).toBe(2);
  });

  it('un archivo que no es una copia da error', () => {
    expect(() => fromCSV(parseCSV('hola;chau\n1;2'))).toThrow();
  });

  it('no vuelve a importar lo que ya está cargado', () => {
    const plan = planImport(toCSV(F, W), F, W);
    expect(plan.recs).toEqual([]);
    expect(plan.dups).toBe(4);
    expect(importMessage(plan)).toEqual({ nothing: true, text: 'No hay datos nuevos para importar. 4 ya estaban cargados.' });
  });

  it('importa lo nuevo y arma el aviso', () => {
    const plan = planImport(toCSV(F, W), [F[0]], []);
    expect(plan.recs.length).toBe(2);
    expect(importMessage(plan).text).toBe('Se importó 2 tomas y 1 peso. 1 ya estaba cargado.');
  });

  it('acepta copias viejas en JSON', () => {
    expect(planImport(JSON.stringify([F[1]]), [], []).recs).toEqual([F[1]]);
  });

  it('el nombre del archivo no lleva tildes ni espacios', () => {
    expect(slug('Oliv Pérez')).toBe('oliv-perez');
  });
});

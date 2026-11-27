import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject } from '@angular/core';

import { ApiService, statusOf } from '../core/api.service';
import { ImportPlan, importMessage, planImport, slug, toCSV } from '../core/backup';
import { BabyStore } from '../core/baby.store';
import { DataService } from '../core/data.service';
import { ymd } from '../core/feeding';

/** Tarjeta "Copia de seguridad": descargar e importar un CSV (tomas y pesos). */
@Component({
  selector: 'app-backup-card',
  template: `
    <div class="card">
      <h2>Copia de seguridad</h2>
      <p class="hint">
        Los datos se guardan en el servidor. Descargá una copia de vez en cuando (incluye tomas y pesos):
        es un archivo CSV que se abre en Excel o Google Sheets.
      </p>
      <div class="actions">
        <button type="button" class="btn" (click)="download()">Descargar copia (CSV)</button>
        <!-- El <input type="file"> está oculto; la etiqueta con aspecto de botón lo abre -->
        <label class="btn" for="importFile">Importar copia</label>
        <input type="file" id="importFile" accept=".csv,.json,text/csv" hidden (change)="import($event)">
      </div>
    </div>
  `,
})
export class BackupCardComponent {
  private readonly api = inject(ApiService);
  private readonly data = inject(DataService);
  private readonly store = inject(BabyStore);

  download(): void {
    const rows = this.data.feedings(), ws = this.data.weights();
    if (!rows.length && !ws.length) { alert('Todavía no hay datos para descargar.'); return; }
    // Blob: un "archivo en memoria". Un enlace <a download> temporal lo descarga.
    // (En la APK esto no anda igual: en la fase 5 lo cambiamos por "Compartir".)
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toCSV(rows, ws)], { type: 'text/csv;charset=utf-8' }));
    a.download = `teti-${slug(this.store.baby()?.name ?? '') || 'app'}-${ymd(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  async import(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';            // así se puede elegir el mismo archivo otra vez
    if (!file) return;

    let plan: ImportPlan;
    try {
      plan = planImport(await file.text(), this.data.feedings(), this.data.weights());
    } catch {
      alert('El archivo no es una copia válida');
      return;
    }
    const msg = importMessage(plan);
    if (msg.nothing) { alert(msg.text); return; }

    try {
      if (plan.recs.length) await this.api.addFeedingsBulk(plan.recs);
      for (const w of plan.wrecs) {
        try { await this.api.addWeight(w); } catch (e) { if (statusOf(e) !== 409) throw e; }
      }
    } catch (e) {
      alert(e instanceof HttpErrorResponse && e.status === 422
        ? 'El servidor rechazó algunos datos del archivo. Revisá que sea una copia de Teti App.'
        : 'No se pudo importar. Revisá la conexión e intentá de nuevo.');
      return;
    }
    await this.data.load();
    alert(msg.text);
  }
}

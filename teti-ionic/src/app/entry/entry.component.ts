import { Component, inject, signal } from '@angular/core';

import { ApiService, statusOf } from '../core/api.service';
import { DataService } from '../core/data.service';
import { fmtDur } from '../core/feeding';
import { StopwatchStore } from '../core/stopwatch.store';

/** Pestaña "Cargar toma". En este paso: el cronómetro de teti. */
@Component({
  selector: 'app-entry',
  templateUrl: 'entry.component.html',
  styleUrls: ['entry.component.scss'],
})
export class EntryComponent {
  readonly sw = inject(StopwatchStore);
  private readonly api = inject(ApiService);
  private readonly data = inject(DataService);

  readonly msg = signal('');
  readonly saving = signal(false);
  private msgTimer?: ReturnType<typeof setTimeout>;

  private say(t: string, ms = 3500): void {
    clearTimeout(this.msgTimer);
    this.msg.set(t);
    this.msgTimer = setTimeout(() => this.msg.set(''), ms);
  }

  reset(): void {
    if (confirm('¿Reiniciar el cronómetro sin guardar?')) this.sw.reset();
  }

  async save(): Promise<void> {
    if (this.saving()) return;          // evita doble toque
    const f = this.sw.prepareSave();
    if (!f) { this.say('Muy corto para guardar. Podés reiniciarlo.'); return; }
    this.saving.set(true);
    try {
      try {
        await this.api.addFeeding(f);
      } catch (e) {
        // 409 = ya existe una toma con ese id: el intento anterior SÍ se guardó.
        if (statusOf(e) !== 409) throw e;
      }
      this.sw.reset();
      await this.data.load();
      const min = Math.max(1, Math.round(f.laps!.reduce((a, b) => a + b, 0) / 60));
      this.say(`Toma guardada ✓ ${fmtDur(min)}`);
    } catch {
      this.say('No se pudo guardar. El cronómetro sigue acá: probá de nuevo.');
    } finally {
      this.saving.set(false);
    }
  }
}

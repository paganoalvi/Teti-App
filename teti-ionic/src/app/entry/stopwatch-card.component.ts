import { Component, inject, output, signal } from '@angular/core';

import { ApiService, statusOf } from '../core/api.service';
import { DataService } from '../core/data.service';
import { fmtDur } from '../core/feeding';
import { StopwatchStore } from '../core/stopwatch.store';

/**
 * Tarjeta del cronómetro de teti.
 * output(): un "evento" propio del componente. La pestaña de carga lo escucha con
 * (message)="..." y muestra el texto en su línea de mensajes, la misma para todo.
 */
@Component({
  selector: 'app-stopwatch-card',
  templateUrl: 'stopwatch-card.component.html',
  styleUrls: ['stopwatch-card.component.scss'],
})
export class StopwatchCardComponent {
  readonly sw = inject(StopwatchStore);
  private readonly api = inject(ApiService);
  private readonly data = inject(DataService);

  readonly message = output<string>();
  readonly saving = signal(false);

  reset(): void {
    if (confirm('¿Reiniciar el cronómetro sin guardar?')) this.sw.reset();
  }

  async save(): Promise<void> {
    if (this.saving()) return;          // evita doble toque
    const f = this.sw.prepareSave();
    if (!f) { this.message.emit('Muy corto para guardar. Podés reiniciarlo.'); return; }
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
      this.message.emit(`Toma guardada ✓ ${fmtDur(min)}`);
    } catch {
      this.message.emit('No se pudo guardar. El cronómetro sigue acá: probá de nuevo.');
    } finally {
      this.saving.set(false);
    }
  }
}

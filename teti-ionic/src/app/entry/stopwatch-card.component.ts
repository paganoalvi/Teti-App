import { Component, inject, output, signal } from '@angular/core';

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
      // Pasa por la cola: si no hay conexión, queda guardada en el celular y se manda sola después.
      const r = await this.data.saveFeeding(f, true);
      if (r === 'rejected') { this.message.emit('El servidor rechazó la toma. El cronómetro sigue acá.'); return; }
      this.sw.reset();
      const dur = fmtDur(Math.max(1, Math.round(f.laps!.reduce((a, b) => a + b, 0) / 60)));
      this.message.emit(r === 'sent'
        ? `Toma guardada ✓ ${dur}`
        : `Guardada en el celular ✓ ${dur}. Se envía sola cuando vuelva la conexión.`);
    } finally {
      this.saving.set(false);
    }
  }
}

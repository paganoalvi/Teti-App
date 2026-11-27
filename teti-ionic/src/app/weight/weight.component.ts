import { Component, computed, inject, signal } from '@angular/core';

import { ApiService, statusOf } from '../core/api.service';
import { DataService } from '../core/data.service';
import { ymd } from '../core/feeding';
import { newId } from '../core/ids';
import { buildWeight } from '../core/weight-form';

/** Pestaña "Peso": registrar el peso ahora o en otra fecha. (La edición llega con las listas, en la fase 3.) */
@Component({
  selector: 'app-weight',
  templateUrl: 'weight.component.html',
  styleUrls: ['weight.component.scss'],
})
export class WeightComponent {
  private readonly api = inject(ApiService);
  private readonly data = inject(DataService);

  readonly kg = signal('');
  readonly manual = signal(false);
  readonly date = signal(ymd(new Date()));
  readonly today = signal(ymd(new Date()));   // tope del calendario: no se eligen fechas futuras
  readonly msg = signal('');
  readonly saving = signal(false);
  private msgTimer?: ReturnType<typeof setTimeout>;
  private pendingId: string | null = null;

  readonly saveLabel = computed(() => (this.manual() ? 'Guardar peso' : 'Registrar ahora'));
  readonly manualLabel = computed(() => (this.manual() ? 'Usar fecha actual' : 'Fue en otro momento'));

  private say(t: string): void {
    clearTimeout(this.msgTimer);
    this.msg.set(t);
    this.msgTimer = setTimeout(() => this.msg.set(''), 3500);
  }

  toggleManual(): void {
    this.manual.update(v => !v);
    if (this.manual()) { this.date.set(ymd(new Date())); this.today.set(ymd(new Date())); }
  }

  input(ev: Event, which: 'kg' | 'date'): void {
    const v = (ev.target as HTMLInputElement).value;
    (which === 'kg' ? this.kg : this.date).set(v);
    this.pendingId = null;
  }

  async submit(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.saving()) return;
    const r = buildWeight({ kg: this.kg(), manual: this.manual(), date: this.date() }, new Date());
    if (!r.ok) { this.say(r.error); return; }

    this.pendingId ??= newId();
    this.saving.set(true);
    try {
      try {
        await this.api.addWeight({ id: this.pendingId, ...r.weight });
      } catch (e) {
        if (statusOf(e) !== 409) throw e;   // ya se había guardado
      }
      this.kg.set(''); this.manual.set(false); this.date.set(ymd(new Date())); this.pendingId = null;
      await this.data.load();
      this.say('Peso guardado ✓');
    } catch {
      this.say('No se pudo guardar. Revisá la conexión.');
    } finally {
      this.saving.set(false);
    }
  }
}

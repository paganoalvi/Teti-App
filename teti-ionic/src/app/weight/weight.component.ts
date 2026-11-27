import { Component, computed, effect, inject, signal, untracked } from '@angular/core';

import { ApiService, statusOf } from '../core/api.service';
import { DataService } from '../core/data.service';
import { EditService } from '../core/edit.service';
import { ymd } from '../core/feeding';
import { newId } from '../core/ids';
import { buildWeight, kg3 } from '../core/weight-form';

/** Pestaña "Peso": registrar el peso ahora o en otra fecha, y editar uno guardado. */
@Component({
  selector: 'app-weight',
  templateUrl: 'weight.component.html',
  styleUrls: ['weight.component.scss'],
})
export class WeightComponent {
  private readonly api = inject(ApiService);
  private readonly data = inject(DataService);
  private readonly edit = inject(EditService);

  /** El peso que se está editando (lo pone el Resumen), o null. */
  readonly editing = this.edit.weight;

  readonly kg = signal('');
  readonly manual = signal(false);
  readonly date = signal(ymd(new Date()));
  readonly today = signal(ymd(new Date()));   // tope del calendario: no se eligen fechas futuras
  readonly msg = signal('');
  readonly saving = signal(false);
  private msgTimer?: ReturnType<typeof setTimeout>;
  private pendingId: string | null = null;

  readonly title = computed(() => (this.editing() ? 'Editar peso' : 'Registrar peso'));
  readonly showDate = computed(() => this.manual() || !!this.editing());
  readonly saveLabel = computed(() =>
    this.editing() ? 'Guardar cambios' : this.manual() ? 'Guardar peso' : 'Registrar ahora');
  readonly manualLabel = computed(() => (this.manual() ? 'Usar fecha actual' : 'Fue en otro momento'));

  constructor() {
    effect(() => {
      const w = this.editing();
      if (w) untracked(() => {
        this.kg.set(kg3(w.grams)); this.date.set(w.date); this.manual.set(false); this.msg.set('');
        this.today.set(ymd(new Date()));
      });
    });
  }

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

  cancel(): void {
    this.edit.clear();
    this.reset();
  }

  private reset(): void {
    this.kg.set(''); this.manual.set(false); this.date.set(ymd(new Date())); this.pendingId = null;
  }

  async submit(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.saving()) return;
    const editing = this.editing();
    const r = buildWeight({ kg: this.kg(), manual: this.manual(), date: this.date() }, new Date(), editing ?? undefined);
    if (!r.ok) { this.say(r.error); return; }

    this.saving.set(true);
    try {
      if (editing) {
        await this.api.updateWeight({ id: editing.id, ...r.weight });
      } else {
        this.pendingId ??= newId();
        try {
          await this.api.addWeight({ id: this.pendingId, ...r.weight });
        } catch (e) {
          if (statusOf(e) !== 409) throw e;   // ya se había guardado
        }
      }
      this.edit.clear();
      this.reset();
      await this.data.load();
      this.say('Peso guardado ✓');
    } catch {
      this.say('No se pudo guardar. Revisá la conexión.');
    } finally {
      this.saving.set(false);
    }
  }
}

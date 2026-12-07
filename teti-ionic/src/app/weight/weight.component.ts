import { Component, ElementRef, computed, effect, inject, signal, untracked } from '@angular/core';

import { DataService } from '../core/data.service';
import { EditService } from '../core/edit.service';
import { ymd } from '../core/feeding';
import { newId } from '../core/ids';
import { NotifyService, goToField } from '../core/notify.service';
import { type WeightField, buildWeight, kg3 } from '../core/weight-form';

/** Pestaña "Peso": registrar el peso ahora o en otra fecha, y editar uno guardado. */
@Component({
  selector: 'app-weight',
  templateUrl: 'weight.component.html',
  styleUrls: ['weight.component.scss'],
})
export class WeightComponent {
  private readonly data = inject(DataService);
  private readonly edit = inject(EditService);
  private readonly notify = inject(NotifyService);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  /** El peso que se está editando (lo pone el Resumen), o null. */
  readonly editing = this.edit.weight;

  readonly kg = signal('');
  readonly manual = signal(false);
  readonly date = signal(ymd(new Date()));
  readonly today = signal(ymd(new Date()));   // tope del calendario: no se eligen fechas futuras
  readonly msg = signal('');
  readonly saving = signal(false);
  /** Error de cada campo (texto bajo el campo y borde rojo). Vacío = todo bien. */
  readonly errors = signal<Partial<Record<WeightField, string>>>({});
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
        this.kg.set(kg3(w.grams)); this.date.set(w.date); this.manual.set(false); this.msg.set(''); this.errors.set({});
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
    this.errors.update(e => ({ kg: e.kg }));   // el error de fecha ya no corresponde
    if (this.manual()) { this.date.set(ymd(new Date())); this.today.set(ymd(new Date())); }
  }

  /** Al escribir: guardar el valor y sacarle el rojo a ese campo (ya lo está corrigiendo). */
  input(ev: Event, which: WeightField): void {
    const v = (ev.target as HTMLInputElement).value;
    (which === 'kg' ? this.kg : this.date).set(v);
    this.pendingId = null;
    if (this.errors()[which]) this.errors.update(e => ({ ...e, [which]: undefined }));
  }

  cancel(): void {
    this.edit.clear();
    this.reset();
  }

  private reset(): void {
    this.kg.set(''); this.manual.set(false); this.date.set(ymd(new Date())); this.pendingId = null;
    this.errors.set({});
  }

  async submit(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.saving()) return;
    const editing = this.editing();
    const r = buildWeight({ kg: this.kg(), manual: this.manual(), date: this.date() }, new Date(), editing ?? undefined);
    if (!r.ok) {
      // Igual que en Cargar toma: todo sincrónico (rojo, scroll y foco) antes de cualquier await.
      this.errors.set(Object.fromEntries(r.errors.map(e => [e.field, e.error])));
      this.msg.set('');
      goToField(this.host.querySelector<HTMLElement>(`#w-${r.field}`));
      void this.notify.toast(r.error);
      return;
    }
    this.errors.set({});

    if (!editing) this.pendingId ??= newId();
    const w = { id: editing ? editing.id : this.pendingId!, ...r.weight };
    this.saving.set(true);
    try {
      const res = await this.data.saveWeight(w, !editing);   // pasa por la cola
      if (res === 'rejected') {
        const t = 'El servidor rechazó el peso. Revisalo e intentá de nuevo.';
        this.say(t);
        void this.notify.toast(t);
        return;
      }
      this.edit.clear();
      this.reset();
      this.say(res === 'queued' ? 'Guardado en el celular ✓ Se envía cuando vuelva la conexión.' : 'Peso guardado ✓');
    } finally {
      this.saving.set(false);
    }
  }
}

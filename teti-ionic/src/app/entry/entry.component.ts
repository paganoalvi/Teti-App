import { Component, WritableSignal, computed, effect, inject, signal, untracked } from '@angular/core';

import { ApiService, statusOf } from '../core/api.service';
import { DataService } from '../core/data.service';
import { EditService } from '../core/edit.service';
import { buildEntry, fieldsFrom } from '../core/entry-form';
import { FeedingType, hhmm, ymd } from '../core/feeding';
import { newId } from '../core/ids';
import { StopwatchCardComponent } from './stopwatch-card.component';

type Choice = 'teti' | 'formula';

/**
 * Pestaña "Cargar toma": elegir teti o fórmula, el cronómetro, y el formulario para
 * fórmula, leche extraída y teti a mano. Los textos y botones son los de la web actual.
 */
@Component({
  selector: 'app-entry',
  templateUrl: 'entry.component.html',
  styleUrls: ['entry.component.scss'],
  imports: [StopwatchCardComponent],
})
export class EntryComponent {
  private readonly api = inject(ApiService);
  private readonly data = inject(DataService);
  private readonly edit = inject(EditService);

  /** La toma que se está editando (la pone el Resumen al tocar "Editar"), o null. */
  readonly editing = this.edit.feeding;
  readonly isEdit = computed(() => !!this.editing());

  readonly choice = signal<Choice>('teti');
  readonly manual = signal(false);    // teti: "Cargar a mano"; fórmula: "Fue en otro momento"
  readonly extract = signal(false);   // dentro de teti: "Cargar leche extraída (ml)"

  readonly date = signal('');
  readonly start = signal('');
  readonly m1 = signal('');
  readonly m2 = signal('');
  readonly ml = signal('');

  readonly msg = signal('');
  readonly saving = signal(false);
  private msgTimer?: ReturnType<typeof setTimeout>;
  private pendingId: string | null = null;   // mismo id en los reintentos, para no duplicar

  /* ---- Qué se muestra (igual que syncType() de app.js) ---- */
  readonly kind = computed<FeedingType>(() =>
    this.choice() === 'teti' && this.extract() ? 'extraida' : this.choice());
  readonly isTeti = computed(() => this.kind() === 'teti');
  readonly showStopwatch = computed(() => this.isTeti() && !this.isEdit());
  readonly showForm = computed(() => !this.isTeti() || this.manual() || this.isEdit());
  readonly showWhen = computed(() => this.manual() || this.isEdit());
  readonly title = computed(() =>
    this.isEdit() ? 'Editar toma'
    : this.isTeti() ? 'Toma de teti: carga manual'
    : this.kind() === 'formula' ? 'Toma de leche de fórmula' : 'Leche de pecho extraída');
  readonly saveLabel = computed(() =>
    this.isEdit() ? 'Guardar cambios' : this.isTeti() || this.manual() ? 'Guardar toma' : 'Registrar ahora');
  readonly manualLabel = computed(() =>
    this.isTeti() ? (this.manual() ? 'Ocultar carga manual' : 'Cargar a mano')
    : (this.manual() ? 'Usar fecha de hoy' : 'Fue en otro momento'));
  readonly extractLabel = computed(() => (this.extract() ? 'Volver al cronómetro' : 'Cargar leche extraída (ml)'));

  constructor() {
    this.resetForm();
    // Cuando el Resumen pide editar una toma, completar el formulario con sus datos.
    effect(() => {
      const f = this.editing();
      if (f) untracked(() => {
        const v = fieldsFrom(f);
        this.choice.set(v.choice); this.extract.set(v.extract); this.manual.set(false);
        this.date.set(v.date); this.start.set(v.start);
        this.m1.set(v.m1); this.m2.set(v.m2); this.ml.set(v.ml);
        this.msg.set('');
      });
    });
  }

  cancelEdit(): void {
    this.edit.clear();
    this.resetForm();
  }

  say(t: string, ms = 3500): void {
    clearTimeout(this.msgTimer);
    this.msg.set(t);
    if (ms) this.msgTimer = setTimeout(() => this.msg.set(''), ms);
  }

  setChoice(c: Choice): void { this.choice.set(c); this.manual.set(false); this.extract.set(false); }
  toggleManual(): void { this.manual.update(v => !v); }
  toggleExtract(): void { this.extract.update(v => !v); this.manual.set(false); }

  /** Cada vez que la persona escribe: guardamos el valor y "olvidamos" el id pendiente. */
  field(sig: WritableSignal<string>, ev: Event): void {
    sig.set((ev.target as HTMLInputElement).value);
    this.pendingId = null;
  }

  resetForm(): void {
    const n = new Date();
    this.choice.set('teti'); this.manual.set(false); this.extract.set(false);
    this.date.set(ymd(n)); this.start.set(hhmm(n));
    this.m1.set(''); this.m2.set(''); this.ml.set('');
    this.pendingId = null;
  }

  async submit(ev: Event): Promise<void> {
    ev.preventDefault();                 // que el navegador no recargue la página al enviar
    if (this.saving()) return;
    const r = buildEntry({
      kind: this.kind(), manual: this.manual() || this.isEdit(), date: this.date(), start: this.start(),
      m1: this.m1(), m2: this.m2(), ml: this.ml(),
    }, new Date());
    if (!r.ok) { this.say(r.error); return; }

    const editing = this.editing();
    this.saving.set(true);
    try {
      if (editing) {
        await this.api.updateFeeding({ id: editing.id, ...r.feeding });   // PUT: misma toma, datos nuevos
      } else {
        this.pendingId ??= newId();
        try {
          await this.api.addFeeding({ id: this.pendingId, ...r.feeding });
        } catch (e) {
          if (statusOf(e) !== 409) throw e;   // 409: ya se había guardado en un intento anterior
        }
      }
      this.edit.clear();
      this.resetForm();
      await this.data.load();
      this.say(editing ? 'Toma actualizada ✓' : 'Toma guardada ✓', 2500);
    } catch {
      this.say('No se pudo guardar. Revisá la conexión e intentá de nuevo.', 0);
    } finally {
      this.saving.set(false);
    }
  }
}

import { Component, ElementRef, WritableSignal, computed, effect, inject, signal, untracked } from '@angular/core';

import { DataService } from '../core/data.service';
import { EditService } from '../core/edit.service';
import { type EntryField, buildEntry, fieldsFrom } from '../core/entry-form';
import { FeedingType, hhmm, ymd } from '../core/feeding';
import { newId } from '../core/ids';
import { NotifyService, goToField } from '../core/notify.service';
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
  private readonly data = inject(DataService);
  private readonly edit = inject(EditService);
  private readonly notify = inject(NotifyService);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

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
  /** Error de cada campo (texto bajo el campo y borde rojo). Vacío = todo bien. */
  readonly errors = signal<Partial<Record<EntryField, string>>>({});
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
        this.msg.set(''); this.errors.set({});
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

  // Al cambiar de modo, los errores de antes ya no corresponden: se borran.
  setChoice(c: Choice): void { this.choice.set(c); this.manual.set(false); this.extract.set(false); this.errors.set({}); }
  toggleManual(): void { this.manual.update(v => !v); this.errors.set({}); }
  toggleExtract(): void { this.extract.update(v => !v); this.manual.set(false); this.errors.set({}); }

  /**
   * Cada vez que la persona escribe: guardamos el valor, "olvidamos" el id pendiente
   * y le sacamos el rojo a ese campo (ya lo está corrigiendo).
   */
  field(sig: WritableSignal<string>, ev: Event, name: EntryField): void {
    sig.set((ev.target as HTMLInputElement).value);
    this.pendingId = null;
    if (this.errors()[name]) this.errors.update(e => ({ ...e, [name]: undefined }));
  }

  resetForm(): void {
    const n = new Date();
    this.choice.set('teti'); this.manual.set(false); this.extract.set(false);
    this.date.set(ymd(n)); this.start.set(hhmm(n));
    this.m1.set(''); this.m2.set(''); this.ml.set('');
    this.errors.set({});
    this.pendingId = null;
  }

  async submit(ev: Event): Promise<void> {
    ev.preventDefault();                 // que el navegador no recargue la página al enviar
    if (this.saving()) return;
    const r = buildEntry({
      kind: this.kind(), manual: this.manual() || this.isEdit(), date: this.date(), start: this.start(),
      m1: this.m1(), m2: this.m2(), ml: this.ml(),
    }, new Date());
    if (!r.ok) {
      // Todos los campos con problema en rojo; scroll y foco al primero (antes de cualquier await,
      // para que en iPhone se abra el teclado), y el aviso abajo.
      this.errors.set(Object.fromEntries(r.errors.map(e => [e.field, e.error])));
      this.msg.set('');
      goToField(this.host.querySelector<HTMLElement>(`#f-${r.field}`));
      void this.notify.toast(r.error);
      return;
    }
    this.errors.set({});

    const editing = this.editing();
    if (!editing) this.pendingId ??= newId();
    const f = { id: editing ? editing.id : this.pendingId!, ...r.feeding };
    this.saving.set(true);
    try {
      // Pasa por la cola: si no hay conexión, queda guardada en el celular y se manda sola después.
      const res = await this.data.saveFeeding(f, !editing);
      if (res === 'rejected') {
        const t = 'El servidor rechazó los datos. Revisalos e intentá de nuevo.';
        this.say(t, 0);
        void this.notify.toast(t);
        return;
      }
      this.edit.clear();
      this.resetForm();
      const base = res === 'queued' ? 'Guardada en el celular ✓ Se envía sola cuando vuelva la conexión.'
        : editing ? 'Toma actualizada ✓' : 'Toma guardada ✓';
      this.say(r.note ? `${base} ${r.note}` : base, r.note || res === 'queued' ? 6000 : 2500);
    } finally {
      this.saving.set(false);
    }
  }
}

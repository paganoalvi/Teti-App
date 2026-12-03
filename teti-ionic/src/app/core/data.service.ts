import { Injectable, computed, inject, signal } from '@angular/core';

import { ApiService, Weight, statusOf } from './api.service';
import { BabyStore } from './baby.store';
import { EditService } from './edit.service';
import { Feeding } from './feeding';
import { applyPending } from './outbox';
import { OutboxService, SaveResult } from './outbox.service';
import { StopwatchStore } from './stopwatch.store';

/**
 * Las tomas y pesos del bebé.
 * - Lo que mandó el servidor se guarda en serverFeedings/serverWeights.
 * - Lo que se muestra (feedings/weights) es eso MÁS los cambios pendientes de la cola:
 *   así una toma cargada sin conexión aparece enseguida, marcada como pendiente.
 * - Se refresca cada 10 s, al volver a la app y al recuperar la conexión; antes de
 *   refrescar, intenta mandar lo que haya en la cola.
 */
@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly api = inject(ApiService);
  private readonly store = inject(BabyStore);
  private readonly stopwatch = inject(StopwatchStore);
  private readonly edit = inject(EditService);
  readonly outbox = inject(OutboxService);

  private readonly serverFeedings = signal<Feeding[]>([]);
  private readonly serverWeights = signal<Weight[]>([]);

  private readonly fView = computed(() =>
    applyPending(this.serverFeedings(), this.outbox.ops(), 'feeding', this.store.code()));
  private readonly wView = computed(() =>
    applyPending(this.serverWeights(), this.outbox.ops(), 'weight', this.store.code()));

  readonly feedings = computed(() => this.fView().list);
  readonly weights = computed(() => this.wView().list);
  /** ids de tomas y pesos que todavía no llegaron al servidor. */
  readonly pendingFeedings = computed(() => this.fView().pending);
  readonly pendingWeights = computed(() => this.wView().pending);

  readonly offline = signal(false);
  /** Mensaje para la bienvenida cuando el código dejó de valer (por ejemplo, bebé borrado). */
  readonly kicked = signal('');

  private timer?: ReturnType<typeof setInterval>;
  private readonly onVisible = () => { if (!document.hidden) void this.load(); };
  private readonly onOnline = () => void this.load();

  start(): void {
    this.stop();
    void this.load();
    this.timer = setInterval(() => { if (!document.hidden) void this.load(); }, 10_000);
    document.addEventListener('visibilitychange', this.onVisible);
    window.addEventListener('online', this.onOnline);     // el celular avisa cuando vuelve la red
  }

  stop(): void {
    clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.onVisible);
    window.removeEventListener('online', this.onOnline);
  }

  async load(): Promise<void> {
    if (!this.store.baby()) return;
    await this.outbox.flush();            // primero, mandar lo pendiente
    try {
      this.serverFeedings.set(await this.api.feedings());
      this.offline.set(false);
    } catch (e) {
      if (statusOf(e) === 401) { this.leave('El código de este bebé ya no es válido.'); return; }
      this.offline.set(true);
    }
    try { this.serverWeights.set(await this.api.weights()); } catch { /* se reintenta en el próximo refresco */ }
  }

  /* ---- Guardar y borrar: siempre pasan por la cola ---- */
  async saveFeeding(f: Feeding, isNew: boolean): Promise<SaveResult> {
    return this.after(await this.outbox.push('feeding', isNew ? 'add' : 'update', f.id, f));
  }
  async deleteFeeding(id: string): Promise<SaveResult> {
    return this.after(await this.outbox.push('feeding', 'delete', id));
  }
  async saveWeight(w: Weight, isNew: boolean): Promise<SaveResult> {
    return this.after(await this.outbox.push('weight', isNew ? 'add' : 'update', w.id, w));
  }
  async deleteWeight(id: string): Promise<SaveResult> {
    return this.after(await this.outbox.push('weight', 'delete', id));
  }

  private async after(r: SaveResult): Promise<SaveResult> {
    if (r === 'sent') await this.load();          // traer el estado real del servidor
    else if (r === 'queued') this.offline.set(true);
    return r;
  }

  /** Cerrar sesión en este dispositivo. */
  leave(msg = ''): void {
    const code = this.store.code();
    this.stop();
    if (code) this.outbox.dropCode(code);   // lo no enviado de este bebé se descarta
    this.store.set(null);
    this.stopwatch.reset();                 // un cronómetro a medias no pasa al próximo bebé
    this.edit.clear();
    this.serverFeedings.set([]);
    this.serverWeights.set([]);
    this.offline.set(false);
    this.kicked.set(msg);
  }
}

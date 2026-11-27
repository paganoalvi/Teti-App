import { Injectable, inject, signal } from '@angular/core';

import { ApiService, Weight, statusOf } from './api.service';
import { BabyStore } from './baby.store';
import { EditService } from './edit.service';
import { Feeding } from './feeding';
import { StopwatchStore } from './stopwatch.store';

/**
 * Las tomas y pesos del bebé, traídos del servidor.
 * Igual que la web actual: se refrescan cada 10 s y al volver a la app.
 */
@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly api = inject(ApiService);
  private readonly store = inject(BabyStore);
  private readonly stopwatch = inject(StopwatchStore);
  private readonly edit = inject(EditService);

  readonly feedings = signal<Feeding[]>([]);
  readonly weights = signal<Weight[]>([]);
  readonly offline = signal(false);
  /** Mensaje para la bienvenida cuando el código dejó de valer (por ejemplo, bebé borrado). */
  readonly kicked = signal('');

  private timer?: ReturnType<typeof setInterval>;
  private readonly onVisible = () => { if (!document.hidden) void this.load(); };

  start(): void {
    this.stop();
    void this.load();
    this.timer = setInterval(() => { if (!document.hidden) void this.load(); }, 10_000);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  stop(): void {
    clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.onVisible);
  }

  async load(): Promise<void> {
    if (!this.store.baby()) return;
    try {
      this.feedings.set(await this.api.feedings());
      this.offline.set(false);
    } catch (e) {
      if (statusOf(e) === 401) { this.leave('El código de este bebé ya no es válido.'); return; }
      this.offline.set(true);
    }
    try { this.weights.set(await this.api.weights()); } catch { /* se reintenta en el próximo refresco */ }
  }

  /** Cerrar sesión en este dispositivo. */
  leave(msg = ''): void {
    this.stop();
    this.store.set(null);
    this.stopwatch.reset();
    this.edit.clear();     // un cronómetro a medias no pasa al próximo bebé (igual que la web)
    this.feedings.set([]);
    this.weights.set([]);
    this.offline.set(false);
    this.kicked.set(msg);
  }
}

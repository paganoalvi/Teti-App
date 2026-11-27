import { Injectable, computed, signal } from '@angular/core';

import { Feeding } from './feeding';
import { newId } from './ids';
import * as sw from './stopwatch';

const KEY = 'teti-timer-v1';   // misma clave y formato que la web actual

/**
 * Estado del cronómetro, guardado en el dispositivo en cada cambio.
 * Mientras corre, "now" se actualiza 4 veces por segundo y todo lo que depende
 * de él (el reloj, las vueltas) se redibuja solo.
 */
@Injectable({ providedIn: 'root' })
export class StopwatchStore {
  readonly state = signal<sw.Stopwatch>(this.read());
  private readonly now = signal(Date.now());

  readonly running = computed(() => sw.isRunning(this.state()));
  readonly elapsedMs = computed(() => sw.elapsed(this.state(), this.now()));
  readonly clockText = computed(() => sw.clock(this.elapsedMs()));
  readonly mainLabel = computed(() => (this.running() ? 'Pausar' : this.elapsedMs() ? 'Reanudar' : 'Iniciar'));
  readonly canLap = computed(() => sw.canLap(this.state(), this.now()));
  readonly rows = computed(() => sw.lapRows(this.state(), this.now()));

  constructor() {
    setInterval(() => { if (this.running() && !document.hidden) this.now.set(Date.now()); }, 250);
    document.addEventListener('visibilitychange', () => this.now.set(Date.now()));
    // Si otra pestaña de la misma app cambia el cronómetro, esta se entera.
    window.addEventListener('storage', e => { if (e.key === KEY) this.state.set(sw.parse(e.newValue)); });
  }

  toggle(): void { this.commit(sw.toggle(this.state(), Date.now())); }
  lap(): void { this.commit(sw.lap(this.state(), Date.now())); }
  reset(): void { this.commit(sw.blank()); }

  /** La toma a guardar (o null si es muy corta). Fija un id que se reusa en los reintentos. */
  prepareSave(): Feeding | null {
    let s = this.state();
    if (!s.saveId) s = { ...s, saveId: newId() };
    const f = sw.toFeeding(s, Date.now(), s.saveId!);
    if (f) this.commit(s);
    return f;
  }

  private read(): sw.Stopwatch {
    try { return sw.parse(localStorage.getItem(KEY)); } catch { return sw.blank(); }
  }

  private commit(s: sw.Stopwatch): void {
    this.state.set(s);
    this.now.set(Date.now());
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* modo privado */ }
  }
}

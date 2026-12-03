import { Injectable, computed, inject, signal } from '@angular/core';

import { ApiService, Weight, statusOf } from './api.service';
import { BabyStore } from './baby.store';
import { Feeding } from './feeding';
import { newId } from './ids';
import { Entity, Op, OpKind, enqueue, outcomeFor, parseOps } from './outbox';

const KEY = 'teti-outbox-v1';

export type SaveResult = 'sent' | 'queued' | 'rejected';

/**
 * La cola de cambios pendientes, guardada en el celular (localStorage) para que no se
 * pierda aunque se cierre la app. Manda los cambios en orden, de a uno.
 */
@Injectable({ providedIn: 'root' })
export class OutboxService {
  private readonly api = inject(ApiService);
  private readonly store = inject(BabyStore);

  readonly ops = signal<Op[]>(this.read());
  /** Cambios del bebé actual que todavía no llegaron al servidor. */
  readonly count = computed(() => this.ops().filter(o => o.code === this.store.code()).length);

  private inFlight: string | null = null;
  private flushing: Promise<void> | null = null;
  private readonly dropped = new Set<string>();

  /** Anota un cambio, intenta mandarlo y dice cómo terminó. */
  async push(entity: Entity, kind: OpKind, id: string, payload?: Feeding | Weight): Promise<SaveResult> {
    const code = this.store.code();
    if (!code) return 'rejected';
    const op: Op = { opId: newId(), code, entity, kind, id, payload, ts: Date.now() };
    this.write(enqueue(this.ops(), op, this.inFlight));
    await this.flush();
    if (this.dropped.has(op.opId)) return 'rejected';
    return this.ops().some(o => o.opId === op.opId) ? 'queued' : 'sent';
  }

  /** Manda todo lo pendiente del bebé actual. Si ya se está mandando, espera a que termine. */
  flush(): Promise<void> {
    this.flushing ??= this.run().finally(() => { this.flushing = null; });
    return this.flushing;
  }

  /** Al cerrar sesión: se descartan los pendientes de ese bebé. */
  dropCode(code: string): void {
    this.write(this.ops().filter(o => o.code !== code));
  }

  private async run(): Promise<void> {
    for (;;) {
      const code = this.store.code();
      const next = this.ops().find(o => o.code === code);
      if (!next) return;
      this.inFlight = next.opId;
      try {
        await this.send(next);
        this.remove(next.opId);
      } catch (e) {
        const out = outcomeFor(next.kind, statusOf(e));
        if (out === 'retry' || out === 'stop') return;      // se reintenta más tarde
        if (out === 'drop') this.dropped.add(next.opId);
        this.remove(next.opId);                              // 'done' o 'drop'
      } finally {
        this.inFlight = null;
      }
    }
  }

  private send(o: Op): Promise<unknown> {
    if (o.entity === 'feeding') {
      if (o.kind === 'add') return this.api.addFeeding(o.payload as Feeding);
      if (o.kind === 'update') return this.api.updateFeeding(o.payload as Feeding);
      return this.api.deleteFeeding(o.id);
    }
    if (o.kind === 'add') return this.api.addWeight(o.payload as Weight);
    if (o.kind === 'update') return this.api.updateWeight(o.payload as Weight);
    return this.api.deleteWeight(o.id);
  }

  private remove(opId: string): void {
    this.write(this.ops().filter(o => o.opId !== opId));
  }

  private read(): Op[] {
    try { return parseOps(localStorage.getItem(KEY)); } catch { return []; }
  }

  private write(ops: Op[]): void {
    this.ops.set(ops);
    try { localStorage.setItem(KEY, JSON.stringify(ops)); } catch { /* modo privado */ }
  }
}

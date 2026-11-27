import { Injectable, computed, signal } from '@angular/core';

import { Baby } from './api.service';

const KEY = 'teti-baby-v1';   // misma clave que la web actual: { name, code }

function read(): Baby | null {
  try {
    const b = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return b && typeof b.code === 'string' ? { name: String(b.name ?? ''), code: b.code } : null;
  } catch {
    return null;
  }
}

/** El bebé de este dispositivo (o null si todavía no entró nadie). */
@Injectable({ providedIn: 'root' })
export class BabyStore {
  readonly baby = signal<Baby | null>(read());
  readonly code = computed(() => this.baby()?.code ?? null);

  set(b: Baby | null): void {
    this.baby.set(b ? { name: b.name, code: b.code } : null);
    try {
      if (b) localStorage.setItem(KEY, JSON.stringify({ name: b.name, code: b.code }));
      else localStorage.removeItem(KEY);
    } catch { /* modo privado: queda solo en memoria */ }
  }
}

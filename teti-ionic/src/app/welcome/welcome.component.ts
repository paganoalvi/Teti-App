import { Component, inject, signal } from '@angular/core';

import { ApiService, Baby, statusOf } from '../core/api.service';
import { BabyStore } from '../core/baby.store';
import { DataService } from '../core/data.service';

/** Pantalla inicial: crear un bebé o unirse con un código. */
@Component({
  selector: 'app-welcome',
  templateUrl: 'welcome.component.html',
  styles: [`.btn { width: 100%; }`],
})
export class WelcomeComponent {
  private readonly api = inject(ApiService);
  private readonly store = inject(BabyStore);
  private readonly data = inject(DataService);

  readonly msg = signal(this.data.kicked());
  readonly busy = signal(false);
  readonly joinCode = signal('');

  constructor() {
    // Enlace de invitación: https://.../#codigo=XXXX-XXXX (igual que la web actual)
    const m = location.hash.match(/codigo=([\w-]+)/i);
    if (m) {
      this.joinCode.set(m[1]);
      history.replaceState(null, '', location.pathname + location.search);
      this.msg.set('Tenés una invitación: tocá “Unirme” para entrar.');
    }
  }

  async create(name: string): Promise<void> {
    this.busy.set(true);
    try {
      this.enter(await this.api.createBaby(name.trim()));
    } catch {
      this.msg.set('No se pudo crear el bebé. Revisá la conexión.');
    } finally {
      this.busy.set(false);
    }
  }

  async join(code: string): Promise<void> {
    code = code.trim();
    if (!code) { this.msg.set('Escribí el código.'); return; }
    this.busy.set(true);
    try {
      this.enter(await this.api.getBaby(code));
    } catch (e) {
      const s = statusOf(e);
      this.msg.set(s === 401 ? 'Ese código no existe. Revisalo e intentá de nuevo.'
        : s === 429 ? 'Demasiados intentos. Esperá unos minutos.'
        : 'No se pudo conectar con el servidor.');
    } finally {
      this.busy.set(false);
    }
  }

  private enter(b: Baby): void {
    this.data.kicked.set('');
    this.store.set(b);   // al cambiar el bebé, la página principal se entera sola (signal)
  }
}

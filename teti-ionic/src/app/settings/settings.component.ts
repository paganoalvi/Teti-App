import { Component, inject, model, signal } from '@angular/core';
import { IonContent, IonModal } from '@ionic/angular';

import { ApiService, statusOf } from '../core/api.service';
import { BabyStore } from '../core/baby.store';
import { DataService } from '../core/data.service';

import { HelpComponent } from './help.component';

type View = 'main' | 'help' | 'info';

/**
 * Configuración: datos del bebé, copiar el código, cambiar el nombre, cerrar sesión,
 * borrar el bebé, ayuda e información del proyecto.
 *
 * model(): como input(), pero de ida y vuelta. La página la usa con [(open)]="settingsOpen":
 * la página la abre poniendo true, y este componente la cierra poniendo false.
 */
@Component({
  selector: 'app-settings',
  templateUrl: 'settings.component.html',
  styleUrls: ['settings.component.scss'],
  imports: [IonModal, IonContent, HelpComponent],
})
export class SettingsComponent {
  readonly store = inject(BabyStore);
  private readonly api = inject(ApiService);
  private readonly data = inject(DataService);

  readonly open = model(false);
  readonly view = signal<View>('main');
  readonly copied = signal(false);
  readonly copyMsg = signal('');
  readonly busy = signal(false);

  close(): void {
    this.open.set(false);
    this.view.set('main');
    this.copyMsg.set('');
  }

  /* ---- Copiar el código ---- */
  async copy(ev: Event): Promise<void> {
    const code = this.store.baby()?.code ?? '';
    // El plan B de copiar necesita un lugar DENTRO de la ventana abierta: el ion-content del botón.
    const box = (ev.currentTarget as HTMLElement).closest('ion-content') ?? document.body;
    if (await copyText(code, box)) {
      this.copied.set(true);
      this.copyMsg.set('');
      setTimeout(() => this.copied.set(false), 1800);
    } else {
      this.copyMsg.set('No se pudo copiar solo. Mantené presionado el código y elegí “Copiar”.');
    }
  }

  /* ---- Nombre, sesión y borrado ---- */
  async rename(): Promise<void> {
    const b = this.store.baby();
    if (!b) return;
    const n = (prompt('Nombre del bebé', b.name) || '').trim();
    if (!n) return;
    try {
      const r = await this.api.renameBaby(n);
      this.store.set({ name: r.name, code: r.code });
    } catch {
      alert('No se pudo cambiar el nombre. Revisá la conexión.');
    }
  }

  leave(): void {
    const n = this.data.outbox.count();
    const lost = n ? `Hay ${n === 1 ? '1 cambio que todavía no se envió y se va a perder' : n + ' cambios que todavía no se enviaron y se van a perder'}. ` : '';
    if (!confirm(lost + 'Vas a cerrar sesión en este celular. Para volver a entrar vas a necesitar su código. ¿Seguro?')) return;
    this.close();
    this.data.leave();
  }

  async deleteBaby(): Promise<void> {
    const b = this.store.baby();
    if (!b) return;
    const ok = confirm(
      `Vas a borrar a ${b.name} y TODAS sus tomas y pesos del servidor. No se puede deshacer, ` +
      'y nadie más va a poder entrar con este código. Antes, si querés, descargá una copia de seguridad desde el Resumen. ¿Seguir?');
    if (!ok) return;
    if ((prompt('Para confirmar, escribí BORRAR') || '').trim().toUpperCase() !== 'BORRAR') return;

    this.busy.set(true);
    try {
      await this.api.deleteBaby();
    } catch (e) {
      // 401: el código ya no existía (por ejemplo, lo borró otra persona): igual salimos.
      if (statusOf(e) !== 401) {
        alert('No se pudo borrar. Revisá la conexión e intentá de nuevo.');
        this.busy.set(false);
        return;
      }
    }
    this.busy.set(false);
    this.close();
    this.data.leave('Se borró el bebé y todos sus datos.');
  }
}

/**
 * Copia un texto. navigator.clipboard solo existe con HTTPS (o localhost); si no está,
 * se usa un <textarea> temporal dentro de la ventana abierta (el resto de la página
 * queda "inerte" mientras hay una ventana modal y ahí no se puede seleccionar nada).
 */
async function copyText(t: string, box: Element): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(t); return true; }
  } catch { /* probamos el plan B */ }
  const a = document.createElement('textarea');
  a.value = t;
  a.setAttribute('readonly', '');
  a.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
  box.appendChild(a);
  a.focus(); a.select(); a.setSelectionRange(0, t.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* sin plan C */ }
  a.remove();
  return ok;
}

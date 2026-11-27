import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

/**
 * Actualizaciones de la PWA.
 * El service worker guarda la app en el celular para que abra rápido y sin conexión.
 * Cuando subimos una versión nueva al servidor, la descarga en segundo plano y avisa
 * "VERSION_READY": mostramos un aviso y, al tocarlo, recargamos con la versión nueva.
 * (En desarrollo, con ionic serve, el service worker está apagado: acá no pasa nada.)
 */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  // optional: en las pruebas automáticas no hay service worker, y no tiene que fallar.
  private readonly sw = inject(SwUpdate, { optional: true });
  readonly ready = signal(false);

  constructor() {
    if (!this.sw?.isEnabled) return;
    this.sw.versionUpdates.subscribe(ev => {
      if (ev.type === 'VERSION_READY') this.ready.set(true);
    });
    // Buscar versión nueva al volver a la app y cada 30 minutos.
    const check = () => { if (!document.hidden) this.sw!.checkForUpdate().catch(() => {}); };
    document.addEventListener('visibilitychange', check);
    setInterval(check, 30 * 60_000);
  }

  apply(): void {
    // Pasar a la versión nueva y recargar la página para usarla.
    this.sw?.activateUpdate().finally(() => location.reload());
  }
}

import { Injectable, inject } from '@angular/core';
import { ToastController } from '@ionic/angular';

/**
 * Avisos flotantes (toast de Ionic), para que la app nunca se quede callada cuando no puede
 * guardar: el mensaje se ve aunque el formulario quede lejos del principio de la página.
 * Van ARRIBA: al llevar el foco a un campo se abre el teclado, y un aviso abajo quedaría tapado.
 */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  private readonly toasts = inject(ToastController);
  private current?: HTMLIonToastElement;

  /**
   * Muestra un aviso 3,5 s arriba. Si había otro, lo reemplaza (no se apilan).
   * Es asíncrono: quien lo llama NO debe esperarlo antes de hacer foco en un campo.
   */
  async toast(message: string, kind: 'error' | 'info' = 'error'): Promise<void> {
    const prev = this.current;
    this.current = await this.toasts.create({
      message, duration: 3500, position: 'top', cssClass: `teti-toast ${kind}`,
      // Lectores de pantalla: un error se anuncia enseguida; un aviso, cuando haya pausa.
      htmlAttributes: { role: kind === 'error' ? 'alert' : 'status' },
    });
    prev?.dismiss().catch(() => {});
    await this.current.present();
  }
}

/**
 * Lleva a la persona hasta un campo con error: lo centra en la pantalla y le da el foco
 * (en el celular, eso abre el teclado). Llamarla ANTES de cualquier `await`: en iPhone el
 * teclado solo se abre si el foco se pide durante el toque mismo.
 */
export function goToField(el: HTMLElement | null | undefined): void {
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

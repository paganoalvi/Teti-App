import { Injectable, computed, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

const KEY = 'teti-theme';                                          // misma clave que la web actual
const BAR_COLOR: Record<Theme, string> = { light: '#fdf6ec', dark: '#0f0e13' };

/**
 * Servicio del tema claro/oscuro.
 * - "Servicio" = una clase que Angular crea UNA sola vez y comparte con todos los
 *   componentes que la piden (providedIn: 'root').
 * - "signal" = un valor que avisa cuando cambia: la pantalla se actualiza sola.
 * El tema inicial ya lo puso el script de index.html; acá solo lo leemos.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<Theme>(
    document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light',
  );
  readonly isDark = computed(() => this.theme() === 'dark');

  constructor() {
    this.apply(this.theme());
  }

  toggle(): void {
    const t: Theme = this.isDark() ? 'light' : 'dark';
    this.theme.set(t);
    this.apply(t);
    try { localStorage.setItem(KEY, t); } catch { /* modo privado: no se guarda y listo */ }
  }

  private apply(t: Theme): void {
    const root = document.documentElement;
    root.setAttribute('data-theme', t);                  // nuestros colores (teti.scss)
    root.classList.toggle('ion-palette-dark', t === 'dark'); // los de los componentes de Ionic
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', BAR_COLOR[t]);
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { IonContent, IonHeader, IonLabel, IonSegment, IonSegmentButton } from '@ionic/angular';
import type { SegmentCustomEvent } from '@ionic/angular';

import { ThemeService } from '../core/theme.service';

type Tab = 'entry' | 'weight' | 'stats';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  // Componente "standalone": declara acá los componentes de Ionic que usa su plantilla.
  imports: [IonHeader, IonContent, IonSegment, IonSegmentButton, IonLabel],
})
export class HomePage {
  // inject(): le pide a Angular la instancia compartida del servicio.
  readonly theme = inject(ThemeService);

  readonly tab = signal<Tab>('entry');
  readonly babyName = signal('');      // se completa en el paso de la bienvenida

  readonly themeLabel = computed(() =>
    this.theme.isDark() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');

  onTab(ev: SegmentCustomEvent): void {
    this.tab.set((ev.detail.value as Tab) ?? 'entry');
  }
}

import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { IonContent, IonHeader, IonLabel, IonSegment, IonSegmentButton } from '@ionic/angular';
import type { SegmentCustomEvent } from '@ionic/angular';

import { BabyStore } from '../core/baby.store';
import { DataService } from '../core/data.service';
import { heroState } from '../core/feeding';
import { ThemeService } from '../core/theme.service';
import { EntryComponent } from '../entry/entry.component';
import { WeightComponent } from '../weight/weight.component';
import { WelcomeComponent } from '../welcome/welcome.component';

type Tab = 'entry' | 'weight' | 'stats';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [IonHeader, IonContent, IonSegment, IonSegmentButton, IonLabel, WelcomeComponent, EntryComponent, WeightComponent],
})
export class HomePage {
  readonly theme = inject(ThemeService);
  readonly store = inject(BabyStore);
  readonly data = inject(DataService);

  readonly tab = signal<Tab>('entry');
  readonly babyName = computed(() => this.store.baby()?.name ?? '');
  readonly themeLabel = computed(() =>
    this.theme.isDark() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');

  /** "Ahora", actualizado cada 20 s: al cambiar, el indicador se recalcula solo. */
  private readonly now = signal(Date.now());

  /** computed(): se recalcula solo cuando cambian las tomas o "ahora". */
  readonly hero = computed(() => heroState(this.data.feedings(), this.now()));
  readonly heroStyle = computed(() => {
    const t = this.hero().tint;
    return t ? { background: `linear-gradient(135deg, ${t.a}, ${t.b})`, color: t.ink, 'border-color': t.line } : null;
  });

  constructor() {
    // effect(): corre cada vez que cambia un signal que lee. Con bebé → traer datos; sin bebé → parar.
    effect(() => {
      const hasBaby = !!this.store.baby();
      untracked(() => (hasBaby ? this.data.start() : this.data.stop()));
    });

    const tick = () => this.now.set(Date.now());
    const id = setInterval(tick, 20_000);
    document.addEventListener('visibilitychange', tick);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      this.data.stop();
    });
  }

  onTab(ev: SegmentCustomEvent): void {
    this.tab.set((ev.detail.value as Tab) ?? 'entry');
  }

  /** PROVISORIO: el engranaje cierra sesión. En la fase 3 abre la configuración completa. */
  settings(): void {
    if (!this.store.baby()) return;
    if (confirm('Vas a cerrar sesión en este dispositivo. Para volver a entrar vas a necesitar el código. ¿Seguro?')) {
      this.data.leave();
    }
  }
}

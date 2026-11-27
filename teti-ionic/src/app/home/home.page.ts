import { Component, DestroyRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { IonContent, IonHeader, IonLabel, IonSegment, IonSegmentButton } from '@ionic/angular';
import type { SegmentCustomEvent } from '@ionic/angular';

import { BabyStore } from '../core/baby.store';
import { DataService } from '../core/data.service';
import { EditService } from '../core/edit.service';
import { heroState } from '../core/feeding';
import { ThemeService } from '../core/theme.service';
import { UpdateService } from '../core/update.service';
import { EntryComponent } from '../entry/entry.component';
import { SettingsComponent } from '../settings/settings.component';
import { StatsComponent } from '../stats/stats.component';
import { WeightComponent } from '../weight/weight.component';
import { WelcomeComponent } from '../welcome/welcome.component';

type Tab = 'entry' | 'weight' | 'stats';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [IonHeader, IonContent, IonSegment, IonSegmentButton, IonLabel, WelcomeComponent, EntryComponent, WeightComponent, StatsComponent, SettingsComponent],
})
export class HomePage {
  readonly theme = inject(ThemeService);
  readonly store = inject(BabyStore);
  readonly data = inject(DataService);
  readonly update = inject(UpdateService);
  private readonly edit = inject(EditService);
  /** viewChild(): una referencia a un elemento de la plantilla; acá, el área con scroll. */
  private readonly content = viewChild(IonContent);

  readonly tab = signal<Tab>('entry');
  /** Ventana de configuración abierta o cerrada (se comparte con <app-settings> con [(open)]). */
  readonly settingsOpen = signal(false);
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

    // "Editar" en el Resumen: ir a la pestaña que corresponde y subir al principio.
    effect(() => {
      const target: Tab | null = this.edit.feeding() ? 'entry' : this.edit.weight() ? 'weight' : null;
      if (target) untracked(() => { this.tab.set(target); void this.content()?.scrollToTop(300); });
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

  settings(): void {
    this.settingsOpen.set(true);
  }
}

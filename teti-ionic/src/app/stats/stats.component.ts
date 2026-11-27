import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { IonContent, IonModal } from '@ionic/angular';

import { ApiService, Weight } from '../core/api.service';
import { DataService } from '../core/data.service';
import { EditService } from '../core/edit.service';
import { Feeding, fmtDur, ymd } from '../core/feeding';
import { dayStats, fmtDate, recentOfDay, shift, sortedDesc, week } from '../core/stats';
import { weightRows } from '../core/weights';
import { BackupCardComponent } from './backup-card.component';
import { BarChartComponent } from '../shared/bar-chart.component';
import { FeedingListComponent } from '../shared/feeding-list.component';
import { LineChartComponent } from '../shared/line-chart.component';

// Colores de las barras: variables CSS de teti.scss, con un tono para modo claro y otro
// para oscuro, elegidos para que se distingan entre sí (también con daltonismo) y del fondo.
const PINK = 'var(--bar-teti)', BLUE = 'var(--bar-formula)', LILAC = 'var(--bar-extraida)';

/** Pestaña "Resumen": listas, métricas, gráficos, peso e historiales, con editar y borrar. */
@Component({
  selector: 'app-stats',
  templateUrl: 'stats.component.html',
  styleUrls: ['stats.component.scss'],
  imports: [BackupCardComponent, BarChartComponent, LineChartComponent, FeedingListComponent, NgTemplateOutlet, IonModal, IonContent],
})
export class StatsComponent {
  readonly data = inject(DataService);
  private readonly api = inject(ApiService);
  private readonly edit = inject(EditService);

  /** El día elegido. Las dos barras de navegación (lista y métricas) mueven el mismo. */
  readonly date = signal(ymd(new Date()));
  readonly isToday = computed(() => this.date() === ymd(new Date()));

  /* ---- Tomas ---- */
  readonly recent = computed(() => recentOfDay(this.data.feedings(), this.date()));
  readonly emptyText = computed(() => this.data.feedings().length
    ? 'No hay tomas este día.'
    : 'Todavía no hay tomas. Cargá la primera en la pestaña “Cargar toma”.');

  readonly fullOpen = signal(false);
  /** Historial completo agrupado por día. */
  readonly fullByDay = computed(() => {
    const groups: { day: string; items: Feeding[] }[] = [];
    for (const r of sortedDesc(this.data.feedings())) {
      const last = groups[groups.length - 1];
      if (last && last.day === r.date) last.items.push(r);
      else groups.push({ day: r.date, items: [r] });
    }
    return groups.map(g => ({ ...g, label: fmtDate(g.day) }));
  });

  /* ---- Métricas ---- */
  readonly metricsTitle = computed(() => (this.isToday() ? 'Métricas de hoy' : 'Métricas del ' + fmtDate(this.date())));
  readonly metrics = computed(() => {
    const s = dayStats(this.data.feedings(), this.date());
    return [
      { v: s.teti, l: 'Tomas de teti', c: 'p' },
      { v: s.formula, l: 'Tomas de fórmula', c: 'b' },
      { v: fmtDur(s.min), l: 'Tiempo de teti', c: 'p' },
      { v: s.ml + ' ml', l: 'Fórmula total', c: 'b' },
      { v: s.extraida, l: 'Tomas de leche extraída', c: 'l' },
      { v: s.gap !== null ? fmtDur(s.gap) : '—', l: 'Entre tomas (promedio)', c: '' },
    ];
  });

  /* ---- Gráficos ---- */
  readonly chartsTitle = computed(() => (this.isToday() ? 'Últimos 7 días' : '7 días hasta el ' + fmtDate(this.date())));
  readonly week = computed(() => {
    const w = week(this.data.feedings(), this.date());
    return {
      labels: w.labels,
      tomas: [w.stats.map(s => s.teti), w.stats.map(s => s.formula), w.stats.map(s => s.extraida)],
      min: [w.stats.map(s => s.min)],
      ml: [w.stats.map(s => s.ml), w.stats.map(s => s.mlEx)],
    };
  });
  readonly colorsTomas = [PINK, BLUE, LILAC];
  readonly colorsMin = [PINK];
  readonly colorsMl = [BLUE, LILAC];
  readonly namesTomas = ['Teti', 'Fórmula', 'Leche extraída'];
  readonly namesMin = ['Teti'];
  readonly namesMl = ['Fórmula', 'Leche extraída'];

  /* ---- Peso ---- */
  readonly weights4 = computed(() => weightRows(this.data.weights(), 4));
  readonly weightsAll = computed(() => weightRows(this.data.weights()));
  readonly wFullOpen = signal(false);

  /* ---- Navegación por días ---- */
  move(n: number): void { this.date.update(d => shift(d, n)); }
  today(): void { this.date.set(ymd(new Date())); }
  pick(ev: Event): void { this.date.set((ev.target as HTMLInputElement).value || ymd(new Date())); }

  /* ---- Editar y borrar ---- */
  editFeeding(r: Feeding): void {
    this.fullOpen.set(false);
    this.edit.editFeeding(r);        // la página cambia a "Cargar toma" y el formulario se completa
  }

  async deleteFeeding(r: Feeding): Promise<void> {
    if (!confirm('¿Borrar esta toma?')) return;
    try { await this.api.deleteFeeding(r.id); } catch { alert('No se pudo borrar. Revisá la conexión.'); return; }
    await this.data.load();
  }

  editWeight(w: Weight): void {
    this.wFullOpen.set(false);
    this.edit.editWeight(w);
  }

  async deleteWeight(w: Weight): Promise<void> {
    if (!confirm('¿Borrar este peso?')) return;
    try { await this.api.deleteWeight(w.id); } catch { alert('No se pudo borrar. Revisá la conexión.'); return; }
    await this.data.load();
  }
}

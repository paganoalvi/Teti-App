import { Component, computed, input } from '@angular/core';

import { barLayout } from '../core/stats';

/**
 * Gráfico de barras apiladas en SVG, reutilizable.
 * input(): datos que le pasa quien lo usa, como atributos:
 *   <app-bar-chart [labels]="..." [series]="..." [colors]="..." [names]="..." unit=" ml" />
 * Si cambian los datos, "layout" se recalcula y el dibujo se actualiza solo.
 * Los colores son variables CSS (var(--bar-teti)…): cambian solos con el tema claro/oscuro.
 */
@Component({
  selector: 'app-bar-chart',
  template: `
    @if (names().length > 1) {
      <div class="legend">
        @for (n of names(); track n) {
          <span><i [style.background]="colors()[$index]"></i>{{ n }}</span>
        }
      </div>
    }
    <svg [attr.viewBox]="'0 0 ' + layout().W + ' ' + layout().H" role="img" [attr.aria-label]="ariaLabel()">
      <line class="base" x1="0" [attr.x2]="layout().W" [attr.y1]="layout().H - 22" [attr.y2]="layout().H - 22" />
      @for (r of layout().rects; track $index) {
        <!-- <title> dentro de la barra: el detalle que aparece al pasar el mouse o mantener el dedo -->
        <rect [attr.x]="r.x" [attr.y]="r.y" [attr.width]="r.w" [attr.height]="r.h" rx="4" [style.fill]="r.fill">
          <title>{{ r.title }}</title>
        </rect>
      }
      @for (t of layout().texts; track $index) {
        <text [attr.x]="t.x" [attr.y]="t.y" text-anchor="middle">{{ t.text }}</text>
      }
    </svg>
  `,
  styles: [`
    svg { width: 100%; height: auto; display: block; }
    text { font-size: 10px; fill: var(--muted); font-family: inherit; }
    .base { stroke: var(--line); stroke-width: 1; }
    .legend { display: flex; flex-wrap: wrap; gap: .3rem .9rem; font-size: .8rem; color: var(--muted); margin: 0 0 .3rem; }
    .legend span { display: inline-flex; align-items: center; gap: .35rem; }
    .legend i { width: .7rem; height: .7rem; border-radius: 3px; display: inline-block; }
  `],
})
export class BarChartComponent {
  readonly labels = input.required<string[]>();
  readonly series = input.required<number[][]>();
  readonly colors = input.required<string[]>();
  readonly names = input<string[]>([]);
  readonly unit = input('');
  readonly ariaLabel = input('Gráfico de barras');

  readonly layout = computed(() =>
    barLayout(this.labels(), this.series(), this.colors(), this.unit(), this.names()));
}

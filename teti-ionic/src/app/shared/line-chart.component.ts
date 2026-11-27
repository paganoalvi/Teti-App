import { Component, computed, input } from '@angular/core';

import { Weight } from '../core/api.service';
import { lineLayout } from '../core/weights';

/** Gráfico de evolución del peso (línea en SVG). Los cálculos están en core/weights.ts. */
@Component({
  selector: 'app-line-chart',
  template: `
    @if (layout(); as g) {
      <svg [attr.viewBox]="'0 0 ' + g.W + ' ' + g.H" role="img" aria-label="Evolución del peso en kilos">
        @for (l of g.grid; track $index) {
          <line class="grid" [attr.x1]="g.L" [attr.x2]="g.W - g.R" [attr.y1]="l.y" [attr.y2]="l.y" />
          <text [attr.x]="g.L - 5" [attr.y]="l.y + 3" text-anchor="end">{{ l.label }}</text>
        }
        @for (x of g.xLabels; track $index) {
          <text [attr.x]="x.x" [attr.y]="g.H - 8" [attr.text-anchor]="x.anchor">{{ x.text }}</text>
        }
        <polyline class="line" [attr.points]="g.points" />
        @for (d of g.dots; track $index) {
          <circle class="dot" [attr.cx]="d.cx" [attr.cy]="d.cy" r="4"><title>{{ d.title }}</title></circle>
        }
        @for (v of g.vals; track $index) {
          <text class="val" [attr.x]="v.x" [attr.y]="v.y" [attr.text-anchor]="v.anchor">{{ v.text }}</text>
        }
      </svg>
    }
  `,
  styles: [`
    svg { width: 100%; height: auto; display: block; }
    text { font-size: 10px; fill: var(--muted); font-family: inherit; }
    text.val { fill: var(--ink); font-weight: 700; }
    .grid { stroke: var(--line); stroke-width: 1; }
    .line { fill: none; stroke: var(--blue-ink); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; }
    .dot { fill: var(--card); stroke: var(--blue-ink); stroke-width: 2.5; }
  `],
})
export class LineChartComponent {
  readonly weights = input.required<Weight[]>();
  readonly layout = computed(() => lineLayout(this.weights()));
}

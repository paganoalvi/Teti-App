import { Component, computed, input, output } from '@angular/core';

import { Feeding, KIND } from '../core/feeding';
import { fmtDate, itemText } from '../core/stats';

/**
 * Lista de tomas con "Editar" y "Borrar". Se usa en "Últimas 4 tomas" y en el historial.
 * No sabe guardar ni borrar: solo AVISA con output(); el Resumen decide qué hacer.
 * Los estilos (.list, .item, .dot) son globales, en teti.scss: también los usa la lista de pesos.
 */
@Component({
  selector: 'app-feeding-list',
  template: `
    <ul class="list">
      @for (it of rows(); track it.r.id) {
        <li class="item">
          <div [class]="'dot ' + it.r.type">{{ it.letter }}</div>
          <div class="main"><b>{{ it.main }} @if (pending().has(it.r.id)) {<em class="pend">pendiente</em>}</b><span>{{ it.day }} · {{ it.sub }}</span></div>
          <button type="button" (click)="edit.emit(it.r)">Editar</button>
          <button type="button" class="del" (click)="remove.emit(it.r)">Borrar</button>
        </li>
      }
    </ul>
  `,
})
export class FeedingListComponent {
  readonly items = input.required<Feeding[]>();
  /** ids que todavía no llegaron al servidor (se marcan como "pendiente"). */
  readonly pending = input<Set<string>>(new Set());
  readonly edit = output<Feeding>();
  readonly remove = output<Feeding>();

  readonly rows = computed(() => this.items().map(r => ({
    r, ...itemText(r), day: fmtDate(r.date), letter: KIND[r.type].letter,
  })));
}

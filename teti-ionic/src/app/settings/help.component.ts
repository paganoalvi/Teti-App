import { Component } from '@angular/core';

/**
 * Ayuda (Configuración → "?"): secciones que se abren y cierran.
 *
 * Usa <details>/<summary> de HTML: el navegador ya sabe abrirlas y cerrarlas, sin código.
 * Todas llevan name="ayuda", así al abrir una se cierra la que estaba abierta.
 *
 * Si cambian los tramos de color o las 3 h del indicador (core/feeding.ts), o los nombres
 * de los botones, actualizá también los textos de help.component.html.
 */
@Component({
  selector: 'app-help',
  templateUrl: 'help.component.html',
  styleUrls: ['help.component.scss'],
})
export class HelpComponent {}

import { Injectable, signal } from '@angular/core';

import { Weight } from './api.service';
import { Feeding } from './feeding';

/**
 * Qué se está editando. El Resumen pone acá la toma (o el peso) al tocar "Editar";
 * la página principal se entera y cambia de pestaña; el formulario se completa solo.
 * Es un servicio compartido: así dos componentes que no se conocen se "hablan".
 */
@Injectable({ providedIn: 'root' })
export class EditService {
  readonly feeding = signal<Feeding | null>(null);
  readonly weight = signal<Weight | null>(null);

  editFeeding(f: Feeding): void { this.weight.set(null); this.feeding.set(f); }
  editWeight(w: Weight): void { this.feeding.set(null); this.weight.set(w); }
  clear(): void { this.feeding.set(null); this.weight.set(null); }
}

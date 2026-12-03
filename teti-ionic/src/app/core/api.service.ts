import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../environments/environment';
import { Feeding } from './feeding';

export interface Baby { name: string; code: string; }
export interface Weight { id: string; date: string; time: string; grams: number; }

/**
 * Dónde está el API. Sale del archivo de entorno:
 *  - en desarrollo (ionic serve): el servidor de pruebas por Tailscale;
 *  - en la PWA servida por FastAPI: '' → rutas relativas, igual que la web actual.
 */
export const API_ROOT = environment.apiBase + 'api/';

/** Código HTTP de un error (401, 429…), o 0 si ni siquiera hubo respuesta (sin conexión). */
export const statusOf = (e: unknown): number => (e instanceof HttpErrorResponse ? e.status : 0);

/**
 * Todas las llamadas al servidor, en un solo lugar.
 * HttpClient devuelve "Observables" (flujos de RxJS); con firstValueFrom los convertimos
 * en Promesas para usarlos con async/await, como en app.js.
 * El código del bebé NO se agrega acá: lo pone el interceptor (baby-code.interceptor.ts).
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  createBaby(name: string): Promise<Baby> {
    return firstValueFrom(this.http.post<Baby>(API_ROOT + 'babies', { name }));
  }

  /** Sin argumento usa el bebé guardado; con código sirve para "Unirme con código". */
  getBaby(code?: string): Promise<Baby> {
    const headers = code ? { 'X-Baby-Code': code } : undefined;
    return firstValueFrom(this.http.get<Baby>(API_ROOT + 'baby', { headers }));
  }

  renameBaby(name: string): Promise<Baby> {
    return firstValueFrom(this.http.put<Baby>(API_ROOT + 'baby', { name }));
  }

  /** Borra el bebé y TODAS sus tomas y pesos en el servidor. No se puede deshacer. */
  deleteBaby(): Promise<unknown> {
    return firstValueFrom(this.http.delete(API_ROOT + 'baby'));
  }

  feedings(): Promise<Feeding[]> {
    return firstValueFrom(this.http.get<Feeding[]>(API_ROOT + 'feedings'));
  }

  /** Crea una toma. Si responde 409, ya existía una con ese id (un reintento). */
  addFeeding(f: Feeding): Promise<Feeding> {
    return firstValueFrom(this.http.post<Feeding>(API_ROOT + 'feedings', f));
  }

  /** Importa varias tomas (el servidor ignora las que ya existen con el mismo id).
   *  Va en tandas de 1000 porque el servidor acepta hasta 2000 por envío. */
  async addFeedingsBulk(rows: Feeding[]): Promise<{ received: number }> {
    let received = 0;
    for (let i = 0; i < rows.length; i += 1000) {
      const r = await firstValueFrom(
        this.http.post<{ received: number }>(API_ROOT + 'feedings/bulk', rows.slice(i, i + 1000)),
      );
      received += r.received;
    }
    return { received };
  }

  updateFeeding(f: Feeding): Promise<Feeding> {
    return firstValueFrom(this.http.put<Feeding>(API_ROOT + 'feedings/' + encodeURIComponent(f.id), f));
  }

  deleteFeeding(id: string): Promise<unknown> {
    return firstValueFrom(this.http.delete(API_ROOT + 'feedings/' + encodeURIComponent(id)));
  }

  weights(): Promise<Weight[]> {
    return firstValueFrom(this.http.get<Weight[]>(API_ROOT + 'weights'));
  }

  /** Registra un peso. Si responde 409, ya existía uno con ese id (un reintento). */
  addWeight(w: Weight): Promise<Weight> {
    return firstValueFrom(this.http.post<Weight>(API_ROOT + 'weights', w));
  }

  updateWeight(w: Weight): Promise<Weight> {
    return firstValueFrom(this.http.put<Weight>(API_ROOT + 'weights/' + encodeURIComponent(w.id), w));
  }

  deleteWeight(id: string): Promise<unknown> {
    return firstValueFrom(this.http.delete(API_ROOT + 'weights/' + encodeURIComponent(id)));
  }
}

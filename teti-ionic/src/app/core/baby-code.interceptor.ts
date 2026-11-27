import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { API_ROOT } from './api.service';
import { BabyStore } from './baby.store';

/**
 * Interceptor: una función por la que pasa CADA pedido HTTP antes de salir.
 * Le agrega la cabecera X-Baby-Code, así ningún servicio tiene que acordarse.
 *  - Solo a nuestro API (nunca le mandamos el código a otro sitio).
 *  - Si el pedido ya trae un código (al "Unirme"), no lo pisa.
 */
export const babyCodeInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_ROOT) || req.headers.has('X-Baby-Code')) return next(req);
  const code = inject(BabyStore).code();
  return next(code ? req.clone({ setHeaders: { 'X-Baby-Code': code } }) : req);
};

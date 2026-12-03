import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { babyCodeInterceptor } from './app/core/baby-code.interceptor';
import { bootstrapApplication } from '@angular/platform-browser';
import {
  RouteReuseStrategy,
  provideRouter,
  withComponentInputBinding,
  withPreloading,
  PreloadAllModules,
} from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';

import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { isDevMode } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { environment } from './environments/environment';

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular(),
    provideHttpClient(withInterceptors([babyCodeInterceptor])),
    provideRouter(routes, withPreloading(PreloadAllModules), withComponentInputBinding()),
    provideServiceWorker('ngsw-worker.js', {
      // En la APK no hay service worker: los archivos ya están dentro de la app.
      // Las versiones nuevas llegan instalando una APK nueva.
      enabled: !isDevMode() && !environment.native,
      registrationStrategy: 'registerImmediately',
    }),
  ],
});

import type { CapacitorConfig } from '@capacitor/cli';

// Configuración de la APK (Capacitor).
// appId: identificador único de la app en Android. NO cambiarlo: si cambia, Android la
// trata como otra app y hay que desinstalar la anterior (se pierde el código guardado).
const config: CapacitorConfig = {
  appId: 'ar.teti.app',
  appName: 'Teti App',
  // Carpeta con la web compilada que se copia dentro de la APK
  // (la llena `npm run build:native`).
  webDir: 'www',
  android: {
    // La app corre en https://localhost (origen ya permitido en el CORS del servidor).
    // Sin contenido http mezclado: todo va por HTTPS.
    allowMixedContent: false,
  },
};

export default config;

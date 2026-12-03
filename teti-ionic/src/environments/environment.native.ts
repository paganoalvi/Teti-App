// APK de Android (Capacitor): la app corre en https://localhost dentro del celular,
// así que el API necesita la dirección completa del servidor.
// Si cambia el servidor (o el dominio), se cambia acá y se vuelve a compilar la APK.
export const environment = {
  production: true,
  native: true,
  apiBase: 'https://access-server-01.tailb2cc78.ts.net/',
};

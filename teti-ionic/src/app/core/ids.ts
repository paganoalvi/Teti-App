/**
 * Id nuevo para una toma o un peso: un UUID (36 caracteres, letras, números y guiones,
 * entra en el formato que acepta el servidor). Se genera en el dispositivo, así un
 * reintento manda el MISMO id y el servidor responde 409 en vez de duplicar.
 */
export function newId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return crypto.randomUUID();
  // Respaldo para navegadores viejos: UUID v4 armado a mano con números aleatorios seguros.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

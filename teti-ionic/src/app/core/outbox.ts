/**
 * Cola de cambios pendientes ("outbox"): funciones puras.
 *
 * Cada cambio (agregar, editar o borrar una toma o un peso) se anota primero acá y
 * después se manda al servidor. Si no hay conexión, queda en la cola y se reintenta.
 * Mientras tanto, la pantalla muestra los datos del servidor CON los cambios
 * pendientes aplicados encima (applyPending), así la persona ve lo que cargó.
 */
import { Weight } from './api.service';
import { Feeding } from './feeding';

export type Entity = 'feeding' | 'weight';
export type OpKind = 'add' | 'update' | 'delete';

export interface Op {
  opId: string;              // identifica la operación (no la toma)
  code: string;              // bebé al que pertenece: nunca se manda a otro bebé
  entity: Entity;
  kind: OpKind;
  id: string;                // id de la toma o del peso
  payload?: Feeding | Weight;
  ts: number;
}

const same = (a: Op, b: Op) => a.code === b.code && a.entity === b.entity && a.id === b.id;

/**
 * Agrega una operación a la cola, combinándola con la que ya hubiera para el mismo dato:
 *   agregar + editar → agregar con los datos nuevos
 *   agregar + borrar → nada (nunca llegó al servidor)
 *   editar  + editar → la última edición
 *   editar  + borrar → borrar
 * Excepción: si la anterior se está enviando en este momento ("inFlight"), no se toca:
 * la nueva se pone detrás (si era "agregar", la nueva pasa a ser "editar").
 */
export function enqueue(ops: Op[], op: Op, inFlight: string | null = null): Op[] {
  let i = -1;
  for (let k = ops.length - 1; k >= 0; k--) if (same(ops[k], op)) { i = k; break; }
  if (i < 0) return [...ops, op];

  const prev = ops[i];
  if (prev.opId === inFlight) {
    return [...ops, op.kind === 'add' ? { ...op, kind: 'update' } : op];
  }
  const without = ops.filter((_, k) => k !== i);
  if (op.kind === 'delete') {
    return prev.kind === 'add' ? without : [...without.slice(0, i), op, ...without.slice(i)];
  }
  const merged: Op = prev.kind === 'add' ? { ...op, kind: 'add' } : op;
  return [...ops.slice(0, i), merged, ...ops.slice(i + 1)];
}

/** Los datos del servidor con los cambios pendientes aplicados, y qué ids están pendientes. */
export function applyPending<T extends { id: string }>(
  server: T[], ops: Op[], entity: Entity, code: string | null,
): { list: T[]; pending: Set<string> } {
  const map = new Map(server.map(x => [x.id, x] as const));
  const pending = new Set<string>();
  for (const o of ops) {
    if (o.entity !== entity || o.code !== code) continue;
    if (o.kind === 'delete') { map.delete(o.id); pending.delete(o.id); }
    else { map.set(o.id, o.payload as unknown as T); pending.add(o.id); }
  }
  return { list: [...map.values()], pending };
}

/**
 * Qué hacer cuando el servidor respondió con error a una operación.
 *   retry → sin conexión o falla pasajera: dejarla en la cola y probar más tarde
 *   done  → en realidad ya está hecho (por ejemplo, 409: esa toma ya existía)
 *   drop  → el servidor no la va a aceptar nunca: sacarla de la cola
 *   stop  → el código del bebé ya no vale: frenar todo
 */
export function outcomeFor(kind: OpKind, status: number): 'retry' | 'done' | 'drop' | 'stop' {
  if (status === 0 || status === 429 || status >= 500) return 'retry';
  if (status === 401) return 'stop';
  if (kind === 'add' && status === 409) return 'done';
  if (kind === 'delete' && status === 404) return 'done';
  return 'drop';   // 400, 404 al editar (alguien la borró), 422 (datos inválidos)…
}

/** Lee la cola guardada, descartando lo que no tenga la forma esperada. */
export function parseOps(raw: string | null): Op[] {
  try {
    const a = JSON.parse(raw ?? '[]');
    return Array.isArray(a)
      ? a.filter(o => o && typeof o.opId === 'string' && typeof o.code === 'string' && typeof o.id === 'string')
      : [];
  } catch {
    return [];
  }
}

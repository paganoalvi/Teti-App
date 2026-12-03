import { Feeding } from './feeding';
import { Op, applyPending, enqueue, outcomeFor, parseOps } from './outbox';

const toma = (id: string, ml = 90): Feeding => ({ id, date: '2026-11-27', type: 'formula', start: '10:00', ml });
let n = 0;
const op = (kind: Op['kind'], id: string, ml = 90, code = 'AAAA-BBBB'): Op =>
  ({ opId: 'op' + ++n, code, entity: 'feeding', kind, id, payload: kind === 'delete' ? undefined : toma(id, ml), ts: n });

describe('cola: combinar cambios del mismo dato', () => {
  it('agregar y después editar → un solo "agregar" con los datos nuevos', () => {
    const q = enqueue(enqueue([], op('add', 't1', 90)), op('update', 't1', 120));
    expect(q.length).toBe(1);
    expect(q[0].kind).toBe('add');
    expect((q[0].payload as Feeding).ml).toBe(120);
  });

  it('agregar y después borrar → no queda nada para mandar', () => {
    expect(enqueue(enqueue([], op('add', 't1')), op('delete', 't1'))).toEqual([]);
  });

  it('editar y después borrar → solo borrar', () => {
    const q = enqueue(enqueue([], op('update', 't1')), op('delete', 't1'));
    expect(q.map(o => o.kind)).toEqual(['delete']);
  });

  it('datos distintos no se mezclan, y se respeta el orden', () => {
    const q = enqueue(enqueue(enqueue([], op('add', 't1')), op('add', 't2')), op('update', 't1', 50));
    expect(q.map(o => o.id)).toEqual(['t1', 't2']);
    expect((q[0].payload as Feeding).ml).toBe(50);
  });

  it('si el "agregar" se está enviando, la edición va detrás como "editar"', () => {
    const add = op('add', 't1');
    const q = enqueue([add], op('update', 't1', 70), add.opId);
    expect(q.map(o => o.kind)).toEqual(['add', 'update']);
  });

  it('si el "agregar" se está enviando, un borrado va detrás', () => {
    const add = op('add', 't1');
    expect(enqueue([add], op('delete', 't1'), add.opId).map(o => o.kind)).toEqual(['add', 'delete']);
  });
});

describe('cola: lo que se ve en pantalla', () => {
  it('aplica los pendientes sobre lo del servidor y marca cuáles están pendientes', () => {
    const server = [toma('s1'), toma('s2')];
    const ops = [op('add', 'n1'), op('update', 's1', 33), op('delete', 's2')];
    const { list, pending } = applyPending(server, ops, 'feeding', 'AAAA-BBBB');
    expect(list.map(r => r.id).sort()).toEqual(['n1', 's1']);
    expect(list.find(r => r.id === 's1')!.ml).toBe(33);
    expect([...pending].sort()).toEqual(['n1', 's1']);
  });

  it('ignora los pendientes de otro bebé', () => {
    const { list } = applyPending([], [op('add', 'x', 90, 'OTRO-BEBE')], 'feeding', 'AAAA-BBBB');
    expect(list).toEqual([]);
  });
});

describe('cola: qué hacer con cada respuesta de error', () => {
  it('sin conexión o error del servidor → reintentar', () => {
    expect(outcomeFor('add', 0)).toBe('retry');
    expect(outcomeFor('add', 503)).toBe('retry');
    expect(outcomeFor('delete', 429)).toBe('retry');
  });
  it('409 al agregar o 404 al borrar → ya estaba hecho', () => {
    expect(outcomeFor('add', 409)).toBe('done');
    expect(outcomeFor('delete', 404)).toBe('done');
  });
  it('datos inválidos o editar algo que ya no existe → descartar', () => {
    expect(outcomeFor('add', 422)).toBe('drop');
    expect(outcomeFor('update', 404)).toBe('drop');
  });
  it('código inválido → frenar', () => {
    expect(outcomeFor('update', 401)).toBe('stop');
  });
});

describe('cola guardada', () => {
  it('tolera datos rotos', () => {
    expect(parseOps('basura')).toEqual([]);
    expect(parseOps('[{"opId":1}]')).toEqual([]);
    expect(parseOps(null)).toEqual([]);
  });
});

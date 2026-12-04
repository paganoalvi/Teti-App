import { TestBed } from '@angular/core/testing';

import { ALERT_MIN, TINTS } from '../core/feeding';

import { HelpComponent } from './help.component';

describe('HelpComponent', () => {
  let el: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HelpComponent] }).compileComponents();
    const fixture = TestBed.createComponent(HelpComponent);
    fixture.detectChanges();
    el = fixture.nativeElement;
  });

  it('muestra las secciones cerradas, y al abrir una se cierran las demás', () => {
    const secciones = [...el.querySelectorAll('details')];
    expect(secciones.length).toBe(7);
    expect(secciones.every(d => !d.open)).toBe(true);
    // Mismo name en todas: el navegador deja abierta solo una a la vez
    expect(secciones.every(d => d.getAttribute('name') === 'ayuda')).toBe(true);
  });

  it('dice las mismas horas que usa el indicador "Última toma"', () => {
    // Si cambian los tramos o las 3 h en core/feeding.ts, hay que actualizar la ayuda.
    const txt = el.textContent ?? '';
    expect(TINTS.map(t => t.from)).toEqual([0, 60, 120]);   // verde, naranja, rojo desde las 2 h
    expect(txt).toContain('desde las 2 h');
    expect(txt).toContain(`pasaron ${ALERT_MIN / 60} h`);
    expect(txt).toContain(`${ALERT_MIN / 60} h después del inicio`);
  });

  it('explica el peso con 3 decimales y los botones reales', () => {
    const txt = el.textContent ?? '';
    expect(txt).toContain('3 decimales');
    for (const boton of ['Cambiar de teta', 'Cargar a mano', 'Cargar leche extraída (ml)', 'Fue en otro momento']) {
      expect(txt).toContain(boton);
    }
  });
});

import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';

import { NotifyService } from '../core/notify.service';

import { EntryComponent } from './entry.component';

/** Patrón de validación en "Cargar toma": rojo + texto bajo el campo + foco + aviso. */
describe('EntryComponent: cuando no se puede guardar', () => {
  let fixture: ComponentFixture<EntryComponent>;
  let el: HTMLElement;
  const toast = vi.fn();
  const scroll = vi.fn();

  const $ = <T extends HTMLElement = HTMLInputElement>(sel: string) => el.querySelector(sel) as T;
  const render = async () => { fixture.detectChanges(); await fixture.whenStable(); };
  const clickText = async (text: string) => {
    [...el.querySelectorAll('button')].find(b => b.textContent?.trim() === text)!.click();
    await render();
  };
  const save = async () => { $<HTMLFormElement>('form').dispatchEvent(new Event('submit', { cancelable: true })); await render(); };
  const type = async (sel: string, value: string) => {
    const i = $(sel); i.value = value; i.dispatchEvent(new Event('input')); await render();
  };

  beforeEach(async () => {
    localStorage.clear();
    toast.mockClear(); scroll.mockClear();
    Element.prototype.scrollIntoView = scroll;   // jsdom no lo trae
    await TestBed.configureTestingModule({
      imports: [EntryComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: NotifyService, useValue: { toast } }],
    }).compileComponents();
    fixture = TestBed.createComponent(EntryComponent);
    el = fixture.nativeElement;
    await render();
  });

  it('teti a mano sin minutos: marca la vuelta 1, lleva el foco ahí y avisa', async () => {
    await clickText('Cargar a mano');
    await save();

    const m1 = $('#f-m1');
    expect(m1.classList).toContain('invalid');
    expect(m1.getAttribute('aria-invalid')).toBe('true');
    expect(m1.getAttribute('aria-describedby')).toBe('f-m1-err');
    expect($('#f-m1-err').textContent).toBe('Ingresá los minutos de teti');
    expect(document.activeElement).toBe(m1);
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    expect(toast).toHaveBeenCalledWith('Ingresá los minutos de teti');
  });

  it('al escribir en el campo se quita el rojo y el texto', async () => {
    await clickText('Cargar a mano');
    await save();
    await type('#f-m1', '12');

    expect($('#f-m1').classList).not.toContain('invalid');
    expect($('#f-m1').getAttribute('aria-invalid')).toBeNull();
    expect($('#f-m1-err')).toBeNull();
  });

  it('con varios errores marca todos, pero el foco va al primero', async () => {
    await clickText('Cargar a mano');
    await type('#f-date', '');
    await type('#f-m2', '500');
    await save();

    expect($('#f-date').classList).toContain('invalid');
    expect($('#f-m1').classList).toContain('invalid');
    expect($('#f-m2-err').textContent).toBe('Los minutos tienen que ser entre 1 y 180');
    expect(document.activeElement).toBe($('#f-date'));
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith('Completá la fecha y la hora');
  });

  it('mamadera sin mililitros: marca el campo de ml', async () => {
    $<HTMLInputElement>('#t-formula').click();
    await render();
    await save();

    expect($('#f-ml').classList).toContain('invalid');
    expect($('#f-ml-err').textContent).toBe('Ingresá los mililitros (de 1 a 500)');
    expect(document.activeElement).toBe($('#f-ml'));
  });

  it('al cambiar de modo se borran los errores', async () => {
    await clickText('Cargar a mano');
    await save();
    await clickText('Ocultar carga manual');
    await clickText('Cargar a mano');

    expect($('#f-m1').classList).not.toContain('invalid');
  });
});

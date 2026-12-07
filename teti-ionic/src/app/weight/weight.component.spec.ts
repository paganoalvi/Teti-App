import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';

import { NotifyService } from '../core/notify.service';

import { WeightComponent } from './weight.component';

/** Patrón de validación en "Peso": rojo + texto bajo el campo + foco + aviso. */
describe('WeightComponent: cuando no se puede guardar', () => {
  let fixture: ComponentFixture<WeightComponent>;
  let el: HTMLElement;
  const toast = vi.fn();

  const $ = <T extends HTMLElement = HTMLInputElement>(sel: string) => el.querySelector(sel) as T;
  const render = async () => { fixture.detectChanges(); await fixture.whenStable(); };
  const save = async () => { $<HTMLFormElement>('form').dispatchEvent(new Event('submit', { cancelable: true })); await render(); };
  const type = async (sel: string, value: string) => {
    const i = $(sel); i.value = value; i.dispatchEvent(new Event('input')); await render();
  };

  beforeEach(async () => {
    localStorage.clear();
    toast.mockClear();
    Element.prototype.scrollIntoView = vi.fn();   // jsdom no lo trae
    await TestBed.configureTestingModule({
      imports: [WeightComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: NotifyService, useValue: { toast } }],
    }).compileComponents();
    fixture = TestBed.createComponent(WeightComponent);
    el = fixture.nativeElement;
    await render();
  });

  it('peso vacío: marca el campo, lleva el foco y avisa', async () => {
    await save();
    const kg = $('#w-kg');
    expect(kg.classList).toContain('invalid');
    expect(kg.getAttribute('aria-invalid')).toBe('true');
    expect($('#w-kg-err').textContent).toBe('Ingresá un peso entre 0,300 y 30 kg');
    expect(document.activeElement).toBe(kg);
    expect(toast).toHaveBeenCalledWith('Ingresá un peso entre 0,300 y 30 kg');
  });

  it('más de 3 decimales, y al corregir se quita el error', async () => {
    await type('#w-kg', '3,4567');
    await save();
    expect($('#w-kg-err').textContent).toBe('Usá hasta 3 decimales (por ejemplo 3,456)');

    await type('#w-kg', '3,456');
    expect($('#w-kg').classList).not.toContain('invalid');
    expect($('#w-kg-err')).toBeNull();
  });
});

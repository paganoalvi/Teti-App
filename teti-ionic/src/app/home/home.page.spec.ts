import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { HomePage } from './home.page';

describe('HomePage', () => {
  beforeEach(async () => {
    localStorage.clear();   // sin bebé guardado
    await TestBed.configureTestingModule({
      imports: [HomePage],
      // La página usa HttpClient (a través de los servicios): en las pruebas, uno falso.
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('sin bebé muestra la bienvenida', async () => {
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Crear bebé');
    expect(fixture.nativeElement.textContent).toContain('Unirme con código');
  });
});

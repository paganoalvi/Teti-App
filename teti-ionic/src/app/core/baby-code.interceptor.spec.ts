import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API_ROOT } from './api.service';
import { babyCodeInterceptor } from './baby-code.interceptor';
import { BabyStore } from './baby.store';

/** HttpTestingController: un "servidor falso" que atrapa los pedidos para revisarlos. */
describe('babyCodeInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([babyCodeInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(BabyStore).set({ name: 'A', code: 'AAAA-BBBB' });
  });

  afterEach(() => backend.verify());   // falla si quedó algún pedido sin revisar

  it('agrega el código del bebé a las llamadas de nuestro API', () => {
    http.get(API_ROOT + 'feedings').subscribe();
    const req = backend.expectOne(API_ROOT + 'feedings');
    expect(req.request.headers.get('X-Baby-Code')).toBe('AAAA-BBBB');
    req.flush([]);
  });

  it('nunca manda el código a otros sitios', () => {
    http.get('https://otro-sitio.com/algo').subscribe();
    const req = backend.expectOne('https://otro-sitio.com/algo');
    expect(req.request.headers.has('X-Baby-Code')).toBe(false);
    req.flush({});
  });

  it('respeta el código que ya trae el pedido (al unirse con otro código)', () => {
    http.get(API_ROOT + 'baby', { headers: { 'X-Baby-Code': 'ZZZZ-YYYY' } }).subscribe();
    const req = backend.expectOne(API_ROOT + 'baby');
    expect(req.request.headers.get('X-Baby-Code')).toBe('ZZZZ-YYYY');
    req.flush({ name: 'Z', code: 'ZZZZ-YYYY' });
  });
});

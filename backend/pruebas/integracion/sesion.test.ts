import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CLAVE_DEMO } from '../../src/infraestructura/bd/semilla.ts';
import { crearEntorno, type Entorno } from '../entorno.ts';

let e: Entorno;
beforeAll(async () => {
  e = await crearEntorno();
});
afterAll(() => e.cerrar());
const entrar = (correo: string, clave: string) => e.pedir('POST', '/v1/sesion', { correo, clave });

describe('sesión', () => {
  it('entrega una cookie httpOnly y nunca la clave', async () => {
    const r = await entrar('DUENA@example.com', CLAVE_DEMO);
    expect(r.estado).toBe(200);
    expect(r.cookies[0]).toMatchObject({ httpOnly: true, sameSite: 'Strict' });
    expect(JSON.stringify(r.cuerpo)).not.toMatch(/hash|clave|token/i);
  });
  it('cierra la sesión en el servidor', async () => {
    const r = await entrar('recepcion@example.com', CLAVE_DEMO);
    const cookie = `nacar_sesion=${r.cookies[0]!.value}`;
    expect((await e.pedir('GET', '/v1/sesion', undefined, { cookie })).estado).toBe(200);
    await e.pedir('DELETE', '/v1/sesion', undefined, { cookie });
    expect((await e.pedir('GET', '/v1/sesion', undefined, { cookie })).cuerpo.codigo).toBe('SIN_SESION');
  });
  it('bloquea 15 minutos tras cinco fallos, sin decir si el correo existe', async () => {
    const ajeno = await entrar('nadie@example.com', 'x');
    for (let i = 0; i < 5; i++) expect((await entrar('profesional@example.com', 'x')).cuerpo).toEqual(ajeno.cuerpo);
    expect((await entrar('profesional@example.com', CLAVE_DEMO)).estado).toBe(401);
    e.ponerHora('2027-01-04T13:16:00Z');
    expect((await entrar('profesional@example.com', CLAVE_DEMO)).estado).toBe(200);
  });
  it('responde 400 con código ante entradas rotas', async () => {
    expect(
      (await e.pedir('POST', '/v1/sesion', { correo: 'a@example.com', clave: 'x', otro: 1 })).cuerpo,
    ).toMatchObject({
      codigo: 'ENTRADA_INVALIDA',
    });
    const roto = await e.app.inject({
      method: 'POST',
      url: '/v1/sesion',
      headers: { 'content-type': 'application/json' },
      payload: '{',
    });
    expect([roto.statusCode, roto.json().codigo]).toEqual([400, 'ENTRADA_INVALIDA']);
  });
});

describe('superficie de la API', () => {
  it('toda ruta exige sesión salvo la lista pública', async () => {
    const PUBLICAS = [/^\/salud$/, /^\/v1\/publico\//, /^\/v1\/sesion$/, /^\/v1\/gestion\/sesion$/];
    const rutas = Object.entries((e.app.swagger() as { paths: Record<string, object> }).paths);
    expect(rutas.length).toBeGreaterThan(2);
    for (const [ruta, metodos] of rutas) {
      if (PUBLICAS.some((p) => p.test(ruta))) continue;
      for (const metodo of Object.keys(metodos)) {
        const url = ruta.replace(/\{\w+\}/g, '00000000-0000-4000-8000-000000000000');
        const r = await e.app.inject({ method: metodo.toUpperCase() as 'GET', url });
        expect(r.statusCode, `${metodo} ${ruta}`).toBe(401);
      }
    }
  });
  it('protege la documentación', async () => {
    expect((await e.pedir('GET', '/documentacion/json')).estado).toBe(401);
  });
});

import { afterAll, beforeAll, expect, test } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';

let e: Entorno;
beforeAll(async () => {
  e = await crearEntorno();
});
afterAll(() => e.cerrar());

const op = (clave: string) => ({ empresaId: e.semilla.empresaId, operacion: 'prueba', clave });
const usar = (clave: string, huella: string, hacer: () => Promise<unknown>) =>
  e.deps.bd.transaccion(async (repos) => {
    const previa = await repos.idempotencia.reservar({ ...op(clave), huella, ahora: e.deps.reloj.ahora() });
    if (previa) return previa.respuesta;
    const respuesta = await hacer();
    await repos.idempotencia.completar(op(clave), respuesta);
    return respuesta;
  });

test('dos peticiones simultáneas con la misma clave hacen el trabajo una vez', async () => {
  let veces = 0;
  const hacer = async () => {
    await new Promise((listo) => setTimeout(listo, 50));
    return { n: ++veces };
  };
  const r = await Promise.all([usar('simultanea', 'h', hacer), usar('simultanea', 'h', hacer)]);
  expect(r).toEqual([{ n: 1 }, { n: 1 }]);
});

test('otra huella con la misma clave se rechaza y un fallo libera la clave', async () => {
  await usar('huella-1', 'a', async () => 1);
  await expect(usar('huella-1', 'b', async () => 2)).rejects.toMatchObject({ codigo: 'CLAVE_REUTILIZADA' });
  await expect(usar('fallida-1', 'a', () => Promise.reject(new Error('x')))).rejects.toThrow('x');
  expect(await usar('fallida-1', 'a', async () => 3)).toBe(3);
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';

let e: Entorno;
beforeAll(async () => {
  e = await crearEntorno();
});
afterAll(() => e.cerrar());

const nuevo = {
  nicho: 'unas',
  nombre: 'Acrílicas',
  precioCop: 120_000,
  fases: [{ nombre: 'Aplicación', minutos: 90, ocupaProfesional: true, tipoRecurso: null }],
};

describe('servicios', () => {
  it('crea con 201, lee igual y aplica valores por defecto', async () => {
    const r = await e.como('duena')('POST', '/v1/servicios', nuevo);
    expect(r.estado).toBe(201);
    expect(r.cuerpo).toMatchObject({ duracionMin: 90, enLinea: true, activo: true, version: 1, descripcion: '' });
    expect((await e.como('recepcion')('GET', `/v1/servicios/${r.cuerpo.id}`)).cuerpo).toEqual(r.cuerpo);
  });
  it('omitir conserva y una versión vieja responde 409', async () => {
    const ruta = `/v1/servicios/${e.semilla.servicios.cejas}`;
    const r = await e.como('duena')('PATCH', ruta, { version: 1, precioCop: 50_000 });
    expect(r.cuerpo).toMatchObject({ precioCop: 50_000, nombre: 'Diseño de cejas', duracionMin: 30, version: 2 });
    expect(await e.como('duena')('PATCH', ruta, { version: 1, precioCop: 1 })).toMatchObject({
      estado: 409,
      cuerpo: { codigo: 'CAMBIOS_PENDIENTES' },
    });
    expect((await e.como('duena')('GET', ruta)).cuerpo.precioCop).toBe(50_000);
  });
  it('solo la dueña configura', async () => {
    expect((await e.como('recepcion')('POST', '/v1/servicios', nuevo)).estado).toBe(403);
    expect((await e.como('profesional')('GET', '/v1/servicios')).estado).toBe(200);
  });
  it.each([
    [{ precio_cop: 1 }],
    [{ precioCop: -1 }],
    [{ precioCop: 10.5 }],
    [{ fases: [] }],
    [{ fases: [{ ...nuevo.fases[0], ocupaProfesional: false }] }],
    [{ fases: [{ ...nuevo.fases[0], minutos: 4 }] }],
    [{ anticipo: { tipo: 'porcentaje', porcentaje: 101 } }],
  ])('rechaza %j', async (cambios) => {
    expect(await e.como('duena')('POST', '/v1/servicios', { ...nuevo, ...cambios })).toMatchObject({
      estado: 400,
      cuerpo: { codigo: 'ENTRADA_INVALIDA' },
    });
  });
  it('no muestra servicios de otra empresa', async () => {
    const { id: empresa_id } = await e.db
      .insertInto('empresas')
      .values({ nombre: 'Otra', slug: 'otra' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id } = await e.db
      .insertInto('servicios')
      .values({ empresa_id, nicho: 'otro', nombre: 'Ajeno', precio_cop: 1, fases: JSON.stringify(nuevo.fases) })
      .returning('id')
      .executeTakeFirstOrThrow();
    expect((await e.como('duena')('GET', `/v1/servicios/${id}`)).estado).toBe(404);
    expect((await e.como('duena')('PATCH', `/v1/servicios/${id}`, { version: 1, nombre: 'x' })).estado).toBe(404);
  });
});

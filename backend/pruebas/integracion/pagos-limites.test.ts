import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';

let e: Entorno;
beforeAll(async () => {
  e = await crearEntorno();
  for (const rol of ['duena', 'recepcion', 'profesional'] as const) await e.como(rol)('GET', '/v1/sesion');
});
afterAll(() => e.cerrar());
beforeEach(async () => {
  e.ponerHora('2027-01-04T13:00:00Z');
  for (const t of [
    'avisos',
    'enlaces_gestion',
    'historial_citas',
    'ocupaciones',
    'pagos',
    'cita_servicios',
    'citas',
    'series',
    'bloqueos',
    'idempotencia',
  ] as const)
    await e.db.deleteFrom(t).execute();
  await e.db.updateTable('sedes').set({ cancelable_en_linea: true, modificable_en_linea: true }).execute();
});
const contar = async (t: 'citas' | 'ocupaciones' | 'series' | 'bloqueos') =>
  (await e.db.selectFrom(t).selectAll().execute()).length;
const cita = async (x: Record<string, unknown> = {}) => {
  const r = await e.como('duena')('POST', '/v1/citas', {
    sedeId: e.semilla.sedeId,
    clienteId: e.semilla.clientes.sofia,
    fecha: '2027-01-05',
    hora: '10:00',
    servicios: [{ servicioId: e.semilla.servicios.labios, profesionalId: e.semilla.recursos.ana }],
    ...x,
  });
  expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
  return r.cuerpo;
};
const pagar = (id: string, montoCop: number, rol: 'duena' | 'recepcion' | 'profesional' = 'recepcion') =>
  e.como(rol)('POST', `/v1/citas/${id}/pagos`, { montoCop, medio: 'efectivo' });
const leer = async (id: string) => (await e.como('duena')('GET', `/v1/citas/${id}`)).cuerpo;
const bloqueo = (x: Record<string, unknown> = {}) => ({
  recursoId: e.semilla.recursos.ana,
  fecha: '2027-01-05',
  desde: '10:00',
  hasta: '12:00',
  ...x,
});

describe('ocultas: pagos', () => {
  it('pagos simultáneos nunca superan el total', async () => {
    const c = await cita();
    const r = await Promise.all([1, 2, 3, 4].map(() => pagar(c.id, 300_000)));
    expect(r.filter((x) => x.estado === 201)).toHaveLength(1);
    expect((await leer(c.id)).pagadoCop).toBe(300_000);
  });
  it('anticipo exacto confirma la reserva y ya no vence', async () => {
    const c = await cita();
    expect(c).toMatchObject({ estado: 'pendiente_anticipo', anticipoCop: 126_000 });
    await pagar(c.id, 125_999);
    expect((await leer(c.id)).estado).toBe('pendiente_anticipo');
    expect((await pagar(c.id, 1)).estado).toBe(201);
    e.ponerHora('2027-01-04T20:00:00Z');
    expect(await leer(c.id)).toMatchObject({ estado: 'reservada', anticipoVenceEn: null, pagadoCop: 126_000 });
    expect(await contar('ocupaciones')).toBe(2); // Ana y la cabina
  });
  it('anular exige dueña, motivo, una vez, y no resucita ni cambia el estado', async () => {
    const c = await cita();
    const p = (await pagar(c.id, 126_000)).cuerpo;
    expect((await e.como('recepcion')('POST', `/v1/pagos/${p.id}/anular`, { motivo: 'x' })).estado).toBe(403);
    expect((await e.como('duena')('POST', `/v1/pagos/${p.id}/anular`, {})).estado).toBe(400);
    const r = await Promise.all(
      [1, 2].map(() => e.como('duena')('POST', `/v1/pagos/${p.id}/anular`, { motivo: 'error' })),
    );
    expect(r.filter((x) => x.estado === 200)).toHaveLength(1);
    expect(await leer(c.id)).toMatchObject({ estado: 'reservada', pagadoCop: 0, estadoCobro: 'sin_pagar' });
    expect((await e.como('duena')('GET', `/v1/citas/${c.id}/pagos`)).cuerpo.pagos).toMatchObject([
      { anulado: true, motivoAnulacion: 'error' },
    ]);
    expect((await pagar(c.id, 420_000)).estado).toBe(201);
  });
  it('cancelada no recibe pagos; la profesional no cobra ni ve pagos ajenos', async () => {
    const c = await cita();
    expect((await pagar(c.id, 1000, 'profesional')).estado).toBe(403);
    await e.como('duena')('POST', `/v1/citas/${c.id}/cancelar`, { version: c.version, motivo: 'x', por: 'cliente' });
    expect((await pagar(c.id, 1000)).cuerpo.codigo).toBe('CITA_CERRADA');
    const luz = await cita({
      hora: '11:00',
      servicios: [{ servicioId: e.semilla.servicios.unas, profesionalId: e.semilla.recursos.luz }],
    });
    expect((await e.como('profesional')('GET', `/v1/citas/${luz.id}/pagos`)).estado).toBe(404);
  });
  it.each([0, -5, 1.5, 420_001])('monto inválido %s', async (m) => {
    const c = await cita();
    const r = await pagar(c.id, m);
    expect([400, 422]).toContain(r.estado);
    expect((await leer(c.id)).pagadoCop).toBe(0);
  });
});
describe('ocultas: bloqueos', () => {
  it('no pisa citas, es exclusivo y borrar libera', async () => {
    const d = e.como('duena');
    await cita({ servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }] });
    expect((await d('POST', '/v1/bloqueos', bloqueo())).cuerpo).toMatchObject({
      codigo: 'CONFLICTOS',
      forzable: false,
    });
    expect(await contar('bloqueos')).toBe(0);
    const pegado = await d('POST', '/v1/bloqueos', bloqueo({ desde: '10:30' }));
    expect(pegado.estado).toBe(201);
    expect(pegado.cuerpo).toMatchObject({
      sedeId: e.semilla.sedeId,
      desde: '2027-01-05T15:30:00.000Z',
      hasta: '2027-01-05T17:00:00.000Z',
    });
    expect((await d('DELETE', `/v1/bloqueos/${pegado.cuerpo.id}`)).estado).toBe(200);
    expect((await d('DELETE', `/v1/bloqueos/${pegado.cuerpo.id}`)).estado).toBe(404);
    expect(await contar('ocupaciones')).toBe(1);
  });
  it('medianoche, tramo invertido y rol', async () => {
    const d = e.como('duena');
    const noche = await d('POST', '/v1/bloqueos', bloqueo({ desde: '20:00', hasta: '24:00' }));
    expect(noche.cuerpo.hasta).toBe('2027-01-06T05:00:00.000Z');
    expect((await d('POST', '/v1/bloqueos', bloqueo({ hasta: '10:00' }))).estado).toBe(400);
    const p = e.como('profesional');
    expect((await p('POST', '/v1/bloqueos', bloqueo({ recursoId: e.semilla.recursos.luz }))).estado).toBe(403);
    const ajeno = await d('POST', '/v1/bloqueos', bloqueo({ recursoId: e.semilla.recursos.luz }));
    expect((await p('DELETE', `/v1/bloqueos/${ajeno.cuerpo.id}`)).estado).toBe(404);
    const q = `/v1/bloqueos?sedeId=${e.semilla.sedeId}&desde=2027-01-05&hasta=2027-01-05`;
    expect((await p('GET', q)).cuerpo.bloqueos).toHaveLength(1);
    expect((await d('GET', q)).cuerpo.bloqueos).toHaveLength(2);
    expect(
      (await d('GET', `/v1/bloqueos?sedeId=${e.semilla.sedeId}&desde=2027-01-05&hasta=2027-03-05`)).cuerpo.codigo,
    ).toBe('RANGO_INVALIDO');
  });
});

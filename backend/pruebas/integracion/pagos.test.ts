import type { Evento } from '@nacar/contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';

const MARTES = '2027-01-05';
const UUID_FALSO = '00000000-0000-4000-8000-000000000000';
let e: Entorno;

beforeAll(async () => {
  e = await crearEntorno();
});
afterAll(() => e.cerrar());
beforeEach(async () => {
  e.ponerHora('2027-01-04T13:00:00Z');
  for (const tabla of ['avisos', 'historial_citas', 'ocupaciones', 'pagos', 'cita_servicios', 'citas'] as const)
    await e.db.deleteFrom(tabla).execute();
});

const crearCita = async (cambios: Record<string, unknown> = {}) => {
  const r = await e.como('duena')('POST', '/v1/citas', {
    sedeId: e.semilla.sedeId,
    clienteId: e.semilla.clientes.sofia,
    fecha: MARTES,
    hora: '10:00',
    servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
    ...cambios,
  });
  expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
  return r.cuerpo;
};

describe('pagos', () => {
  it('registra, lista en orden, actualiza cobro, historial y publica evento', async () => {
    const cita = await crearCita();
    const eventos: Evento[] = [];
    const soltar = e.deps.eventos.suscribir(e.semilla.empresaId, (x) => eventos.push(x));

    const p1 = await e.como('recepcion')(
      'POST',
      `/v1/citas/${cita.id}/pagos`,
      { montoCop: 20_000, medio: 'efectivo', nota: 'Abono inicial' },
      { 'x-correlacion-id': 'pago-1' },
    );
    expect(p1.estado).toBe(201);
    expect(p1.cuerpo).toMatchObject({
      citaId: cita.id,
      montoCop: 20_000,
      medio: 'efectivo',
      nota: 'Abono inicial',
      anulado: false,
      motivoAnulacion: null,
    });
    expect((await e.como('duena')('GET', `/v1/citas/${cita.id}`)).cuerpo).toMatchObject({
      pagadoCop: 20_000,
      estadoCobro: 'parcial',
      version: 2,
    });

    e.ponerHora('2027-01-04T13:05:00Z');
    const p2 = await e.como('duena')('POST', `/v1/citas/${cita.id}/pagos`, {
      montoCop: 25_000,
      medio: 'transferencia',
    });
    soltar();
    expect(p2.estado).toBe(201);
    expect(p2.cuerpo.nota).toBe('');
    expect((await e.como('duena')('GET', `/v1/citas/${cita.id}`)).cuerpo).toMatchObject({
      pagadoCop: 45_000,
      estadoCobro: 'pagada',
      version: 3,
    });

    const lista = await e.como('profesional')('GET', `/v1/citas/${cita.id}/pagos`);
    expect(lista.estado).toBe(200);
    expect(lista.cuerpo.pagos.map((p: { id: string }) => p.id)).toEqual([p1.cuerpo.id, p2.cuerpo.id]);

    const historial = await e.db
      .selectFrom('historial_citas')
      .selectAll()
      .where('cita_id', '=', cita.id)
      .where('accion', '=', 'pago')
      .orderBy('orden')
      .execute();
    expect(historial).toHaveLength(2);
    expect(historial[0]!.detalle).toEqual({ montoCop: 20_000, medio: 'efectivo' });
    expect(historial[1]!.detalle).toEqual({ montoCop: 25_000, medio: 'transferencia' });

    expect(eventos).toHaveLength(2);
    expect(eventos[0]).toMatchObject({
      tipo: 'cita.actualizada',
      entidadId: cita.id,
      correlacionId: 'pago-1',
      datos: { pagadoCop: 20_000, estadoCobro: 'parcial' },
    });
  });

  it('al cubrir el anticipo pasa de pendiente_anticipo a reservada, limpia vencimiento y programa avisos', async () => {
    // Labios: 420.000 COP, anticipo 30% = 126.000 COP.
    const cita = await crearCita({
      servicios: [{ servicioId: e.semilla.servicios.labios, profesionalId: e.semilla.recursos.ana }],
    });
    expect(cita.estado).toBe('pendiente_anticipo');
    expect(cita.anticipoCop).toBe(126_000);
    await e.db
      .updateTable('citas')
      .set({ anticipo_vence_en: new Date('2027-01-04T14:00:00Z') })
      .where('id', '=', cita.id)
      .execute();

    // Pago menor no cambia estado ni programa avisos.
    const p1 = await e.como('duena')('POST', `/v1/citas/${cita.id}/pagos`, {
      montoCop: 100_000,
      medio: 'transferencia',
    });
    expect(p1.estado).toBe(201);
    expect((await e.como('duena')('GET', `/v1/citas/${cita.id}`)).cuerpo).toMatchObject({
      estado: 'pendiente_anticipo',
      pagadoCop: 100_000,
      anticipoVenceEn: '2027-01-04T14:00:00.000Z',
    });
    const avisosAntes = await e.db.selectFrom('avisos').selectAll().where('cita_id', '=', cita.id).execute();
    expect(avisosAntes).toHaveLength(0);

    // Segundo pago llega al anticipo: pasa a reservada, quita anticipoVenceEn y crea avisos.
    const p2 = await e.como('duena')('POST', `/v1/citas/${cita.id}/pagos`, {
      montoCop: 26_000,
      medio: 'efectivo',
    });
    expect(p2.estado).toBe(201);
    expect((await e.como('duena')('GET', `/v1/citas/${cita.id}`)).cuerpo).toMatchObject({
      estado: 'reservada',
      pagadoCop: 126_000,
      anticipoVenceEn: null,
    });
    const avisosDespues = await e.db
      .selectFrom('avisos')
      .selectAll()
      .where('cita_id', '=', cita.id)
      .where('estado', '=', 'pendiente')
      .execute();
    expect(avisosDespues.some((a) => a.plantilla === 'confirmacion')).toBe(true);
  });

  it('limpia anticipos vencidos antes de registrar y rechaza pagos en estados libres', async () => {
    const citaVencida = await crearCita({
      servicios: [{ servicioId: e.semilla.servicios.labios, profesionalId: e.semilla.recursos.ana }],
    });
    await e.db
      .updateTable('citas')
      .set({ anticipo_vence_en: new Date('2027-01-04T12:30:00Z') })
      .where('id', '=', citaVencida.id)
      .execute();
    const rVencida = await e.como('duena')('POST', `/v1/citas/${citaVencida.id}/pagos`, {
      montoCop: 126_000,
      medio: 'efectivo',
    });
    expect(rVencida).toMatchObject({ estado: 422, cuerpo: { codigo: 'CITA_CERRADA' } });

    const cancelada = await crearCita({ hora: '14:00' });
    await e.como('duena')('POST', `/v1/citas/${cancelada.id}/cancelar`, {
      version: cancelada.version,
      motivo: 'No puede asistir',
      por: 'cliente',
    });
    const rCancelada = await e.como('duena')('POST', `/v1/citas/${cancelada.id}/pagos`, {
      montoCop: 10_000,
      medio: 'efectivo',
    });
    expect(rCancelada).toMatchObject({ estado: 422, cuerpo: { codigo: 'CITA_CERRADA' } });
  });

  it('rechaza pagos que superan el saldo con detalle.saldoCop y protege contra pagos simultáneos', async () => {
    const cita = await crearCita(); // 45.000 COP
    const exceso = await e.como('duena')('POST', `/v1/citas/${cita.id}/pagos`, {
      montoCop: 50_000,
      medio: 'efectivo',
    });
    expect(exceso).toMatchObject({
      estado: 422,
      cuerpo: { codigo: 'REGLA_NEGOCIO', detalle: { saldoCop: 45_000 } },
    });

    await e.como('duena')('GET', '/v1/sesion');
    const [r1, r2] = await Promise.all([
      e.como('duena')('POST', `/v1/citas/${cita.id}/pagos`, { montoCop: 30_000, medio: 'efectivo' }),
      e.como('duena')('POST', `/v1/citas/${cita.id}/pagos`, { montoCop: 30_000, medio: 'tarjeta' }),
    ]);
    const estados = [r1.estado, r2.estado].sort();
    expect(estados[0]).toBe(201);
    expect([409, 422]).toContain(estados[1]);
    const guardada = (await e.como('duena')('GET', `/v1/citas/${cita.id}`)).cuerpo;
    expect(guardada.pagadoCop).toBe(30_000);
  });

  it('anula un pago sin borrarlo ni cambiar el estado de la cita, incluso en citas canceladas', async () => {
    const cita = await crearCita({
      servicios: [{ servicioId: e.semilla.servicios.labios, profesionalId: e.semilla.recursos.ana }],
    });
    const pago = (await e.como('duena')('POST', `/v1/citas/${cita.id}/pagos`, { montoCop: 126_000, medio: 'tarjeta' }))
      .cuerpo;
    expect((await e.como('duena')('GET', `/v1/citas/${cita.id}`)).cuerpo.estado).toBe('reservada');

    const eventos: Evento[] = [];
    const soltar = e.deps.eventos.suscribir(e.semilla.empresaId, (x) => eventos.push(x));
    const anulado = await e.como('duena')(
      'POST',
      `/v1/pagos/${pago.id}/anular`,
      { motivo: 'Error de digitación' },
      { 'x-correlacion-id': 'anula-1' },
    );
    soltar();
    expect(anulado.estado).toBe(200);
    expect(anulado.cuerpo).toMatchObject({
      id: pago.id,
      anulado: true,
      motivoAnulacion: 'Error de digitación',
    });

    // Sigue en reservada aunque pagadoCop vuelva a 0.
    expect((await e.como('duena')('GET', `/v1/citas/${cita.id}`)).cuerpo).toMatchObject({
      estado: 'reservada',
      pagadoCop: 0,
      estadoCobro: 'sin_pagar',
      version: 3,
    });
    // Sigue apareciendo en la lista.
    const lista = await e.como('duena')('GET', `/v1/citas/${cita.id}/pagos`);
    expect(lista.cuerpo.pagos).toHaveLength(1);
    expect(lista.cuerpo.pagos[0].anulado).toBe(true);

    // Ya anulado → REGLA_NEGOCIO.
    expect(await e.como('duena')('POST', `/v1/pagos/${pago.id}/anular`, { motivo: 'Otro' })).toMatchObject({
      estado: 422,
      cuerpo: { codigo: 'REGLA_NEGOCIO' },
    });

    // Historial y evento.
    const mov = await e.db
      .selectFrom('historial_citas')
      .selectAll()
      .where('cita_id', '=', cita.id)
      .where('accion', '=', 'pago_anulado')
      .executeTakeFirstOrThrow();
    expect(mov.motivo).toBe('Error de digitación');
    expect(mov.detalle).toEqual({ montoCop: 126_000, medio: 'tarjeta' });
    expect(eventos[0]).toMatchObject({ tipo: 'cita.actualizada', correlacionId: 'anula-1' });

    // Permite anular en una cita cancelada.
    const otra = await crearCita({ hora: '15:00' });
    const pOtra = (await e.como('duena')('POST', `/v1/citas/${otra.id}/pagos`, { montoCop: 20_000, medio: 'efectivo' }))
      .cuerpo;
    const citaAct = (await e.como('duena')('GET', `/v1/citas/${otra.id}`)).cuerpo;
    await e.como('duena')('POST', `/v1/citas/${otra.id}/cancelar`, {
      version: citaAct.version,
      motivo: 'Cancelada',
      por: 'negocio',
    });
    expect((await e.como('duena')('POST', `/v1/pagos/${pOtra.id}/anular`, { motivo: 'Devolución' })).estado).toBe(200);
  });

  it('controla permisos, visibilidad, validaciones, 404 y aislamiento entre empresas', async () => {
    const citaLuz = await crearCita({
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.luz }],
    });
    // Profesional no ve cita de Luz → 404; tampoco puede registrar pagos → 403.
    expect((await e.como('profesional')('GET', `/v1/citas/${citaLuz.id}/pagos`)).estado).toBe(404);
    expect(
      (await e.como('profesional')('POST', `/v1/citas/${citaLuz.id}/pagos`, { montoCop: 10_000, medio: 'efectivo' }))
        .estado,
    ).toBe(403);

    const pago = (
      await e.como('recepcion')('POST', `/v1/citas/${citaLuz.id}/pagos`, { montoCop: 10_000, medio: 'efectivo' })
    ).cuerpo;
    expect((await e.como('recepcion')('POST', `/v1/pagos/${pago.id}/anular`, { motivo: 'No' })).estado).toBe(403);
    expect((await e.como('profesional')('POST', `/v1/pagos/${pago.id}/anular`, { motivo: 'No' })).estado).toBe(403);

    // 400 por campo desconocido, snake_case o valores inválidos.
    for (const cuerpo of [
      { montoCop: 10_000, medio: 'efectivo', extra: 1 },
      { monto_cop: 10_000, medio: 'efectivo' },
      { montoCop: 0, medio: 'efectivo' },
      { montoCop: 10_000, medio: 'cripto' },
    ]) {
      expect(await e.como('duena')('POST', `/v1/citas/${citaLuz.id}/pagos`, cuerpo)).toMatchObject({
        estado: 400,
        cuerpo: { codigo: 'ENTRADA_INVALIDA' },
      });
    }
    for (const cuerpo of [{ motivo: '' }, { motivo: 'x', motivo_anulacion: 'y' }]) {
      expect(await e.como('duena')('POST', `/v1/pagos/${pago.id}/anular`, cuerpo)).toMatchObject({
        estado: 400,
        cuerpo: { codigo: 'ENTRADA_INVALIDA' },
      });
    }

    // 404 para ids inexistentes.
    expect((await e.como('duena')('GET', `/v1/citas/${UUID_FALSO}/pagos`)).estado).toBe(404);
    expect(
      (await e.como('duena')('POST', `/v1/citas/${UUID_FALSO}/pagos`, { montoCop: 10_000, medio: 'efectivo' })).estado,
    ).toBe(404);
    expect((await e.como('duena')('POST', `/v1/pagos/${UUID_FALSO}/anular`, { motivo: 'No existe' })).estado).toBe(404);

    // Aislamiento entre empresas: un pago de otra empresa responde 404.
    const { id: otraEmp } = await e.db
      .insertInto('empresas')
      .values({ nombre: 'Otra', slug: 'otra-pagos' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: otraSede } = await e.db
      .insertInto('sedes')
      .values({ empresa_id: otraEmp, nombre: 'Otra', slug: 'otra-sede-pagos' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: otroCliente } = await e.db
      .insertInto('clientes')
      .values({ empresa_id: otraEmp, nombre: 'Ajena' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: otraCita } = await e.db
      .insertInto('citas')
      .values({
        empresa_id: otraEmp,
        sede_id: otraSede,
        cliente_id: otroCliente,
        estado: 'reservada',
        origen: 'interno',
        desde: new Date('2027-01-05T15:00:00Z'),
        hasta: new Date('2027-01-05T15:30:00Z'),
        precio_total_cop: 45_000,
        creada_en: new Date('2027-01-04T13:00:00Z'),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: otroPago } = await e.db
      .insertInto('pagos')
      .values({
        empresa_id: otraEmp,
        cita_id: otraCita,
        monto_cop: 10_000,
        medio: 'efectivo',
        creado_en: new Date('2027-01-04T13:00:00Z'),
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    expect((await e.como('duena')('GET', `/v1/citas/${otraCita}/pagos`)).estado).toBe(404);
    expect((await e.como('duena')('POST', `/v1/pagos/${otroPago}/anular`, { motivo: 'Ajeno' })).estado).toBe(404);
  });
});

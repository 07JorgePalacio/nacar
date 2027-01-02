import type { Evento } from '@nacar/contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CLAVE_DEMO } from '../../src/infraestructura/bd/semilla.ts';
import { crearEntorno, type Entorno } from '../entorno.ts';

const MARTES = '2027-01-05';
const MIERCOLES = '2027-01-06';
const UUID_FALSO = '00000000-0000-4000-8000-000000000000';
let e: Entorno;

beforeAll(async () => {
  e = await crearEntorno();
});
afterAll(() => e.cerrar());
beforeEach(async () => {
  e.ponerHora('2027-01-04T13:00:00Z');
  for (const tabla of [
    'avisos',
    'historial_citas',
    'ocupaciones',
    'bloqueos',
    'pagos',
    'cita_servicios',
    'citas',
  ] as const)
    await e.db.deleteFrom(tabla).execute();
});

const bloqueo = (cambios: Record<string, unknown> = {}) => ({
  recursoId: e.semilla.recursos.ana,
  fecha: MARTES,
  desde: '10:00',
  hasta: '11:00',
  motivo: 'Almuerzo',
  ...cambios,
});

const huecosDeAna = async () => {
  const r = await e.como('duena')('POST', '/v1/disponibilidad/huecos', {
    sedeId: e.semilla.sedeId,
    desde: MARTES,
    hasta: MARTES,
    servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
  });
  expect(r.estado).toBe(200);
  return (r.cuerpo.dias[0].huecos as { desde: string }[]).map((h) => h.desde);
};

describe('bloqueos', () => {
  it('crea, quita horas de disponibilidad, las devuelve al borrar y publica eventos', async () => {
    const antes = await huecosDeAna();
    expect(antes).toContain('2027-01-05T15:00:00.000Z'); // 10:00 Bogotá
    expect(antes).toContain('2027-01-05T15:30:00.000Z'); // 10:30 Bogotá

    const eventos: Evento[] = [];
    const soltar = e.deps.eventos.suscribir(e.semilla.empresaId, (x) => eventos.push(x));

    const r = await e.como('duena')('POST', '/v1/bloqueos', bloqueo(), { 'x-correlacion-id': 'bloq-1' });
    expect(r.estado).toBe(201);
    expect(r.cuerpo).toMatchObject({
      sedeId: e.semilla.sedeId,
      recursoId: e.semilla.recursos.ana,
      desde: '2027-01-05T15:00:00.000Z',
      hasta: '2027-01-05T16:00:00.000Z',
      motivo: 'Almuerzo',
    });

    const durante = await huecosDeAna();
    expect(durante).not.toContain('2027-01-05T15:00:00.000Z');
    expect(durante).not.toContain('2027-01-05T15:30:00.000Z');
    expect(durante).toContain('2027-01-05T16:00:00.000Z');

    const borrado = await e.como('duena')('DELETE', `/v1/bloqueos/${r.cuerpo.id}`, undefined, {
      'x-correlacion-id': 'bloq-2',
    });
    soltar();
    expect(borrado).toMatchObject({ estado: 200, cuerpo: { ok: true } });

    const despues = await huecosDeAna();
    expect(despues).toContain('2027-01-05T15:00:00.000Z');
    expect(despues).toContain('2027-01-05T15:30:00.000Z');
    expect(await e.db.selectFrom('ocupaciones').selectAll().execute()).toHaveLength(0);

    expect(eventos).toHaveLength(2);
    expect(eventos[0]).toMatchObject({
      tipo: 'bloqueo.creado',
      entidadId: r.cuerpo.id,
      correlacionId: 'bloq-1',
      ubicacionAnterior: null,
      datos: r.cuerpo,
    });
    expect(eventos[1]).toMatchObject({
      tipo: 'bloqueo.eliminado',
      entidadId: r.cuerpo.id,
      correlacionId: 'bloq-2',
      datos: r.cuerpo,
      ubicacionAnterior: {
        sedeId: e.semilla.sedeId,
        recursoIds: [e.semilla.recursos.ana],
        desde: r.cuerpo.desde,
        hasta: r.cuerpo.hasta,
      },
    });
  });

  it('admite hasta 24:00, rechaza cruces con citas u otros bloqueos y de dos simultáneos deja uno', async () => {
    const finDia = await e.como('recepcion')('POST', '/v1/bloqueos', bloqueo({ desde: '22:00', hasta: '24:00' }));
    expect(finDia.estado).toBe(201);
    expect(finDia.cuerpo.hasta).toBe('2027-01-06T05:00:00.000Z');

    // Dos bloqueos simultáneos iguales dejan uno solo.
    await e.como('duena')('GET', '/v1/sesion');
    const [r1, r2] = await Promise.all([
      e.como('duena')('POST', '/v1/bloqueos', bloqueo()),
      e.como('duena')('POST', '/v1/bloqueos', bloqueo()),
    ]);
    expect([r1.estado, r2.estado].sort()).toEqual([201, 422]);
    expect([r1, r2].find((x) => x.estado === 422)!.cuerpo).toMatchObject({
      codigo: 'CONFLICTOS',
      forzable: false,
    });
    const filas = await e.db.selectFrom('bloqueos').selectAll().execute();
    expect(filas).toHaveLength(2); // finDia + 1 de los simultáneos

    // Cruce con cita existente → CONFLICTOS.
    const cita = await e.como('duena')('POST', '/v1/citas', {
      sedeId: e.semilla.sedeId,
      clienteId: e.semilla.clientes.sofia,
      fecha: MARTES,
      hora: '14:00',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
    });
    expect(cita.estado).toBe(201);
    expect(await e.como('duena')('POST', '/v1/bloqueos', bloqueo({ desde: '14:00', hasta: '15:00' }))).toMatchObject({
      estado: 422,
      cuerpo: { codigo: 'CONFLICTOS', forzable: false },
    });
  });

  it('limpia anticipos vencidos antes de crear un bloqueo', async () => {
    const cita = await e.como('duena')('POST', '/v1/citas', {
      sedeId: e.semilla.sedeId,
      clienteId: e.semilla.clientes.sofia,
      fecha: MARTES,
      hora: '10:00',
      servicios: [{ servicioId: e.semilla.servicios.labios, profesionalId: e.semilla.recursos.ana }],
    });
    expect(cita.estado).toBe(201);
    await e.db
      .updateTable('citas')
      .set({ anticipo_vence_en: new Date('2027-01-04T12:00:00Z') })
      .where('id', '=', cita.cuerpo.id)
      .execute();

    const r = await e.como('duena')('POST', '/v1/bloqueos', bloqueo({ desde: '10:00', hasta: '11:00' }));
    expect(r.estado).toBe(201);
  });

  it('lista los bloqueos que tocan el rango aunque empiecen antes, ordenados por inicio', async () => {
    // Bloqueo que empieza el martes 23:00 y termina el miércoles 01:00 (cruza medianoche local).
    await e.db
      .insertInto('bloqueos')
      .values({
        empresa_id: e.semilla.empresaId,
        sede_id: e.semilla.sedeId,
        recurso_id: e.semilla.recursos.ana,
        desde: new Date('2027-01-06T04:00:00Z'), // martes 23:00 Bogotá
        hasta: new Date('2027-01-06T06:00:00Z'), // miércoles 01:00 Bogotá
        motivo: 'Mantenimiento',
      })
      .execute();
    const b2 = (
      await e.como('duena')('POST', '/v1/bloqueos', bloqueo({ fecha: MIERCOLES, desde: '10:00', hasta: '11:00' }))
    ).cuerpo;

    const lista = await e.como('duena')(
      'GET',
      `/v1/bloqueos?sedeId=${e.semilla.sedeId}&desde=${MIERCOLES}&hasta=${MIERCOLES}`,
    );
    expect(lista.estado).toBe(200);
    expect(lista.cuerpo.bloqueos).toHaveLength(2);
    expect(lista.cuerpo.bloqueos[0].motivo).toBe('Mantenimiento');
    expect(lista.cuerpo.bloqueos[1].id).toBe(b2.id);

    // Rango inválido y sede inexistente.
    expect(
      await e.como('duena')('GET', `/v1/bloqueos?sedeId=${e.semilla.sedeId}&desde=${MIERCOLES}&hasta=${MARTES}`),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'RANGO_INVALIDO' } });
    expect(
      await e.como('duena')('GET', `/v1/bloqueos?sedeId=${e.semilla.sedeId}&desde=2027-01-01&hasta=2027-03-01`),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'RANGO_INVALIDO' } });
    expect(
      (await e.como('duena')('GET', `/v1/bloqueos?sedeId=${UUID_FALSO}&desde=${MARTES}&hasta=${MARTES}`)).estado,
    ).toBe(404);
  });

  it('restringe a profesional a su propio recurso y devuelve vacío si no tiene profesionalId', async () => {
    const propio = await e.como('profesional')('POST', '/v1/bloqueos', bloqueo());
    expect(propio.estado).toBe(201);

    // Crear en otro recurso → SIN_PERMISO.
    expect(
      await e.como('profesional')('POST', '/v1/bloqueos', bloqueo({ recursoId: e.semilla.recursos.luz })),
    ).toMatchObject({ estado: 403, cuerpo: { codigo: 'SIN_PERMISO' } });

    const deLuz = (await e.como('duena')('POST', '/v1/bloqueos', bloqueo({ recursoId: e.semilla.recursos.luz })))
      .cuerpo;

    // Al listar solo ve los suyos.
    const lista = await e.como('profesional')(
      'GET',
      `/v1/bloqueos?sedeId=${e.semilla.sedeId}&desde=${MARTES}&hasta=${MARTES}`,
    );
    expect(lista.cuerpo.bloqueos.map((b: { id: string }) => b.id)).toEqual([propio.cuerpo.id]);

    // Borrar uno ajeno → 404; borrar el propio → 200.
    expect((await e.como('profesional')('DELETE', `/v1/bloqueos/${deLuz.id}`)).estado).toBe(404);
    expect((await e.como('profesional')('DELETE', `/v1/bloqueos/${propio.cuerpo.id}`)).estado).toBe(200);

    // Profesional sin profesionalId ve lista vacía.
    const clave_hash = await e.deps.seguridad.cifrarClave(CLAVE_DEMO);
    await e.db
      .insertInto('usuarios')
      .values({
        empresa_id: e.semilla.empresaId,
        nombre: 'Sin Recurso',
        correo: 'sinrecurso@example.com',
        clave_hash,
        rol: 'profesional',
        profesional_id: null,
      })
      .execute();
    const login = await e.pedir('POST', '/v1/sesion', { correo: 'sinrecurso@example.com', clave: CLAVE_DEMO });
    const cookie = `nacar_sesion=${login.cookies[0]!.value}`;
    const vacia = await e.pedir(
      'GET',
      `/v1/bloqueos?sedeId=${e.semilla.sedeId}&desde=${MARTES}&hasta=${MARTES}`,
      undefined,
      { cookie },
    );
    expect(vacia).toMatchObject({ estado: 200, cuerpo: { bloqueos: [] } });
  });

  it('valida entrada, recurso inactivo o inexistente y aislamiento entre empresas', async () => {
    for (const cambios of [
      { recurso_id: e.semilla.recursos.ana },
      { extra: 1 },
      { desde: '11:00', hasta: '10:00' },
      { desde: '10:00', hasta: '10:00' },
    ]) {
      expect(await e.como('duena')('POST', '/v1/bloqueos', bloqueo(cambios))).toMatchObject({
        estado: 400,
        cuerpo: { codigo: 'ENTRADA_INVALIDA' },
      });
    }

    expect(await e.como('duena')('POST', '/v1/bloqueos', bloqueo({ recursoId: UUID_FALSO }))).toMatchObject({
      estado: 422,
      cuerpo: { codigo: 'REFERENCIA_INVALIDA' },
    });
    expect((await e.como('duena')('DELETE', `/v1/bloqueos/${UUID_FALSO}`)).estado).toBe(404);

    // Recurso inactivo → REFERENCIA_INVALIDA.
    const { id: inactivo } = await e.db
      .insertInto('recursos')
      .values({
        empresa_id: e.semilla.empresaId,
        sede_id: e.semilla.sedeId,
        tipo: 'cabina',
        nombre: 'Cabina inactiva',
        activo: false,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    expect(await e.como('duena')('POST', '/v1/bloqueos', bloqueo({ recursoId: inactivo }))).toMatchObject({
      estado: 422,
      cuerpo: { codigo: 'REFERENCIA_INVALIDA' },
    });

    // Aislamiento entre empresas.
    const { id: otraEmp } = await e.db
      .insertInto('empresas')
      .values({ nombre: 'Otra', slug: 'otra-bloqueos' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: otraSede } = await e.db
      .insertInto('sedes')
      .values({ empresa_id: otraEmp, nombre: 'Otra', slug: 'otra-sede-bloqueos' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: otroRec } = await e.db
      .insertInto('recursos')
      .values({ empresa_id: otraEmp, sede_id: otraSede, tipo: 'profesional', nombre: 'Ajena' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: otroBloq } = await e.db
      .insertInto('bloqueos')
      .values({
        empresa_id: otraEmp,
        sede_id: otraSede,
        recurso_id: otroRec,
        desde: new Date('2027-01-05T15:00:00Z'),
        hasta: new Date('2027-01-05T16:00:00Z'),
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    expect(await e.como('duena')('POST', '/v1/bloqueos', bloqueo({ recursoId: otroRec }))).toMatchObject({
      estado: 422,
      cuerpo: { codigo: 'REFERENCIA_INVALIDA' },
    });
    expect(
      (await e.como('duena')('GET', `/v1/bloqueos?sedeId=${otraSede}&desde=${MARTES}&hasta=${MARTES}`)).estado,
    ).toBe(404);
    expect((await e.como('duena')('DELETE', `/v1/bloqueos/${otroBloq}`)).estado).toBe(404);
  });
});

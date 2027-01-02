import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';

let e: Entorno;
beforeAll(async () => {
  e = await crearEntorno();
});
afterAll(() => e.cerrar());

const ID_INEXISTENTE = '00000000-0000-4000-8000-000000000000';

const crearOtraEmpresa = async (slug: string) => {
  const { id: empresaId } = await e.db
    .insertInto('empresas')
    .values({ nombre: `Otra ${slug}`, slug })
    .returning('id')
    .executeTakeFirstOrThrow();
  const { id: sedeId } = await e.db
    .insertInto('sedes')
    .values({ empresa_id: empresaId, nombre: 'Sede Ajena', slug: `sede-${slug}` })
    .returning('id')
    .executeTakeFirstOrThrow();
  const { id: recursoId } = await e.db
    .insertInto('recursos')
    .values({ empresa_id: empresaId, sede_id: sedeId, tipo: 'profesional', nombre: 'Ajena' })
    .returning('id')
    .executeTakeFirstOrThrow();
  const { id: servicioId } = await e.db
    .insertInto('servicios')
    .values({
      empresa_id: empresaId,
      nicho: 'cejas',
      nombre: 'Servicio Ajeno',
      precio_cop: 10_000,
      fases: JSON.stringify([{ nombre: 'Única', minutos: 30, ocupaProfesional: true, tipoRecurso: null }]),
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return { empresaId, sedeId, recursoId, servicioId };
};

describe('recursos', () => {
  it('lista todos los de la empresa, crea con 201 y edita con versión optimista', async () => {
    const lista = await e.como('duena')('GET', '/v1/recursos');
    expect(lista.estado).toBe(200);
    expect(lista.cuerpo.recursos).toHaveLength(4);

    const creado = await e.como('duena')('POST', '/v1/recursos', {
      sedeId: e.semilla.sedeId,
      tipo: 'profesional',
      nombre: 'María',
    });
    expect(creado.estado).toBe(201);
    expect(creado.cuerpo).toMatchObject({
      sedeId: e.semilla.sedeId,
      tipo: 'profesional',
      nombre: 'María',
      color: '#8a5a6b',
      enLinea: true,
      activo: true,
      version: 1,
      servicios: [],
    });
    expect((await e.como('recepcion')('GET', `/v1/recursos/${creado.cuerpo.id}`)).cuerpo).toEqual(creado.cuerpo);

    const editado = await e.como('duena')('PATCH', `/v1/recursos/${creado.cuerpo.id}`, {
      version: 1,
      nombre: 'María Fernanda',
      color: '#112233',
    });
    expect(editado.estado).toBe(200);
    expect(editado.cuerpo).toMatchObject({ nombre: 'María Fernanda', color: '#112233', enLinea: true, version: 2 });

    expect(
      await e.como('duena')('PATCH', `/v1/recursos/${creado.cuerpo.id}`, { version: 1, nombre: 'Vieja' }),
    ).toMatchObject({ estado: 409, cuerpo: { codigo: 'CAMBIOS_PENDIENTES' } });
  });

  it('rechaza crear recurso en sede de otra empresa o inexistente', async () => {
    const otra = await crearOtraEmpresa('rec-sede-ajena');
    expect(
      await e.como('duena')('POST', '/v1/recursos', { sedeId: otra.sedeId, tipo: 'cabina', nombre: 'Cabina X' }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REFERENCIA_INVALIDA' } });
    expect(
      await e.como('duena')('POST', '/v1/recursos', { sedeId: ID_INEXISTENTE, tipo: 'equipo', nombre: 'Eq X' }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REFERENCIA_INVALIDA' } });
  });

  it('asigna servicios solo a profesionales, sube versión y valida duplicados y empresa', async () => {
    const prof = await e.como('duena')('POST', '/v1/recursos', {
      sedeId: e.semilla.sedeId,
      tipo: 'profesional',
      nombre: 'Clara',
    });
    const ruta = `/v1/recursos/${prof.cuerpo.id}/servicios`;

    // Asigna dos servicios → reemplaza y sube versión
    const asignado = await e.como('duena')('PUT', ruta, {
      servicios: [
        { servicioId: e.semilla.servicios.cejas, minutosExtra: 10 },
        { servicioId: e.semilla.servicios.unas, minutosExtra: -5 },
      ],
    });
    expect(asignado.estado).toBe(200);
    expect(asignado.cuerpo.version).toBe(2);
    expect(asignado.cuerpo.servicios).toHaveLength(2);
    expect(asignado.cuerpo.servicios).toEqual(
      expect.arrayContaining([
        { servicioId: e.semilla.servicios.cejas, minutosExtra: 10 },
        { servicioId: e.semilla.servicios.unas, minutosExtra: -5 },
      ]),
    );

    // Reemplaza por lista vacía → sube versión a 3
    const vacio = await e.como('duena')('PUT', ruta, { servicios: [] });
    expect(vacio.estado).toBe(200);
    expect(vacio.cuerpo.version).toBe(3);
    expect(vacio.cuerpo.servicios).toEqual([]);

    // Repetidos → REGLA_NEGOCIO
    expect(
      await e.como('duena')('PUT', ruta, {
        servicios: [
          { servicioId: e.semilla.servicios.cejas, minutosExtra: 0 },
          { servicioId: e.semilla.servicios.cejas, minutosExtra: 5 },
        ],
      }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } });

    // Cabina o equipo → REGLA_NEGOCIO
    expect(
      await e.como('duena')('PUT', `/v1/recursos/${e.semilla.recursos.cabina}/servicios`, {
        servicios: [{ servicioId: e.semilla.servicios.cejas, minutosExtra: 0 }],
      }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } });
    expect(
      await e.como('duena')('PUT', `/v1/recursos/${e.semilla.recursos.lampara}/servicios`, { servicios: [] }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } });

    // Servicio de otra empresa → REFERENCIA_INVALIDA
    const otra = await crearOtraEmpresa('rec-serv-ajeno');
    expect(
      await e.como('duena')('PUT', ruta, { servicios: [{ servicioId: otra.servicioId, minutosExtra: 0 }] }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REFERENCIA_INVALIDA' } });
  });

  it('reemplaza horario del recurso, conserva 24:00 y refleja cambios en /v1/disponibilidad/huecos', async () => {
    const prof = await e.como('duena')('POST', '/v1/recursos', {
      sedeId: e.semilla.sedeId,
      tipo: 'profesional',
      nombre: 'Elena',
    });
    await e.como('duena')('PUT', `/v1/recursos/${prof.cuerpo.id}/servicios`, {
      servicios: [{ servicioId: e.semilla.servicios.cejas, minutosExtra: 0 }],
    });

    const guardado = await e.como('duena')('PUT', `/v1/recursos/${prof.cuerpo.id}/horario`, {
      turnos: [
        { diaSemana: 4, desde: '16:00', hasta: '24:00' },
        { diaSemana: 4, desde: '11:00', hasta: '12:00' },
      ],
    });
    expect(guardado.estado).toBe(200);
    expect(guardado.cuerpo.turnos).toEqual([
      { diaSemana: 4, desde: '11:00', hasta: '12:00' },
      { diaSemana: 4, desde: '16:00', hasta: '24:00' },
    ]);

    // Jueves 2027-01-07 (diaSemana = 4): sede abre 09:00-19:00, Elena trabaja 11:00-12:00 y 16:00-24:00
    const huecos1 = await e.como('duena')('POST', '/v1/disponibilidad/huecos', {
      sedeId: e.semilla.sedeId,
      desde: '2027-01-07',
      hasta: '2027-01-07',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: prof.cuerpo.id }],
    });
    const horas1 = huecos1.cuerpo.dias[0].huecos.map((h: { hora: string }) => h.hora);
    expect(horas1).toContain('11:00');
    expect(horas1).not.toContain('10:00');
    expect(horas1).toContain('16:00');

    // Reducir horario de Elena a solo 14:00-14:30
    await e.como('duena')('PUT', `/v1/recursos/${prof.cuerpo.id}/horario`, {
      turnos: [{ diaSemana: 4, desde: '14:00', hasta: '14:30' }],
    });
    const huecos2 = await e.como('duena')('POST', '/v1/disponibilidad/huecos', {
      sedeId: e.semilla.sedeId,
      desde: '2027-01-07',
      hasta: '2027-01-07',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: prof.cuerpo.id }],
    });
    expect(huecos2.cuerpo.dias[0].huecos.map((h: { hora: string }) => h.hora)).toEqual(['14:00']);
  });

  it('impide desactivar un recurso con citas futuras activas y permite cuando ya no tiene', async () => {
    // Lifting de pestañas ocupa profesional (ana) y cabina (cabina) en varias fases de una misma cita
    const cita = await e.como('duena')('POST', '/v1/citas', {
      sedeId: e.semilla.sedeId,
      clienteId: e.semilla.clientes.sofia,
      fecha: '2027-01-05',
      hora: '11:00',
      servicios: [{ servicioId: e.semilla.servicios.pestanas, profesionalId: e.semilla.recursos.ana }],
    });
    expect(cita.estado).toBe(201);

    // Tanto Ana como Cabina 1 tienen exactamente 1 cita futura activa (distinct cita_id)
    expect(
      await e.como('duena')('PATCH', `/v1/recursos/${e.semilla.recursos.ana}`, { version: 1, activo: false }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO', detalle: { citas: 1 } } });
    expect(
      await e.como('duena')('PATCH', `/v1/recursos/${e.semilla.recursos.cabina}`, { version: 1, activo: false }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO', detalle: { citas: 1 } } });

    // Cancelar la cita libera las ocupaciones → ahora sí se puede desactivar
    await e.como('duena')('POST', `/v1/citas/${cita.cuerpo.id}/cancelar`, {
      version: cita.cuerpo.version,
      por: 'negocio',
      motivo: 'Prueba',
    });
    const inactiva = await e.como('duena')('PATCH', `/v1/recursos/${e.semilla.recursos.cabina}`, {
      version: 1,
      activo: false,
    });
    expect(inactiva.estado).toBe(200);
    expect(inactiva.cuerpo.activo).toBe(false);
  });

  it('valida permisos, campos desconocidos/snake_case, 404 y aislamiento entre empresas', async () => {
    // Permisos
    expect((await e.como('recepcion')('GET', '/v1/recursos')).estado).toBe(200);
    expect((await e.como('profesional')('GET', `/v1/recursos/${e.semilla.recursos.ana}/horario`)).estado).toBe(200);
    expect(
      (
        await e.como('recepcion')('POST', '/v1/recursos', {
          sedeId: e.semilla.sedeId,
          tipo: 'equipo',
          nombre: 'No',
        })
      ).estado,
    ).toBe(403);
    expect(
      (await e.como('profesional')('PATCH', `/v1/recursos/${e.semilla.recursos.ana}`, { version: 1 })).estado,
    ).toBe(403);
    expect(
      (await e.como('recepcion')('PUT', `/v1/recursos/${e.semilla.recursos.ana}/servicios`, { servicios: [] })).estado,
    ).toBe(403);
    expect(
      (await e.como('profesional')('PUT', `/v1/recursos/${e.semilla.recursos.ana}/horario`, { turnos: [] })).estado,
    ).toBe(403);

    // Campos desconocidos y snake_case → 400
    expect(
      await e.como('duena')('POST', '/v1/recursos', {
        sede_id: e.semilla.sedeId,
        tipo: 'equipo',
        nombre: 'Malo',
      }),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'ENTRADA_INVALIDA' } });
    expect(
      await e.como('duena')('POST', '/v1/recursos', {
        sedeId: e.semilla.sedeId,
        tipo: 'equipo',
        nombre: 'Malo',
        extra: 1,
      }),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'ENTRADA_INVALIDA' } });

    // Inexistente → 404
    expect((await e.como('duena')('GET', `/v1/recursos/${ID_INEXISTENTE}`)).estado).toBe(404);
    expect((await e.como('duena')('GET', `/v1/recursos/${ID_INEXISTENTE}/horario`)).estado).toBe(404);
    expect((await e.como('duena')('PUT', `/v1/recursos/${ID_INEXISTENTE}/horario`, { turnos: [] })).estado).toBe(404);
    expect((await e.como('duena')('PUT', `/v1/recursos/${ID_INEXISTENTE}/servicios`, { servicios: [] })).estado).toBe(
      404,
    );

    // Aislamiento entre empresas → 404
    const otra = await crearOtraEmpresa('aisla-recursos');
    expect((await e.como('duena')('GET', `/v1/recursos/${otra.recursoId}`)).estado).toBe(404);
    expect(
      (await e.como('duena')('PATCH', `/v1/recursos/${otra.recursoId}`, { version: 1, nombre: 'Hack' })).estado,
    ).toBe(404);
    expect((await e.como('duena')('PUT', `/v1/recursos/${otra.recursoId}/servicios`, { servicios: [] })).estado).toBe(
      404,
    );
    expect((await e.como('duena')('GET', `/v1/recursos/${otra.recursoId}/horario`)).estado).toBe(404);
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { festivosColombia } from '../../src/dominio/festivos.ts';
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
  return { empresaId, sedeId, recursoId };
};

describe('sedes', () => {
  it('lista, crea con 201 sin horario, y exige slug único en toda la plataforma', async () => {
    const lista = await e.como('duena')('GET', '/v1/sedes');
    expect(lista.estado).toBe(200);
    expect(lista.cuerpo.sedes).toHaveLength(1);
    expect(lista.cuerpo.sedes[0].id).toBe(e.semilla.sedeId);

    const creada = await e.como('duena')('POST', '/v1/sedes', { nombre: 'Sede Norte', slug: 'sede-norte' });
    expect(creada.estado).toBe(201);
    expect(creada.cuerpo).toMatchObject({
      nombre: 'Sede Norte',
      slug: 'sede-norte',
      direccion: '',
      telefono: '',
      zonaHoraria: 'America/Bogota',
      activa: true,
      version: 1,
    });
    expect((await e.como('recepcion')('GET', `/v1/sedes/${creada.cuerpo.id}`)).cuerpo).toEqual(creada.cuerpo);
    expect((await e.como('profesional')('GET', `/v1/sedes/${creada.cuerpo.id}/horario`)).cuerpo).toEqual({
      turnos: [],
    });

    // Slug repetido en la misma empresa
    expect(await e.como('duena')('POST', '/v1/sedes', { nombre: 'Otra', slug: 'sede-norte' })).toMatchObject({
      estado: 409,
      cuerpo: { codigo: 'YA_EXISTE' },
    });

    // Slug repetido de otra empresa
    await crearOtraEmpresa('otra-slug');
    expect(await e.como('duena')('POST', '/v1/sedes', { nombre: 'Copia', slug: 'sede-otra-slug' })).toMatchObject({
      estado: 409,
      cuerpo: { codigo: 'YA_EXISTE' },
    });
  });

  it('edita con versión optimista y exige nueva versión de política si cambia el texto', async () => {
    const creada = await e.como('duena')('POST', '/v1/sedes', { nombre: 'Sede Política', slug: 'sede-politica' });
    const ruta = `/v1/sedes/${creada.cuerpo.id}`;

    // Cambia texto sin versionPolitica → REGLA_NEGOCIO
    expect(await e.como('duena')('PATCH', ruta, { version: 1, textoPolitica: 'Nueva política' })).toMatchObject({
      estado: 422,
      cuerpo: { codigo: 'REGLA_NEGOCIO' },
    });

    // Cambia texto con la misma versionPolitica → REGLA_NEGOCIO
    expect(
      await e.como('duena')('PATCH', ruta, { version: 1, textoPolitica: 'Nueva política', versionPolitica: '1' }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } });

    // Cambia texto y versionPolitica → 200
    const editada = await e.como('duena')('PATCH', ruta, {
      version: 1,
      textoPolitica: 'Nueva política',
      versionPolitica: '2',
      pasoGrillaMin: 30,
    });
    expect(editada.estado).toBe(200);
    expect(editada.cuerpo).toMatchObject({
      textoPolitica: 'Nueva política',
      versionPolitica: '2',
      pasoGrillaMin: 30,
      version: 2,
    });

    // Enviar el mismo textoPolitica sin cambiar versionPolitica es válido
    const igual = await e.como('duena')('PATCH', ruta, {
      version: 2,
      textoPolitica: 'Nueva política',
      nombre: 'Sede P2',
    });
    expect(igual.estado).toBe(200);
    expect(igual.cuerpo).toMatchObject({ nombre: 'Sede P2', version: 3 });

    // Versión vieja → 409 CAMBIOS_PENDIENTES
    expect(await e.como('duena')('PATCH', ruta, { version: 2, nombre: 'Vieja' })).toMatchObject({
      estado: 409,
      cuerpo: { codigo: 'CAMBIOS_PENDIENTES' },
    });
  });

  it('reemplaza horario completo, ordena turnos, conserva 24:00 y no mezcla con recursos', async () => {
    const creada = await e.como('duena')('POST', '/v1/sedes', { nombre: 'Sede Horario', slug: 'sede-horario' });
    const sedeId = creada.cuerpo.id;
    const rec = await e.como('duena')('POST', '/v1/recursos', {
      sedeId,
      tipo: 'profesional',
      nombre: 'Prof Horario',
    });
    await e.como('duena')('PUT', `/v1/recursos/${rec.cuerpo.id}/horario`, {
      turnos: [{ diaSemana: 1, desde: '10:00', hasta: '12:00' }],
    });

    const guardado = await e.como('duena')('PUT', `/v1/sedes/${sedeId}/horario`, {
      turnos: [
        { diaSemana: 3, desde: '14:00', hasta: '24:00' },
        { diaSemana: 1, desde: '14:00', hasta: '18:00' },
        { diaSemana: 1, desde: '08:00', hasta: '12:00' },
      ],
    });
    expect(guardado.estado).toBe(200);
    expect(guardado.cuerpo.turnos).toEqual([
      { diaSemana: 1, desde: '08:00', hasta: '12:00' },
      { diaSemana: 1, desde: '14:00', hasta: '18:00' },
      { diaSemana: 3, desde: '14:00', hasta: '24:00' },
    ]);

    // El horario del recurso sigue intacto y no aparece en el de la sede
    expect((await e.como('duena')('GET', `/v1/sedes/${sedeId}/horario`)).cuerpo).toEqual(guardado.cuerpo);
    expect((await e.como('duena')('GET', `/v1/recursos/${rec.cuerpo.id}/horario`)).cuerpo.turnos).toEqual([
      { diaSemana: 1, desde: '10:00', hasta: '12:00' },
    ]);
  });

  it('gestiona excepciones, valida cruces, recurso de la sede, rango y borrado', async () => {
    const sede2 = await e.como('duena')('POST', '/v1/sedes', { nombre: 'Sede Exc', slug: 'sede-exc' });
    const sedeId = sede2.cuerpo.id;
    const recSede2 = await e.como('duena')('POST', '/v1/recursos', {
      sedeId,
      tipo: 'profesional',
      nombre: 'Prof Exc',
    });

    // Cierre de sede (tramos vacío)
    const cierre = await e.como('duena')('POST', `/v1/sedes/${sedeId}/excepciones`, {
      fecha: '2027-02-10',
      tramos: [],
      motivo: 'Mantenimiento',
    });
    expect(cierre.estado).toBe(201);
    expect(cierre.cuerpo).toMatchObject({
      sedeId,
      recursoId: null,
      fecha: '2027-02-10',
      tramos: [],
      motivo: 'Mantenimiento',
    });

    // Repetida misma fecha y sede → YA_EXISTE
    expect(
      await e.como('duena')('POST', `/v1/sedes/${sedeId}/excepciones`, { fecha: '2027-02-10', tramos: [] }),
    ).toMatchObject({ estado: 409, cuerpo: { codigo: 'YA_EXISTE' } });

    // Excepción para recurso de la misma sede en la misma fecha sí se permite
    const excRec = await e.como('duena')('POST', `/v1/sedes/${sedeId}/excepciones`, {
      fecha: '2027-02-10',
      recursoId: recSede2.cuerpo.id,
      tramos: [
        { desde: '14:00', hasta: '18:00' },
        { desde: '09:00', hasta: '12:00' },
      ],
      motivo: 'Turno partido',
    });
    expect(excRec.estado).toBe(201);
    expect(excRec.cuerpo.tramos).toEqual([
      { desde: '09:00', hasta: '12:00' },
      { desde: '14:00', hasta: '18:00' },
    ]);

    // Tramos cruzados → REGLA_NEGOCIO
    expect(
      await e.como('duena')('POST', `/v1/sedes/${sedeId}/excepciones`, {
        fecha: '2027-02-11',
        tramos: [
          { desde: '09:00', hasta: '13:00' },
          { desde: '12:00', hasta: '16:00' },
        ],
      }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } });

    // Recurso de otra sede → REFERENCIA_INVALIDA
    expect(
      await e.como('duena')('POST', `/v1/sedes/${sedeId}/excepciones`, {
        fecha: '2027-02-12',
        recursoId: e.semilla.recursos.ana,
        tramos: [],
      }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REFERENCIA_INVALIDA' } });

    // Consulta en rango válido
    const lista = await e.como('profesional')(
      'GET',
      `/v1/sedes/${sedeId}/excepciones?desde=2027-02-01&hasta=2027-02-28`,
    );
    expect(lista.estado).toBe(200);
    expect(lista.cuerpo.excepciones).toHaveLength(2);

    // Rango invertido o >366 días → RANGO_INVALIDO
    expect(
      await e.como('duena')('GET', `/v1/sedes/${sedeId}/excepciones?desde=2027-03-01&hasta=2027-02-01`),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'RANGO_INVALIDO' } });
    expect(
      await e.como('duena')('GET', `/v1/sedes/${sedeId}/excepciones?desde=2027-01-01&hasta=2028-01-02`),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'RANGO_INVALIDO' } });

    // Borrar excepción de otra sede → 404
    expect(
      await e.como('duena')('DELETE', `/v1/sedes/${e.semilla.sedeId}/excepciones/${cierre.cuerpo.id}`),
    ).toMatchObject({ estado: 404, cuerpo: { codigo: 'NO_ENCONTRADO' } });

    // Borrar excepción propia → 200 y repetir → 404
    expect(await e.como('duena')('DELETE', `/v1/sedes/${sedeId}/excepciones/${cierre.cuerpo.id}`)).toMatchObject({
      estado: 200,
      cuerpo: { ok: true },
    });
    expect(await e.como('duena')('DELETE', `/v1/sedes/${sedeId}/excepciones/${cierre.cuerpo.id}`)).toMatchObject({
      estado: 404,
      cuerpo: { codigo: 'NO_ENCONTRADO' },
    });
  });

  it('carga festivos de Colombia sin sobrescribir excepciones de sede y es idempotente', async () => {
    const sede = await e.como('duena')('POST', '/v1/sedes', { nombre: 'Sede Festivos', slug: 'sede-festivos' });
    const sedeId = sede.cuerpo.id;
    const rec = await e.como('duena')('POST', '/v1/recursos', {
      sedeId,
      tipo: 'profesional',
      nombre: 'Prof Festivos',
    });

    // Excepción previa de sede en Año Nuevo (abierta medio día)
    await e.como('duena')('POST', `/v1/sedes/${sedeId}/excepciones`, {
      fecha: '2027-01-01',
      tramos: [{ desde: '10:00', hasta: '14:00' }],
      motivo: 'Jornada especial',
    });
    // Excepción previa de recurso en Navidad (no debe impedir el festivo de sede)
    await e.como('duena')('POST', `/v1/sedes/${sedeId}/excepciones`, {
      fecha: '2027-12-25',
      recursoId: rec.cuerpo.id,
      tramos: [],
      motivo: 'Permiso',
    });

    const esperados = festivosColombia(2027);
    const r1 = await e.como('duena')('POST', `/v1/sedes/${sedeId}/festivos`, { anio: 2027 });
    expect(r1.estado).toBe(201);
    expect(r1.cuerpo.excepciones).toHaveLength(esperados.length - 1);
    expect(r1.cuerpo.excepciones.some((x: { fecha: string }) => x.fecha === '2027-01-01')).toBe(false);
    expect(
      r1.cuerpo.excepciones.some(
        (x: { fecha: string; motivo: string }) => x.fecha === '2027-12-25' && x.motivo === 'Navidad',
      ),
    ).toBe(true);

    // La excepción previa de 2027-01-01 sigue intacta
    const consulta = await e.como('duena')('GET', `/v1/sedes/${sedeId}/excepciones?desde=2027-01-01&hasta=2027-01-01`);
    expect(consulta.cuerpo.excepciones[0]).toMatchObject({
      fecha: '2027-01-01',
      motivo: 'Jornada especial',
      tramos: [{ desde: '10:00', hasta: '14:00' }],
    });

    // Repetir la carga devuelve lista vacía con 201
    const r2 = await e.como('duena')('POST', `/v1/sedes/${sedeId}/festivos`, { anio: 2027 });
    expect(r2.estado).toBe(201);
    expect(r2.cuerpo.excepciones).toEqual([]);
  });

  it('impide desactivar una sede con citas futuras activas y no toca citas al cambiar horario', async () => {
    // Crea cita futura el martes 2027-01-05 a las 10:00 en la sede semilla
    const cita = await e.como('duena')('POST', '/v1/citas', {
      sedeId: e.semilla.sedeId,
      clienteId: e.semilla.clientes.sofia,
      fecha: '2027-01-05',
      hora: '10:00',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
    });
    expect(cita.estado).toBe(201);

    // Desactivar sede con cita futura → REGLA_NEGOCIO con detalle: { citas: 1 }
    const bloqueo = await e.como('duena')('PATCH', `/v1/sedes/${e.semilla.sedeId}`, { version: 1, activa: false });
    expect(bloqueo).toMatchObject({
      estado: 422,
      cuerpo: { codigo: 'REGLA_NEGOCIO', detalle: { citas: 1 } },
    });

    // Cambiar horario o agregar cierre ese día no mueve ni cancela la cita existente
    await e.como('duena')('POST', `/v1/sedes/${e.semilla.sedeId}/excepciones`, {
      fecha: '2027-01-05',
      tramos: [],
      motivo: 'Cierre imprevisto',
    });
    const citaDespues = await e.como('duena')('GET', `/v1/citas/${cita.cuerpo.id}`);
    expect(citaDespues.cuerpo).toMatchObject({ estado: 'reservada', desde: cita.cuerpo.desde });

    // Al cancelar la cita, ya se puede desactivar la sede (y volver a activar)
    await e.como('duena')('POST', `/v1/citas/${cita.cuerpo.id}/cancelar`, {
      version: citaDespues.cuerpo.version,
      por: 'negocio',
      motivo: 'Prueba',
    });
    const inactiva = await e.como('duena')('PATCH', `/v1/sedes/${e.semilla.sedeId}`, { version: 1, activa: false });
    expect(inactiva.estado).toBe(200);
    expect(inactiva.cuerpo.activa).toBe(false);
    // Reactivar para no afectar pruebas posteriores
    await e.como('duena')('PATCH', `/v1/sedes/${e.semilla.sedeId}`, { version: inactiva.cuerpo.version, activa: true });
    // Limpiar excepción del 2027-01-05
    const excs = await e.como('duena')(
      'GET',
      `/v1/sedes/${e.semilla.sedeId}/excepciones?desde=2027-01-05&hasta=2027-01-05`,
    );
    for (const ex of excs.cuerpo.excepciones) {
      await e.como('duena')('DELETE', `/v1/sedes/${e.semilla.sedeId}/excepciones/${ex.id}`);
    }
  });

  it('refleja cambios de horario y excepciones en /v1/disponibilidad/huecos', async () => {
    const sede = await e.como('duena')('POST', '/v1/sedes', { nombre: 'Sede Huecos', slug: 'sede-huecos' });
    const sedeId = sede.cuerpo.id;
    const prof = await e.como('duena')('POST', '/v1/recursos', {
      sedeId,
      tipo: 'profesional',
      nombre: 'Prof Huecos',
    });
    await e.como('duena')('PUT', `/v1/recursos/${prof.cuerpo.id}/servicios`, {
      servicios: [{ servicioId: e.semilla.servicios.cejas, minutosExtra: 0 }],
    });
    await e.como('duena')('PUT', `/v1/recursos/${prof.cuerpo.id}/horario`, {
      turnos: [{ diaSemana: 3, desde: '09:00', hasta: '18:00' }],
    });

    const pedirHuecos = () =>
      e.como('duena')('POST', '/v1/disponibilidad/huecos', {
        sedeId,
        desde: '2027-01-06', // miércoles (diaSemana = 3)
        hasta: '2027-01-06',
        servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: prof.cuerpo.id }],
      });

    // Sede nueva nace cerrada → sin huecos
    expect((await pedirHuecos()).cuerpo.dias[0].huecos).toEqual([]);

    // Abrir sede miércoles de 10:00 a 11:00 → aparecen huecos (10:00, 10:15, 10:30 para 30 min)
    await e.como('duena')('PUT', `/v1/sedes/${sedeId}/horario`, {
      turnos: [{ diaSemana: 3, desde: '10:00', hasta: '11:00' }],
    });
    const abiertos = await pedirHuecos();
    expect(abiertos.cuerpo.dias[0].huecos.map((h: { hora: string }) => h.hora)).toEqual(['10:00', '10:15', '10:30']);

    // Agregar excepción de horario especial 15:00-15:30 → solo queda 15:00
    const exc = await e.como('duena')('POST', `/v1/sedes/${sedeId}/excepciones`, {
      fecha: '2027-01-06',
      tramos: [{ desde: '15:00', hasta: '15:30' }],
      motivo: 'Solo tarde',
    });
    const conExc = await pedirHuecos();
    expect(conExc.cuerpo.dias[0].huecos.map((h: { hora: string }) => h.hora)).toEqual(['15:00']);

    // Reemplazar excepción por cierre total → sin huecos
    await e.como('duena')('DELETE', `/v1/sedes/${sedeId}/excepciones/${exc.cuerpo.id}`);
    await e.como('duena')('POST', `/v1/sedes/${sedeId}/excepciones`, {
      fecha: '2027-01-06',
      tramos: [],
      motivo: 'Cerrado',
    });
    expect((await pedirHuecos()).cuerpo.dias[0].huecos).toEqual([]);
  });

  it('valida permisos, campos desconocidos/snake_case, 404 y aislamiento entre empresas', async () => {
    // Permisos
    expect((await e.como('recepcion')('GET', '/v1/sedes')).estado).toBe(200);
    expect((await e.como('profesional')('GET', `/v1/sedes/${e.semilla.sedeId}/horario`)).estado).toBe(200);
    expect((await e.como('recepcion')('POST', '/v1/sedes', { nombre: 'X', slug: 'x-perm' })).estado).toBe(403);
    expect((await e.como('profesional')('PATCH', `/v1/sedes/${e.semilla.sedeId}`, { version: 1 })).estado).toBe(403);
    expect((await e.como('recepcion')('PUT', `/v1/sedes/${e.semilla.sedeId}/horario`, { turnos: [] })).estado).toBe(
      403,
    );
    expect(
      (
        await e.como('profesional')('POST', `/v1/sedes/${e.semilla.sedeId}/excepciones`, {
          fecha: '2027-05-05',
          tramos: [],
        })
      ).estado,
    ).toBe(403);
    expect((await e.como('recepcion')('POST', `/v1/sedes/${e.semilla.sedeId}/festivos`, { anio: 2028 })).estado).toBe(
      403,
    );

    // Campos desconocidos y snake_case → 400
    expect(
      await e.como('duena')('POST', '/v1/sedes', { nombre: 'X', slug: 'x-bad', zona_horaria: 'America/Bogota' }),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'ENTRADA_INVALIDA' } });
    expect(await e.como('duena')('POST', '/v1/sedes', { nombre: 'X', slug: 'x-bad2', extra: true })).toMatchObject({
      estado: 400,
      cuerpo: { codigo: 'ENTRADA_INVALIDA' },
    });
    expect(
      await e.como('duena')('POST', `/v1/sedes/${e.semilla.sedeId}/excepciones`, {
        fecha: '2027-06-06',
        tramos: [{ desde: '14:00', hasta: '10:00' }],
      }),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'ENTRADA_INVALIDA' } });

    // Inexistente → 404
    expect((await e.como('duena')('GET', `/v1/sedes/${ID_INEXISTENTE}`)).estado).toBe(404);
    expect((await e.como('duena')('GET', `/v1/sedes/${ID_INEXISTENTE}/horario`)).estado).toBe(404);
    expect((await e.como('duena')('PUT', `/v1/sedes/${ID_INEXISTENTE}/horario`, { turnos: [] })).estado).toBe(404);
    expect(
      (await e.como('duena')('GET', `/v1/sedes/${ID_INEXISTENTE}/excepciones?desde=2027-01-01&hasta=2027-01-02`))
        .estado,
    ).toBe(404);

    // Aislamiento entre empresas → 404
    const otra = await crearOtraEmpresa('aisla-sedes');
    expect((await e.como('duena')('GET', `/v1/sedes/${otra.sedeId}`)).estado).toBe(404);
    expect((await e.como('duena')('PATCH', `/v1/sedes/${otra.sedeId}`, { version: 1, nombre: 'Hack' })).estado).toBe(
      404,
    );
    expect((await e.como('duena')('GET', `/v1/sedes/${otra.sedeId}/horario`)).estado).toBe(404);
    expect((await e.como('duena')('POST', `/v1/sedes/${otra.sedeId}/festivos`, { anio: 2027 })).estado).toBe(404);
  });
});

import type { Evento } from '@nacar/contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';

const MARTES = '2027-01-05';
const DOMINGO = '2027-01-10';
let e: Entorno;
let contadorClave = 0;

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
    'pagos',
    'cita_servicios',
    'citas',
    'series',
    'idempotencia',
  ] as const)
    await e.db.deleteFrom(tabla).execute();
});

const nuevaClave = () => `clave-serie-${++contadorClave}-${'x'.repeat(10)}`;

const pedido = (cambios: Record<string, unknown> = {}) => ({
  sedeId: e.semilla.sedeId,
  clienteId: e.semilla.clientes.sofia,
  fecha: '2027-01-06',
  hora: '10:00',
  servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
  regla: {
    frecuencia: 'dia',
    intervalo: 2,
    diasSemana: [],
    fin: { tipo: 'fecha', fecha: '2027-01-12' },
  },
  ...cambios,
});

const contarCitas = async () => (await e.db.selectFrom('citas').select('id').execute()).length;
const contarSeries = async () => (await e.db.selectFrom('series').select('id').execute()).length;

type CitaCreada = { id: string; version: number };

describe('vista previa y crear', () => {
  it('cada 2 días sobre domingo cerrado: sin forzar da 422 y 0 citas; con forzar da las mismas fechas de vista previa', async () => {
    // 2027-01-06 (mié), 2027-01-08 (vie), 2027-01-10 (dom - cerrada), 2027-01-12 (mar).
    const cuerpo = pedido();
    const previa = await e.como('duena')('POST', '/v1/series/vista-previa', cuerpo);
    expect(previa.estado).toBe(200);
    expect(previa.cuerpo.solicitadas).toBe(4);
    expect(previa.cuerpo.precioPorCitaCop).toBe(45_000);
    expect(previa.cuerpo.ocurrencias.map((o: { fecha: string }) => o.fecha)).toEqual([
      '2027-01-06',
      '2027-01-08',
      DOMINGO,
      '2027-01-12',
    ]);
    expect(previa.cuerpo.ocurrencias[2]).toMatchObject({
      fecha: DOMINGO,
      hora: '10:00',
      disponible: false,
      forzable: true,
    });

    // Sin forzar → 422 SERIE_INCOMPLETA con el detalle y cero citas guardadas.
    const rechazada = await e.como('duena')('POST', '/v1/series', cuerpo, { 'idempotency-key': nuevaClave() });
    expect(rechazada.estado).toBe(422);
    expect(rechazada.cuerpo).toMatchObject({
      codigo: 'SERIE_INCOMPLETA',
      forzable: true,
      detalle: { fechas: [{ fecha: DOMINGO, hora: '10:00' }] },
    });
    expect(rechazada.cuerpo.conflictos.map((c: { tipo: string }) => c.tipo)).toEqual(
      previa.cuerpo.ocurrencias[2].conflictos.map((c: { tipo: string }) => c.tipo),
    );
    expect(await contarCitas()).toBe(0);
    expect(await contarSeries()).toBe(0);

    // Con forzar de la dueña → crea exactamente las fechas de la vista previa y publica un evento por cita.
    const eventos: Evento[] = [];
    const soltar = e.deps.eventos.suscribir(e.semilla.empresaId, (x) => eventos.push(x));
    const creada = await e.como('duena')(
      'POST',
      '/v1/series',
      { ...cuerpo, forzar: true, notas: 'Serie semanal' },
      { 'idempotency-key': nuevaClave(), 'x-correlacion-id': 'corr-serie-1' },
    );
    soltar();
    expect(creada.estado).toBe(201);
    expect(creada.cuerpo.solicitadas).toBe(previa.cuerpo.solicitadas);
    expect(creada.cuerpo.omitidas).toEqual([]);
    expect(creada.cuerpo.citas).toHaveLength(4);
    expect(creada.cuerpo.citas.map((c: { desde: string }) => c.desde.slice(0, 10))).toEqual(
      previa.cuerpo.ocurrencias.map((o: { fecha: string }) => o.fecha),
    );
    for (const c of creada.cuerpo.citas) {
      expect(c).toMatchObject({
        serieId: creada.cuerpo.id,
        origen: 'interno',
        precioTotalCop: 45_000,
        notas: 'Serie semanal',
      });
    }
    expect(eventos).toHaveLength(4);
    expect(eventos.every((ev) => ev.tipo === 'cita.creada' && ev.correlacionId === 'corr-serie-1')).toBe(true);
  });

  it('con omitirFechas el conteo cuadra y rechaza fechas fuera de serie u omitir todas', async () => {
    const cuerpo = pedido({ omitirFechas: [DOMINGO] });
    const r = await e.como('duena')('POST', '/v1/series', cuerpo, { 'idempotency-key': nuevaClave() });
    expect(r.estado).toBe(201);
    expect(r.cuerpo.solicitadas).toBe(4);
    expect(r.cuerpo.omitidas).toEqual([DOMINGO]);
    expect(r.cuerpo.citas).toHaveLength(3);
    expect(r.cuerpo.citas.map((c: { desde: string }) => c.desde.slice(0, 10))).toEqual([
      '2027-01-06',
      '2027-01-08',
      '2027-01-12',
    ]);

    const ajena = await e.como('duena')('POST', '/v1/series', pedido({ omitirFechas: ['2027-01-07'] }), {
      'idempotency-key': nuevaClave(),
    });
    expect(ajena).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } });

    const todas = await e.como('duena')(
      'POST',
      '/v1/series',
      pedido({ omitirFechas: ['2027-01-06', '2027-01-08', DOMINGO, '2027-01-12'] }),
      { 'idempotency-key': nuevaClave() },
    );
    expect(todas).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } });
  });

  it('dos peticiones simultáneas con la misma clave crean una sola serie y no repiten eventos', async () => {
    await e.como('duena')('GET', '/v1/sesion');
    const clave = nuevaClave();
    const cuerpo = pedido({ omitirFechas: [DOMINGO] });
    const eventos: Evento[] = [];
    const soltar = e.deps.eventos.suscribir(e.semilla.empresaId, (x) => eventos.push(x));
    const [a, b] = await Promise.all([
      e.como('duena')('POST', '/v1/series', cuerpo, { 'idempotency-key': clave }),
      e.como('duena')('POST', '/v1/series', cuerpo, { 'idempotency-key': clave }),
    ]);
    // Repetir después de confirmar también devuelve 201 sin crear nada ni publicar eventos.
    const c = await e.como('duena')('POST', '/v1/series', cuerpo, { 'idempotency-key': clave });
    soltar();

    expect([a.estado, b.estado, c.estado]).toEqual([201, 201, 201]);
    expect(a.cuerpo).toEqual(b.cuerpo);
    expect(c.cuerpo).toEqual(a.cuerpo);
    expect(await contarSeries()).toBe(1);
    expect(await contarCitas()).toBe(3);
    expect(eventos).toHaveLength(3);

    // Misma clave con otro cuerpo o con otro usuario → 409 CLAVE_REUTILIZADA.
    const otroCuerpo = await e.como('duena')(
      'POST',
      '/v1/series',
      { ...cuerpo, notas: 'distinta' },
      { 'idempotency-key': clave },
    );
    expect(otroCuerpo).toMatchObject({ estado: 409, cuerpo: { codigo: 'CLAVE_REUTILIZADA' } });
    const otroUsuario = await e.como('recepcion')('POST', '/v1/series', cuerpo, { 'idempotency-key': clave });
    expect(otroUsuario).toMatchObject({ estado: 409, cuerpo: { codigo: 'CLAVE_REUTILIZADA' } });
  });

  it('un bloqueo impide forzar y un choque simultáneo en la base deja cero citas', async () => {
    // Ocupa el viernes 2027-01-08.
    const choque = await e.como('duena')('POST', '/v1/citas', {
      sedeId: e.semilla.sedeId,
      clienteId: e.semilla.clientes.camila,
      fecha: '2027-01-08',
      hora: '10:00',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
    });
    expect(choque.estado).toBe(201);

    const r = await e.como('duena')('POST', '/v1/series', pedido({ forzar: true }), {
      'idempotency-key': nuevaClave(),
    });
    expect(r).toMatchObject({ estado: 422, cuerpo: { codigo: 'SERIE_INCOMPLETA', forzable: false } });
    expect(await contarSeries()).toBe(0);
    expect(await contarCitas()).toBe(1);

    // Dos series simultáneas con distinta clave que chocan en las mismas fechas: solo entra una y la otra deja 0 suyas.
    await e.db.deleteFrom('ocupaciones').execute();
    await e.db.deleteFrom('historial_citas').execute();
    await e.db.deleteFrom('cita_servicios').execute();
    await e.db.deleteFrom('citas').execute();
    const base = pedido({ omitirFechas: [DOMINGO] });
    const res = await Promise.all([
      e.como('duena')('POST', '/v1/series', base, { 'idempotency-key': nuevaClave() }),
      e.como('duena')(
        'POST',
        '/v1/series',
        { ...base, clienteId: e.semilla.clientes.camila },
        { 'idempotency-key': nuevaClave() },
      ),
    ]);
    expect(res.map((x) => x.estado).sort()).toEqual([201, 422]);
    expect(await contarSeries()).toBe(1);
    expect(await contarCitas()).toBe(3);
  });

  it('permisos de forzar por rol y limpieza de anticipos vencidos antes de crear', async () => {
    // Recepción no puede abrir sede cerrada, pero sí forzar cliente_ocupado.
    const sinPermiso = await e.como('recepcion')('POST', '/v1/series', pedido({ forzar: true }), {
      'idempotency-key': nuevaClave(),
    });
    expect(sinPermiso).toMatchObject({ estado: 403, cuerpo: { codigo: 'SIN_PERMISO' } });

    const previaRecepcion = await e.como('recepcion')('POST', '/v1/series/vista-previa', pedido());
    expect(previaRecepcion.cuerpo.ocurrencias[2].forzable).toBe(false);

    // Clienta con cita a la misma hora con Luz → aviso cliente_ocupado forzable por recepción, no por profesional.
    await e.como('duena')('POST', '/v1/citas', {
      sedeId: e.semilla.sedeId,
      clienteId: e.semilla.clientes.sofia,
      fecha: '2027-01-06',
      hora: '10:00',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.luz }],
    });
    const sinDomingo = pedido({ omitirFechas: [DOMINGO], forzar: true });
    expect(
      await e.como('profesional')('POST', '/v1/series', sinDomingo, { 'idempotency-key': nuevaClave() }),
    ).toMatchObject({ estado: 403, cuerpo: { codigo: 'SIN_PERMISO' } });
    expect(
      (await e.como('recepcion')('POST', '/v1/series', sinDomingo, { 'idempotency-key': nuevaClave() })).estado,
    ).toBe(201);

    // Anticipo vencido se limpia antes de crear la serie.
    const labios = {
      sedeId: e.semilla.sedeId,
      clienteId: e.semilla.clientes.camila,
      fecha: MARTES,
      hora: '14:00',
      servicios: [{ servicioId: e.semilla.servicios.labios, profesionalId: e.semilla.recursos.ana }],
    };
    const citaLabios = await e.como('duena')('POST', '/v1/citas', labios);
    await e.db
      .updateTable('citas')
      .set({ anticipo_vence_en: new Date('2027-01-04T13:30:00Z') })
      .where('id', '=', citaLabios.cuerpo.id)
      .execute();
    e.ponerHora('2027-01-04T13:31:00Z');
    const serieLabios = await e.como('duena')(
      'POST',
      '/v1/series',
      {
        ...labios,
        regla: { frecuencia: 'semana', intervalo: 1, diasSemana: [], fin: { tipo: 'veces', veces: 2 } },
      },
      { 'idempotency-key': nuevaClave() },
    );
    expect(serieLabios.estado).toBe(201);
    expect((await e.como('duena')('GET', `/v1/citas/${citaLabios.cuerpo.id}`)).cuerpo.estado).toBe('anticipo_vencido');
  });

  it('valida entrada, cabecera de idempotencia, sesión, referencias y límites', async () => {
    expect((await e.pedir('POST', '/v1/series/vista-previa', pedido())).estado).toBe(401);

    // Falta Idempotency-Key o es muy corta.
    expect(await e.como('duena')('POST', '/v1/series', pedido())).toMatchObject({
      estado: 400,
      cuerpo: { codigo: 'FALTA_CLAVE_IDEMPOTENCIA' },
    });
    expect(await e.como('duena')('POST', '/v1/series', pedido(), { 'idempotency-key': 'corta' })).toMatchObject({
      estado: 400,
      cuerpo: { codigo: 'FALTA_CLAVE_IDEMPOTENCIA' },
    });

    // Campos desconocidos y snake_case → 400.
    expect(await e.como('duena')('POST', '/v1/series/vista-previa', { ...pedido(), cliente_id: 'x' })).toMatchObject({
      estado: 400,
      cuerpo: { codigo: 'ENTRADA_INVALIDA' },
    });
    expect(
      await e.como('duena')('POST', '/v1/series', { ...pedido(), extra: 1 }, { 'idempotency-key': nuevaClave() }),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'ENTRADA_INVALIDA' } });

    // Fecha final anterior → 400 RANGO_INVALIDO; límite superado → 422 LIMITE_SUPERADO.
    expect(
      await e.como('duena')(
        'POST',
        '/v1/series/vista-previa',
        pedido({
          regla: { frecuencia: 'dia', intervalo: 1, diasSemana: [], fin: { tipo: 'fecha', fecha: '2027-01-05' } },
        }),
      ),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'RANGO_INVALIDO' } });
    expect(
      await e.como('duena')(
        'POST',
        '/v1/series/vista-previa',
        pedido({
          regla: { frecuencia: 'dia', intervalo: 1, diasSemana: [], fin: { tipo: 'veces', veces: 1_000_000 } },
        }),
      ),
    ).toMatchObject({
      estado: 422,
      cuerpo: { codigo: 'LIMITE_SUPERADO', detalle: { maximoCitas: 60, maximoDias: 366 } },
    });

    // Clienta inexistente o inactiva → 422 REFERENCIA_INVALIDA; sede inexistente → 404.
    expect(
      await e.como('duena')(
        'POST',
        '/v1/series',
        pedido({ clienteId: '00000000-0000-4000-8000-000000000000', omitirFechas: [DOMINGO] }),
        { 'idempotency-key': nuevaClave() },
      ),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REFERENCIA_INVALIDA' } });
    expect(
      await e.como('duena')(
        'POST',
        '/v1/series/vista-previa',
        pedido({ sedeId: '00000000-0000-4000-8000-000000000000' }),
      ),
    ).toMatchObject({ estado: 404, cuerpo: { codigo: 'NO_ENCONTRADO' } });

    // Profesional no puede agendar en la agenda de otra.
    const ajena = pedido({
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.luz }],
    });
    expect((await e.como('profesional')('POST', '/v1/series/vista-previa', ajena)).estado).toBe(403);
  });
});

describe('cancelar', () => {
  const crearSerie = async (veces = 4, cambios: Record<string, unknown> = {}) => {
    const r = await e.como('duena')(
      'POST',
      '/v1/series',
      pedido({
        clienteId: e.semilla.clientes.valentina,
        fecha: MARTES,
        regla: { frecuencia: 'semana', intervalo: 1, diasSemana: [], fin: { tipo: 'veces', veces } },
        ...cambios,
      }),
      { 'idempotency-key': nuevaClave() },
    );
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
    return r.cuerpo as { id: string; citas: CitaCreada[] };
  };

  it('cancela una, esta_y_siguientes y todas en orden de fecha, respeta no cancelables, historial, avisos y eventos', async () => {
    const serie = await crearSerie(5);
    const [c0, c1, c2, c3, c4] = serie.citas as [CitaCreada, CitaCreada, CitaCreada, CitaCreada, CitaCreada];

    // Finaliza c0 para verificar que no se toca en `todas`.
    for (const [i, estado] of ['confirmada', 'llego', 'en_servicio', 'finalizada'].entries()) {
      expect((await e.como('duena')('POST', `/v1/citas/${c0.id}/estado`, { version: i + 1, estado })).estado).toBe(200);
    }

    // Alcance `una` sobre c2.
    const eventos: Evento[] = [];
    const soltar = e.deps.eventos.suscribir(e.semilla.empresaId, (x) => eventos.push(x));
    const una = await e.como('duena')('POST', `/v1/series/${serie.id}/cancelar`, {
      citaId: c2.id,
      alcance: 'una',
      motivo: 'Viaje',
      por: 'cliente',
    });
    expect(una).toMatchObject({ estado: 200, cuerpo: { canceladas: [c2.id] } });

    // Verifica historial con detalle.alcance y avisos sincronizados.
    const hist = await e.db
      .selectFrom('historial_citas')
      .select(['accion', 'motivo', 'detalle'])
      .where('cita_id', '=', c2.id)
      .orderBy('orden')
      .execute();
    expect(hist.at(-1)).toMatchObject({ accion: 'cancelada', motivo: 'Viaje', detalle: { alcance: 'una' } });
    const avisosC2 = await e.db
      .selectFrom('avisos')
      .select(['plantilla', 'estado'])
      .where('cita_id', '=', c2.id)
      .orderBy('plantilla')
      .execute();
    expect(avisosC2).toEqual([
      { plantilla: 'cancelacion', estado: 'pendiente' },
      { plantilla: 'confirmacion', estado: 'anulado' },
      { plantilla: 'recordatorio', estado: 'anulado' },
    ]);

    // Alcance `una` sobre cita ya cancelada o finalizada → 422 TRANSICION_INVALIDA.
    expect(
      await e.como('duena')('POST', `/v1/series/${serie.id}/cancelar`, {
        citaId: c2.id,
        alcance: 'una',
        motivo: 'Otra vez',
        por: 'negocio',
      }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'TRANSICION_INVALIDA' } });
    expect(
      await e.como('duena')('POST', `/v1/series/${serie.id}/cancelar`, {
        citaId: c0.id,
        alcance: 'una',
        motivo: 'Error',
        por: 'negocio',
      }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'TRANSICION_INVALIDA' } });

    // Alcance `esta_y_siguientes` desde c3 → cancela c3 y c4 en orden de fecha.
    const siguientes = await e.como('duena')('POST', `/v1/series/${serie.id}/cancelar`, {
      citaId: c3.id,
      alcance: 'esta_y_siguientes',
      motivo: 'Cambio',
      por: 'negocio',
    });
    expect(siguientes).toMatchObject({ estado: 200, cuerpo: { canceladas: [c3.id, c4.id] } });

    // Alcance `todas` tomando c2 (ya cancelada) como referencia → cancela solo c1; c0 queda finalizada.
    const todas = await e.como('duena')('POST', `/v1/series/${serie.id}/cancelar`, {
      citaId: c2.id,
      alcance: 'todas',
      motivo: 'Cierre',
      por: 'negocio',
    });
    soltar();
    expect(todas).toMatchObject({ estado: 200, cuerpo: { canceladas: [c1.id] } });
    expect((await e.como('duena')('GET', `/v1/citas/${c0.id}`)).cuerpo.estado).toBe('finalizada');

    // Si ya no queda nada por cancelar, devuelve lista vacía.
    const vacia = await e.como('duena')('POST', `/v1/series/${serie.id}/cancelar`, {
      citaId: c2.id,
      alcance: 'todas',
      motivo: 'Nada',
      por: 'negocio',
    });
    expect(vacia).toMatchObject({ estado: 200, cuerpo: { canceladas: [] } });

    // Un evento cita.cancelada por cada cita cancelada (c2, c3, c4, c1).
    expect(eventos.map((ev) => ({ tipo: ev.tipo, id: ev.entidadId }))).toEqual([
      { tipo: 'cita.cancelada', id: c2.id },
      { tipo: 'cita.cancelada', id: c3.id },
      { tipo: 'cita.cancelada', id: c4.id },
      { tipo: 'cita.cancelada', id: c1.id },
    ]);
  });

  it('profesional solo cancela las suyas y valida pertenencia a serie y empresa', async () => {
    // Crea serie con profesional automática (Ana tiene lunes-viernes, Luz tiene martes también).
    // Ocupa a Ana en la segunda fecha para que el motor asigne a Luz en esa cita.
    await e.como('duena')('POST', '/v1/citas', {
      sedeId: e.semilla.sedeId,
      clienteId: e.semilla.clientes.camila,
      fecha: '2027-01-12',
      hora: '10:00',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
    });
    const serie = await crearSerie(4, {
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: null }],
    });
    const citas = await Promise.all(
      serie.citas.map(async (c) => (await e.como('duena')('GET', `/v1/citas/${c.id}`)).cuerpo),
    );
    const deAna = citas.filter((c) => c.servicios[0].profesionalId === e.semilla.recursos.ana);
    const deLuz = citas.filter((c) => c.servicios[0].profesionalId === e.semilla.recursos.luz);
    expect(deAna.length).toBeGreaterThan(0);
    expect(deLuz.length).toBeGreaterThan(0);

    // Profesional (Ana) recibe 404 si intenta referenciar la cita de Luz.
    expect(
      (
        await e.como('profesional')('POST', `/v1/series/${serie.id}/cancelar`, {
          citaId: deLuz[0].id,
          alcance: 'todas',
          motivo: 'x',
          por: 'negocio',
        })
      ).estado,
    ).toBe(404);

    // Profesional (Ana) cancela `todas` desde una cita suya → solo se cancelan las de Ana.
    const r = await e.como('profesional')('POST', `/v1/series/${serie.id}/cancelar`, {
      citaId: deAna[0].id,
      alcance: 'todas',
      motivo: 'Enfermedad',
      por: 'negocio',
    });
    expect(r.estado).toBe(200);
    expect(r.cuerpo.canceladas).toEqual(deAna.map((c) => c.id));
    expect((await e.como('duena')('GET', `/v1/citas/${deLuz[0].id}`)).cuerpo.estado).toBe('reservada');

    // Cita de otra serie o sin serie, o serie inexistente → 404.
    const suelta = await e.como('duena')('POST', '/v1/citas', {
      sedeId: e.semilla.sedeId,
      clienteId: e.semilla.clientes.sofia,
      fecha: '2027-01-07',
      hora: '11:00',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
    });
    expect(
      (
        await e.como('duena')('POST', `/v1/series/${serie.id}/cancelar`, {
          citaId: suelta.cuerpo.id,
          alcance: 'una',
          motivo: 'x',
          por: 'negocio',
        })
      ).estado,
    ).toBe(404);
    expect(
      (
        await e.como('duena')('POST', '/v1/series/00000000-0000-4000-8000-000000000000/cancelar', {
          citaId: deLuz[0].id,
          alcance: 'una',
          motivo: 'x',
          por: 'negocio',
        })
      ).estado,
    ).toBe(404);

    // Aislamiento entre empresas: serie y cita de otra empresa responden 404.
    const { id: otraEmpresa } = await e.db
      .insertInto('empresas')
      .values({ nombre: 'Otra', slug: 'otra-series' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: otraSede } = await e.db
      .insertInto('sedes')
      .values({ empresa_id: otraEmpresa, nombre: 'Otra Sede', slug: 'otra-sede-series' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: otraCliente } = await e.db
      .insertInto('clientes')
      .values({ empresa_id: otraEmpresa, nombre: 'Ajena' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: otraSerie } = await e.db
      .insertInto('series')
      .values({
        empresa_id: otraEmpresa,
        sede_id: otraSede,
        regla: JSON.stringify({ frecuencia: 'dia', intervalo: 1, diasSemana: [], fin: { tipo: 'veces', veces: 1 } }),
        solicitadas: 1,
        creada_en: new Date('2027-01-04T13:00:00Z'),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: otraCita } = await e.db
      .insertInto('citas')
      .values({
        empresa_id: otraEmpresa,
        sede_id: otraSede,
        cliente_id: otraCliente,
        serie_id: otraSerie,
        estado: 'reservada',
        origen: 'interno',
        desde: new Date('2027-01-06T15:00:00Z'),
        hasta: new Date('2027-01-06T15:30:00Z'),
        precio_total_cop: 45_000,
        creada_en: new Date('2027-01-04T13:00:00Z'),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    expect(
      (
        await e.como('duena')('POST', `/v1/series/${otraSerie}/cancelar`, {
          citaId: otraCita,
          alcance: 'una',
          motivo: 'x',
          por: 'negocio',
        })
      ).estado,
    ).toBe(404);
  });
});

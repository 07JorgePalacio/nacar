import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';

let e: Entorno;
beforeAll(async () => {
  e = await crearEntorno();
  await e.como('duena')('GET', '/v1/sesion');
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
  ] as const)
    await e.db.deleteFrom(t).execute();
  await e.db.updateTable('sedes').set({ reserva_en_linea: true, minutos_vence_anticipo: 30 }).execute();
});

const VENCIDO = '2027-01-04T13:35:00Z';
let n = 0;
const clave = () => ({ 'idempotency-key': `limite-clave-${++n}` });
const servicio = (nombre: 'cejas' | 'labios' | 'pestanas') => [
  { servicioId: e.semilla.servicios[nombre], profesionalId: e.semilla.recursos.ana },
];
const reservar = async (cambios: Record<string, unknown> = {}) => {
  const r = await e.pedir(
    'POST',
    '/v1/publico/estudio-demo/reservas',
    {
      fecha: '2027-01-06',
      hora: '10:00',
      servicios: servicio('labios'),
      cliente: { nombre: 'Sofía', celular: '+573000000001' },
      aceptaPolitica: true,
      aceptaDatos: true,
      versionPolitica: '1',
      ...cambios,
    },
    clave(),
  );
  const cookie = { cookie: `nacar_gestion=${r.cookies.find((c) => c.name === 'nacar_gestion')?.value}` };
  return { ...r, cookie, version: r.cuerpo.reserva?.version as number };
};
const citaDelDia = async () =>
  (await e.como('duena')('GET', `/v1/citas?sedeId=${e.semilla.sedeId}&desde=2027-01-06&hasta=2027-01-06`)).cuerpo
    .citas[0];
const editar = (cita: { id: string; version: number }, cambios: Record<string, unknown>) =>
  e.como('duena')('PATCH', `/v1/citas/${cita.id}`, { version: cita.version, ...cambios });
const pagar = (id: string, montoCop: number) =>
  e.como('duena')('POST', `/v1/citas/${id}/pagos`, { montoCop, medio: 'efectivo' });
const obtener = async (id: string) => (await e.como('duena')('GET', `/v1/citas/${id}`)).cuerpo;
const pedidoInterno = (cambios: Record<string, unknown> = {}) => ({
  sedeId: e.semilla.sedeId,
  clienteId: e.semilla.clientes.sofia,
  fecha: '2027-01-06',
  hora: '10:00',
  servicios: servicio('cejas'),
  ...cambios,
});

describe('precio, pagos y anticipo', () => {
  it('no deja el precio por debajo de lo ya pagado', async () => {
    const { cuerpo } = await e.como('duena')('POST', '/v1/citas', pedidoInterno({ servicios: servicio('pestanas') }));
    await pagar(cuerpo.id, 90_000);
    const pagada = await obtener(cuerpo.id);
    const porPrecio = await editar(pagada, { precioTotalCop: 40_000 });
    expect([porPrecio.estado, porPrecio.cuerpo.codigo]).toEqual([422, 'REGLA_NEGOCIO']);
    const porServicio = await editar(pagada, { servicios: servicio('cejas') });
    expect([porServicio.estado, porServicio.cuerpo.codigo]).toEqual([422, 'REGLA_NEGOCIO']);
    expect(await obtener(cuerpo.id)).toEqual(pagada);
    expect((await editar(pagada, { precioTotalCop: 90_000, notas: 'igual' })).estado).toBe(200);
  });

  it('el anticipo nunca supera el precio y pagarlo deja la cita en firme', async () => {
    await reservar();
    const rebajada = await editar(await citaDelDia(), { precioTotalCop: 100_000 });
    expect(rebajada.cuerpo).toMatchObject({ estado: 'pendiente_anticipo', anticipoCop: 100_000 });
    await pagar(rebajada.cuerpo.id, 100_000);
    expect(await obtener(rebajada.cuerpo.id)).toMatchObject({
      estado: 'reservada',
      estadoCobro: 'pagada',
      anticipoVenceEn: null,
    });
  });

  it('cambiar a un servicio sin anticipo deja la cita en firme y programa su confirmación', async () => {
    await reservar();
    const cita = await citaDelDia();
    const r = await editar(cita, { servicios: servicio('cejas') });
    expect(r.cuerpo).toMatchObject({ estado: 'reservada', anticipoCop: 0, anticipoVenceEn: null });
    const avisos = await e.db.selectFrom('avisos').select('plantilla').where('cita_id', '=', cita.id).execute();
    expect(avisos.map((a) => a.plantilla)).toContain('confirmacion');
  });

  it('un abono que ya cubre el anticipo rebajado deja la cita en firme', async () => {
    await reservar();
    const cita = await citaDelDia();
    await pagar(cita.id, 50_000);
    const abonada = await obtener(cita.id);
    expect(abonada.estado).toBe('pendiente_anticipo');
    expect((await editar(abonada, { precioTotalCop: 50_000 })).cuerpo).toMatchObject({
      estado: 'reservada',
      estadoCobro: 'pagada',
      anticipoVenceEn: null,
    });
  });

  it('una suma de precios que no cabe responde 422', async () => {
    const ana = `/v1/recursos/${e.semilla.recursos.ana}`;
    const caro = await e.como('duena')('POST', '/v1/servicios', {
      nicho: 'otro',
      nombre: 'Precio máximo',
      precioCop: 1_000_000_000,
      fases: [{ nombre: 'Sesión', minutos: 15, ocupaProfesional: true, tipoRecurso: null }],
    });
    const actuales = (await e.como('duena')('GET', ana)).cuerpo.servicios as {
      servicioId: string;
      minutosExtra: number;
    }[];
    await e.como('duena')('PUT', `${ana}/servicios`, {
      servicios: [
        ...actuales.map(({ servicioId, minutosExtra }) => ({ servicioId, minutosExtra })),
        { servicioId: caro.cuerpo.id, minutosExtra: 0 },
      ],
    });
    const uno = { servicioId: caro.cuerpo.id, profesionalId: e.semilla.recursos.ana };
    const enLinea = await reservar({ servicios: [uno, uno, uno] });
    expect([enLinea.estado, enLinea.cuerpo.codigo]).toEqual([422, 'LIMITE_SUPERADO']);
    for (const ruta of ['/v1/citas', '/v1/citas/vista-previa']) {
      const r = await e.como('duena')('POST', ruta, pedidoInterno({ servicios: [uno, uno, uno] }));
      expect([ruta, r.estado, r.cuerpo.codigo]).toEqual([ruta, 422, 'LIMITE_SUPERADO']);
    }
    expect((await reservar({ servicios: [uno] })).estado).toBe(201);
  });
});

describe('anticipo vencido', () => {
  it('la vista previa no cuenta la cita vencida, igual que la creación', async () => {
    await reservar();
    e.ponerHora(VENCIDO);
    const cita = await e.como('duena')('POST', '/v1/citas/vista-previa', pedidoInterno());
    expect(cita.cuerpo).toMatchObject({ disponible: true, conflictos: [] });
    const serie = pedidoInterno({
      regla: { frecuencia: 'dia', intervalo: 1, diasSemana: [], fin: { tipo: 'veces', veces: 2 } },
    });
    const previa = await e.como('duena')('POST', '/v1/series/vista-previa', serie);
    expect(previa.cuerpo.ocurrencias.map((o: { disponible: boolean }) => o.disponible)).toEqual([true, true]);
    expect((await e.como('duena')('POST', '/v1/series', serie, clave())).estado).toBe(201);
  });

  it('la cita sin vencer sí ocupa a la clienta', async () => {
    await reservar();
    const r = await e.como('duena')('POST', '/v1/citas/vista-previa', pedidoInterno());
    expect(r.cuerpo.conflictos.map((c: { tipo: string }) => c.tipo)).toContain('cliente_ocupado');
  });

  it('la clienta no puede cancelar ni mover una reserva vencida', async () => {
    // El anticipo vence antes que la sesión de gestión, que dura 30 minutos.
    await e.db.updateTable('sedes').set({ minutos_vence_anticipo: 5 }).execute();
    const r = await reservar();
    expect(r.cuerpo.reserva.cancelable).toBe(true);
    e.ponerHora('2027-01-04T13:05:00Z');
    const ficha = await e.pedir('GET', '/v1/gestion', undefined, r.cookie);
    expect(ficha.cuerpo).toMatchObject({ cancelable: false, modificable: false, cambiosRestantes: 0 });
    const cancelar = await e.pedir('POST', '/v1/gestion/cancelar', { version: r.version }, r.cookie);
    expect([cancelar.estado, cancelar.cuerpo.codigo]).toEqual([422, 'NO_CANCELABLE']);
    const huecos = await e.pedir('GET', '/v1/gestion/huecos?desde=2027-01-07&hasta=2027-01-07', undefined, r.cookie);
    expect([huecos.estado, huecos.cuerpo.codigo]).toEqual([422, 'NO_MODIFICABLE']);
  });
});

describe('sede que apaga la reserva en línea', () => {
  it('deja cancelar pero no ofrece ni acepta cambios', async () => {
    const r = await reservar({ servicios: servicio('cejas') });
    await e.db.updateTable('sedes').set({ reserva_en_linea: false }).execute();
    const ficha = await e.pedir('GET', '/v1/gestion', undefined, r.cookie);
    expect(ficha.cuerpo).toMatchObject({ cancelable: true, modificable: false });
    const mover = await e.pedir(
      'POST',
      '/v1/gestion/mover',
      { version: r.version, fecha: '2027-01-07', hora: '11:00' },
      r.cookie,
    );
    expect([mover.estado, mover.cuerpo.codigo]).toEqual([422, 'NO_MODIFICABLE']);
    expect((await e.pedir('POST', '/v1/gestion/cancelar', { version: r.version }, r.cookie)).estado).toBe(200);
  });
});

describe('entradas extremas', () => {
  it('una versión fuera de rango responde 400', async () => {
    const r = await reservar({ servicios: servicio('cejas') });
    const version = 2_147_483_648;
    const cita = await citaDelDia();
    for (const respuesta of [
      await e.pedir('POST', '/v1/gestion/mover', { version, fecha: '2027-01-07', hora: '11:00' }, r.cookie),
      await e.pedir('POST', '/v1/gestion/cancelar', { version }, r.cookie),
      await editar({ id: cita.id, version }, { notas: 'x' }),
    ])
      expect([respuesta.estado, respuesta.cuerpo.codigo]).toEqual([400, 'ENTRADA_INVALIDA']);
  });

  it.each(['9999-12-31', '0001-01-01'])('la fecha %s responde 400', async (fecha) => {
    const serie = pedidoInterno({
      fecha,
      regla: { frecuencia: 'mes', intervalo: 1, diasSemana: [], fin: { tipo: 'veces', veces: 2 } },
    });
    for (const r of [
      await e.como('duena')('POST', '/v1/series/vista-previa', serie),
      await e.como('duena')('POST', '/v1/series', serie, clave()),
      await e.como('duena')('POST', '/v1/citas', pedidoInterno({ fecha })),
      await e.como('duena')('GET', `/v1/citas?sedeId=${e.semilla.sedeId}&desde=${fecha}&hasta=${fecha}`),
    ])
      expect([r.estado, r.cuerpo.codigo]).toEqual([400, 'ENTRADA_INVALIDA']);
  });

  it('rechaza texto que la base no puede guardar, en el cuerpo y en la consulta', async () => {
    for (const motivo of ['a\u0000b', 'a\ud800b']) {
      const r = await e.como('duena')('POST', '/v1/bloqueos', {
        recursoId: e.semilla.recursos.ana,
        fecha: '2027-01-15',
        desde: '14:00',
        hasta: '15:00',
        motivo,
      });
      expect([r.estado, r.cuerpo.codigo]).toEqual([400, 'ENTRADA_INVALIDA']);
    }
    const anidado = await reservar({ cliente: { nombre: 'So\u0000fía', celular: '+573000000001' } });
    expect(anidado.estado).toBe(400);
    expect((await e.como('duena')('GET', '/v1/clientes?buscar=a%00b')).estado).toBe(400);
    expect((await e.pedir('GET', '/v1/publico/a%00b')).estado).toBe(400);
  });

  it('un bloqueo en una hora que el cambio de reloj borró responde 422', async () => {
    const empresa_id = e.semilla.empresaId;
    const sede = await e.db
      .insertInto('sedes')
      .values({ empresa_id, nombre: 'Nueva York', slug: 'sede-ny', zona_horaria: 'America/New_York' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const recurso = await e.db
      .insertInto('recursos')
      .values({ empresa_id, sede_id: sede.id, tipo: 'profesional', nombre: 'Profesional de prueba' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const bloquear = (desde: string, hasta: string) =>
      e.como('duena')('POST', '/v1/bloqueos', {
        recursoId: recurso.id,
        fecha: '2027-03-14',
        desde,
        hasta,
        motivo: 'Cambio de hora',
      });
    const r = await bloquear('02:30', '03:00');
    expect([r.estado, r.cuerpo.codigo]).toEqual([422, 'REGLA_NEGOCIO']);
    expect((await bloquear('01:30', '03:30')).estado).toBe(201);
  });
});

describe('aislamiento entre empresas', () => {
  it('borrar un bloqueo ajeno no libera su agenda', async () => {
    const empresa = await e.db
      .insertInto('empresas')
      .values({ nombre: 'Otra', slug: 'otra-empresa' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const sede = await e.db
      .insertInto('sedes')
      .values({ empresa_id: empresa.id, nombre: 'Otra sede', slug: 'otra-sede' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const recurso = await e.db
      .insertInto('recursos')
      .values({ empresa_id: empresa.id, sede_id: sede.id, tipo: 'profesional', nombre: 'Otra profesional' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { bloqueos } = e.deps.bd.repos;
    const { id } = await bloqueos.insertar({
      empresaId: empresa.id,
      sedeId: sede.id,
      recursoId: recurso.id,
      desde: new Date('2027-01-06T15:00:00Z'),
      hasta: new Date('2027-01-06T16:00:00Z'),
      motivo: 'Ajeno',
      creadoPor: null,
    });
    const ocupadas = async () =>
      (await e.db.selectFrom('ocupaciones').select('id').where('bloqueo_id', '=', id).execute()).length;
    expect(await bloqueos.eliminar(e.semilla.empresaId, id)).toBe(false);
    expect(await ocupadas()).toBe(1);
    expect(await bloqueos.eliminar(empresa.id, id)).toBe(true);
    expect(await ocupadas()).toBe(0);
  });
});

import type { Evento } from '@nacar/contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';

const SLUG = 'estudio-demo';
const MARTES = '2027-01-05';
const MIERCOLES = '2027-01-06';
const JUEVES = '2027-01-07';

let e: Entorno;
beforeAll(async () => {
  e = await crearEntorno();
});
afterAll(() => e.cerrar());

beforeEach(async () => {
  e.ponerHora('2027-01-04T13:00:00Z');
  e.notificador.enviados.length = 0;
  for (const tabla of [
    'enlaces_gestion',
    'idempotencia',
    'avisos',
    'historial_citas',
    'ocupaciones',
    'pagos',
    'cita_servicios',
    'citas',
    'consentimientos',
  ] as const)
    await e.db.deleteFrom(tabla).execute();
  await e.db
    .updateTable('sedes')
    .set({
      activa: true,
      reserva_en_linea: true,
      cancelable_en_linea: true,
      modificable_en_linea: true,
      horas_limite_cambio: 24,
      max_cambios_cliente: 2,
      version_politica: '1',
    })
    .where('id', '=', e.semilla.sedeId)
    .execute();
});

let seq = 0;
const clave = (prefijo = 'clave-pub') => `${prefijo}-${++seq}-00000000`;

const cuerpoReserva = (cambios: Record<string, unknown> = {}) => ({
  fecha: MIERCOLES,
  hora: '10:00',
  servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
  cliente: {
    nombre: 'Paula',
    apellido: 'Nueva',
    celular: '+573001112233',
    correo: 'paula@example.com',
  },
  aceptaPolitica: true,
  aceptaDatos: true,
  versionPolitica: '1',
  aceptaWhatsapp: true,
  aceptaCorreo: true,
  ...cambios,
});

const reservar = (cambios: Record<string, unknown> = {}, idempotencyKey = clave(), slug = SLUG) =>
  e.pedir('POST', `/v1/publico/${slug}/reservas`, cuerpoReserva(cambios), { 'idempotency-key': idempotencyKey });

const cookieDe = (r: Awaited<ReturnType<Entorno['pedir']>>) => {
  const c = r.cookies.find((x) => x.name === 'nacar_gestion');
  return c ? `nacar_gestion=${c.value}` : '';
};

const tokenDeEnlace = (enlace: string) => enlace.split('#')[1]!;

describe('ficha y huecos del portal', () => {
  it('muestra solo datos públicos, calcula anticipo y oculta recursos físicos y no publicados', async () => {
    const r = await e.pedir('GET', `/v1/publico/${SLUG}`);
    expect(r.estado).toBe(200);
    expect(r.cuerpo).toMatchObject({
      nombre: 'Estudio Demo',
      modoPrueba: true,
      sede: {
        nombre: 'Sede Centro',
        slug: SLUG,
        cancelableEnLinea: true,
        modificableEnLinea: true,
        horasLimiteCambio: 24,
        versionPolitica: '1',
      },
    });
    expect(r.cuerpo.profesionales.map((p: { nombre: string }) => p.nombre).sort()).toEqual(['Ana', 'Luz']);
    const labios = r.cuerpo.servicios.find((s: { id: string }) => s.id === e.semilla.servicios.labios);
    expect(labios).toMatchObject({
      precioCop: 420_000,
      anticipoCop: 126_000,
      profesionalIds: [e.semilla.recursos.ana],
    });
    const texto = JSON.stringify(r.cuerpo);
    expect(texto).not.toMatch(/Cabina 1|Lámpara|@example\.com|"notas"|"version":|empresaId/);

    // Oculta servicios y profesionales no publicados o sin servicios publicados.
    await e.db.updateTable('servicios').set({ en_linea: false }).where('id', '=', e.semilla.servicios.unas).execute();
    await e.db.updateTable('recursos').set({ en_linea: false }).where('id', '=', e.semilla.recursos.luz).execute();
    const filtrada = await e.pedir('GET', `/v1/publico/${SLUG}`);
    expect(filtrada.cuerpo.profesionales.map((p: { id: string }) => p.id)).toEqual([e.semilla.recursos.ana]);
    expect(filtrada.cuerpo.servicios.map((s: { id: string }) => s.id)).not.toContain(e.semilla.servicios.unas);

    // Servicio o profesional no publicado falla en huecos como inexistente.
    const huecoOculto = await e.pedir('POST', `/v1/publico/${SLUG}/huecos`, {
      desde: MIERCOLES,
      hasta: MIERCOLES,
      servicios: [{ servicioId: e.semilla.servicios.unas }],
    });
    expect(huecoOculto).toMatchObject({ estado: 422, cuerpo: { codigo: 'REFERENCIA_INVALIDA' } });

    await e.db.updateTable('servicios').set({ en_linea: true }).where('id', '=', e.semilla.servicios.unas).execute();
    await e.db.updateTable('recursos').set({ en_linea: true }).where('id', '=', e.semilla.recursos.luz).execute();
  });

  it('sede inexistente, inactiva o sin reserva en línea dan el mismo 404', async () => {
    const inexistente = await e.pedir('GET', '/v1/publico/no-existe');
    expect(inexistente).toMatchObject({ estado: 404, cuerpo: { codigo: 'NO_ENCONTRADO' } });

    await e.db.updateTable('sedes').set({ activa: false }).where('id', '=', e.semilla.sedeId).execute();
    expect(await e.pedir('GET', `/v1/publico/${SLUG}`)).toMatchObject({ estado: 404, cuerpo: inexistente.cuerpo });

    await e.db
      .updateTable('sedes')
      .set({ activa: true, reserva_en_linea: false })
      .where('id', '=', e.semilla.sedeId)
      .execute();
    expect(await e.pedir('GET', `/v1/publico/${SLUG}`)).toMatchObject({ estado: 404, cuerpo: inexistente.cuerpo });
  });

  it('rechaza entradas inválidas, campos desconocidos y rangos mayores al máximo', async () => {
    expect(
      await e.pedir('POST', `/v1/publico/${SLUG}/huecos`, {
        desde: MIERCOLES,
        hasta: '2027-03-01',
        servicios: [{ servicioId: e.semilla.servicios.cejas }],
      }),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'RANGO_INVALIDO' } });
    expect(
      await e.pedir('POST', `/v1/publico/${SLUG}/huecos`, {
        desde: MIERCOLES,
        hasta: MIERCOLES,
        servicios: [{ servicio_id: e.semilla.servicios.cejas }],
      }),
    ).toMatchObject({ estado: 400, cuerpo: { codigo: 'ENTRADA_INVALIDA' } });
    expect(await e.pedir('POST', `/v1/publico/${SLUG}/reservas`, cuerpoReserva())).toMatchObject({
      estado: 400,
      cuerpo: { codigo: 'FALTA_CLAVE_IDEMPOTENCIA' },
    });
  });
});

describe('flujo completo: ficha -> huecos -> reservar -> gestionar -> mover -> cancelar', () => {
  it('recorre todo el ciclo y emite los eventos y cookies correctos', async () => {
    const eventos: Evento[] = [];
    const soltar = e.deps.eventos.suscribir(e.semilla.empresaId, (x) => eventos.push(x));

    const ficha = await e.pedir('GET', `/v1/publico/${SLUG}`);
    expect(ficha.estado).toBe(200);

    const huecos = await e.pedir('POST', `/v1/publico/${SLUG}/huecos`, {
      desde: MIERCOLES,
      hasta: MIERCOLES,
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
    });
    expect(huecos.estado).toBe(200);
    const primerHueco = huecos.cuerpo.dias[0].huecos[0];
    expect(primerHueco.fecha).toBe(MIERCOLES);

    const creada = await reservar({ hora: primerHueco.hora });
    expect(creada.estado).toBe(201);
    expect(creada.cuerpo.enlaceGestion).toMatch(/^\/gestion\?negocio=estudio-demo#[A-Za-z0-9_-]{30,}$/);
    expect(creada.cuerpo.reserva).toMatchObject({
      estado: 'reservada',
      negocio: 'Estudio Demo',
      sede: 'Sede Centro',
      slug: SLUG,
      precioTotalCop: 45_000,
      anticipoCop: 0,
      anticipoVenceEn: null,
      cancelable: true,
      modificable: true,
      cambiosRestantes: 2,
      version: 1,
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana, profesional: 'Ana' }],
    });
    expect(creada.cookies[0]).toMatchObject({
      name: 'nacar_gestion',
      path: '/v1/gestion',
      httpOnly: true,
      sameSite: 'Strict',
    });

    // Consentimientos registrados con canal en_linea.
    const consentimientos = await e.db.selectFrom('consentimientos').selectAll().orderBy('tipo').execute();
    expect(consentimientos).toMatchObject([
      { tipo: 'datos_personales', version_texto: '1', canal: 'en_linea' },
      { tipo: 'politica_reserva', version_texto: '1', canal: 'en_linea' },
    ]);

    // La cookie abre GET /gestion con 200.
    const cookieInicial = cookieDe(creada);
    const abierta = await e.pedir('GET', '/v1/gestion', undefined, { cookie: cookieInicial });
    expect(abierta).toMatchObject({ estado: 200, cuerpo: creada.cuerpo.reserva });

    // El enlace se canjea una sola vez (dos canjes simultáneos: solo uno gana).
    const token = tokenDeEnlace(creada.cuerpo.enlaceGestion);
    const canjes = await Promise.all([
      e.pedir('POST', '/v1/gestion/sesion', { token }),
      e.pedir('POST', '/v1/gestion/sesion', { token }),
    ]);
    expect(canjes.map((x) => x.estado).sort()).toEqual([200, 401]);
    expect(canjes.find((x) => x.estado === 401)!.cuerpo.codigo).toBe('ENLACE_INVALIDO');
    const cookie = cookieDe(canjes.find((x) => x.estado === 200)!);

    // Enlace usado o inventado responden el mismo ENLACE_INVALIDO.
    const inventado = await e.pedir('POST', '/v1/gestion/sesion', { token: 'token-inventado-que-no-existe-123456' });
    const usado = await e.pedir('POST', '/v1/gestion/sesion', { token });
    expect(inventado).toMatchObject({ estado: 401, cuerpo: { codigo: 'ENLACE_INVALIDO' } });
    expect(usado).toEqual(inventado);

    // GET /gestion/huecos usa los mismos servicios y excluye la propia cita.
    const huecosMover = await e.pedir('GET', `/v1/gestion/huecos?desde=${MIERCOLES}&hasta=${JUEVES}`, undefined, {
      cookie,
    });
    expect(huecosMover.estado).toBe(200);
    expect(huecosMover.cuerpo.dias[0].huecos.some((h: { hora: string }) => h.hora === primerHueco.hora)).toBe(true);

    // Mover conserva precio aunque suba el catálogo y descuenta cambiosRestantes.
    await e.db
      .updateTable('servicios')
      .set({ precio_cop: 99_000 })
      .where('id', '=', e.semilla.servicios.cejas)
      .execute();
    const movida = await e.pedir('POST', '/v1/gestion/mover', { version: 1, fecha: JUEVES, hora: '11:00' }, { cookie });
    await e.db
      .updateTable('servicios')
      .set({ precio_cop: 45_000 })
      .where('id', '=', e.semilla.servicios.cejas)
      .execute();
    expect(movida.estado).toBe(200);
    expect(movida.cuerpo).toMatchObject({
      desde: '2027-01-07T16:00:00.000Z',
      precioTotalCop: 45_000,
      cambiosRestantes: 1,
      version: 2,
    });

    // Cancelar con motivo vacío aplica motivo por defecto y libera la agenda.
    const cancelada = await e.pedir('POST', '/v1/gestion/cancelar', { version: 2 }, { cookie });
    soltar();
    expect(cancelada.estado).toBe(200);
    expect(cancelada.cuerpo).toMatchObject({
      estado: 'cancelada',
      cancelable: false,
      modificable: false,
      cambiosRestantes: 0,
      version: 3,
    });
    expect(await e.db.selectFrom('ocupaciones').selectAll().execute()).toHaveLength(0);
    const citaBd = await e.db.selectFrom('citas').selectAll().executeTakeFirstOrThrow();
    expect(citaBd.motivo_cancelacion).toBe('Cancelada por la clienta');
    expect(citaBd.tipo_cancelacion).toBe('a_tiempo');
    expect(eventos.map((x) => x.tipo)).toEqual(['cita.creada', 'cita.actualizada', 'cita.cancelada']);
    expect(eventos[1]!.ubicacionAnterior).toMatchObject({ desde: creada.cuerpo.reserva.desde });

    const historial = await e.db.selectFrom('historial_citas').selectAll().orderBy('orden').execute();
    expect(historial.map((h) => [h.accion, h.usuario_id])).toEqual([
      ['creada', null],
      ['movida', null],
      ['cancelada', null],
    ]);
  });

  it('la sesión dura 30 minutos sin renovarse y el enlace vence a las 24 horas', async () => {
    const creada = await reservar();
    const cookie = cookieDe(creada);
    const token = tokenDeEnlace(creada.cuerpo.enlaceGestion);

    e.ponerHora('2027-01-04T13:20:00Z');
    expect((await e.pedir('GET', '/v1/gestion', undefined, { cookie })).estado).toBe(200);
    // 31 minutos después de crearse: no se renovó en el minuto 20.
    e.ponerHora('2027-01-04T13:31:00Z');
    expect(await e.pedir('GET', '/v1/gestion', undefined, { cookie })).toMatchObject({
      estado: 401,
      cuerpo: { codigo: 'ENLACE_INVALIDO' },
    });

    // 24h + 1 min: el enlace venció.
    e.ponerHora('2027-01-05T13:01:00Z');
    expect(await e.pedir('POST', '/v1/gestion/sesion', { token })).toMatchObject({
      estado: 401,
      cuerpo: { codigo: 'ENLACE_INVALIDO' },
    });
  });
});

describe('concurrencia, idempotencia y privacidad en errores', () => {
  it('dos peticiones simultáneas con la misma clave dejan una cita y nunca guardan el token en idempotencia', async () => {
    const eventos: Evento[] = [];
    const soltar = e.deps.eventos.suscribir(e.semilla.empresaId, (x) => eventos.push(x));
    const k = clave('idem');
    const [a, b] = await Promise.all([reservar({}, k), reservar({}, k)]);
    soltar();
    expect([a.estado, b.estado]).toEqual([201, 201]);
    expect(await e.db.selectFrom('citas').selectAll().execute()).toHaveLength(1);
    expect(eventos).toHaveLength(1);
    expect(a.cuerpo.enlaceGestion).not.toBe(b.cuerpo.enlaceGestion);

    const filaIdem = await e.db.selectFrom('idempotencia').selectAll().executeTakeFirstOrThrow();
    const cita = await e.db.selectFrom('citas').select('id').executeTakeFirstOrThrow();
    expect(filaIdem.respuesta).toEqual({ citaId: cita.id });
    expect(JSON.stringify(filaIdem)).not.toContain(tokenDeEnlace(a.cuerpo.enlaceGestion));
    expect(JSON.stringify(filaIdem)).not.toContain(tokenDeEnlace(b.cuerpo.enlaceGestion));

    // Reutilizar la misma clave con otros datos responde 409.
    expect(await reservar({ hora: '11:00' }, k)).toMatchObject({
      estado: 409,
      cuerpo: { codigo: 'CLAVE_REUTILIZADA' },
    });
  });

  it('dos personas simultáneas al mismo hueco: una gana y la otra recibe 422 sin filtrar ids', async () => {
    const [a, b] = await Promise.all([
      reservar({ cliente: { nombre: 'Uno', apellido: '', celular: '+573001000001', correo: null } }),
      reservar({ cliente: { nombre: 'Dos', apellido: '', celular: '+573001000002', correo: null } }),
    ]);
    expect([a.estado, b.estado].sort()).toEqual([201, 422]);
    const fallo = [a, b].find((x) => x.estado === 422)!;
    expect(fallo.cuerpo).toMatchObject({ codigo: 'CONFLICTOS', forzable: false });
    for (const c of fallo.cuerpo.conflictos) expect([c.recursoId, c.citaId]).toEqual([null, null]);

    // Un tercer intento secuencial al hueco ocupado tampoco filtra recursoId ni citaId.
    const tercero = await reservar({
      cliente: { nombre: 'Tres', apellido: '', celular: '+573001000003', correo: null },
    });
    expect(tercero).toMatchObject({ estado: 422, cuerpo: { codigo: 'CONFLICTOS' } });
    for (const c of tercero.cuerpo.conflictos) expect([c.recursoId, c.citaId]).toEqual([null, null]);
  });

  it('dos reservas simultáneas que crean la misma clienta nueva se completan ambas sin duplicarla', async () => {
    const nueva = { nombre: 'Misma', apellido: 'Persona', celular: '+573009998877', correo: null };
    const [a, b] = await Promise.all([
      reservar({ hora: '10:00', cliente: nueva }),
      reservar({ hora: '11:00', cliente: nueva }),
    ]);
    expect([a.estado, b.estado]).toEqual([201, 201]);
    const clientes = await e.db.selectFrom('clientes').selectAll().where('celular', '=', nueva.celular).execute();
    expect(clientes).toHaveLength(1);
  });
});

describe('reglas de política, límites, anticipo y clientas', () => {
  it('versionPolitica distinta responde 409 CAMBIOS_PENDIENTES', async () => {
    const r = await reservar({ versionPolitica: '99' });
    expect(r).toMatchObject({
      estado: 409,
      cuerpo: { codigo: 'CAMBIOS_PENDIENTES', mensaje: 'La política cambió. Léela otra vez.' },
    });
  });

  it('cancelableEnLinea: false se refleja en ficha y reserva y bloquea cancelar con NO_CANCELABLE', async () => {
    await e.db.updateTable('sedes').set({ cancelable_en_linea: false }).where('id', '=', e.semilla.sedeId).execute();
    expect((await e.pedir('GET', `/v1/publico/${SLUG}`)).cuerpo.sede.cancelableEnLinea).toBe(false);
    const creada = await reservar();
    expect(creada.cuerpo.reserva.cancelable).toBe(false);
    const cancelar = await e.pedir('POST', '/v1/gestion/cancelar', { version: 1 }, { cookie: cookieDe(creada) });
    expect(cancelar).toMatchObject({ estado: 422, cuerpo: { codigo: 'NO_CANCELABLE' } });
  });

  it('fuera del límite de horas no permite mover, pedir huecos ni cancelar', async () => {
    const creada = await reservar({ fecha: MARTES, hora: '10:00' });
    const cookie = cookieDe(creada);
    // Martes 10:00 Bogotá = 15:00 UTC. Lunes 15:01 UTC = menos de 24h.
    e.ponerHora('2027-01-04T15:01:00Z');
    // Creamos sesión vigente en el nuevo reloj canjeando el enlace.
    const sesion = await e.pedir('POST', '/v1/gestion/sesion', { token: tokenDeEnlace(creada.cuerpo.enlaceGestion) });
    expect(sesion.cuerpo).toMatchObject({ cancelable: false, modificable: false, cambiosRestantes: 0 });
    const cookieNueva = cookieDe(sesion);
    expect(
      await e.pedir('GET', `/v1/gestion/huecos?desde=${MIERCOLES}&hasta=${MIERCOLES}`, undefined, {
        cookie: cookieNueva,
      }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'NO_MODIFICABLE' } });
    expect(
      await e.pedir(
        'POST',
        '/v1/gestion/mover',
        { version: 1, fecha: MIERCOLES, hora: '10:00' },
        { cookie: cookieNueva },
      ),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'NO_MODIFICABLE' } });
    expect(await e.pedir('POST', '/v1/gestion/cancelar', { version: 1 }, { cookie: cookieNueva })).toMatchObject({
      estado: 422,
      cuerpo: { codigo: 'NO_CANCELABLE' },
    });
    expect(cookie).toBeTruthy();
  });

  it('al alcanzar el máximo de cambios responde NO_MODIFICABLE', async () => {
    await e.db.updateTable('sedes').set({ max_cambios_cliente: 1 }).where('id', '=', e.semilla.sedeId).execute();
    const creada = await reservar();
    const cookie = cookieDe(creada);
    const primera = await e.pedir(
      'POST',
      '/v1/gestion/mover',
      { version: 1, fecha: MIERCOLES, hora: '11:00' },
      { cookie },
    );
    expect(primera.cuerpo).toMatchObject({ modificable: false, cambiosRestantes: 0, version: 2 });
    const segunda = await e.pedir(
      'POST',
      '/v1/gestion/mover',
      { version: 2, fecha: MIERCOLES, hora: '12:00' },
      { cookie },
    );
    expect(segunda).toMatchObject({ estado: 422, cuerpo: { codigo: 'NO_MODIFICABLE' } });
  });

  it('servicio con anticipo crea en pendiente_anticipo con vencimiento y libera al vencer', async () => {
    const labios = { servicios: [{ servicioId: e.semilla.servicios.labios, profesionalId: e.semilla.recursos.ana }] };
    const creada = await reservar(labios);
    expect(creada.estado).toBe(201);
    expect(creada.cuerpo.reserva).toMatchObject({
      estado: 'pendiente_anticipo',
      anticipoCop: 126_000,
      anticipoVenceEn: '2027-01-04T13:30:00.000Z',
    });

    e.ponerHora('2027-01-04T13:31:00Z');
    const otra = await reservar({
      ...labios,
      cliente: { nombre: 'Otra', apellido: '', celular: '+573005556677', correo: null },
    });
    expect(otra.estado).toBe(201);
  });

  it('no modifica datos de una clienta existente, solo enciende aceptaWhatsapp y bloquea inactivas', async () => {
    // Sofía ya existe con aceptaWhatsapp=true; mandar otros datos y aceptaWhatsapp=false no cambia nada.
    const r1 = await reservar({
      cliente: { nombre: 'Intruso', apellido: 'Falso', celular: '+573000000001', correo: 'otro@example.com' },
      aceptaWhatsapp: false,
      aceptaCorreo: false,
    });
    expect(r1.estado).toBe(201);
    const sofia = await e.db
      .selectFrom('clientes')
      .selectAll()
      .where('id', '=', e.semilla.clientes.sofia)
      .executeTakeFirstOrThrow();
    expect(sofia).toMatchObject({
      nombre: 'Sofía',
      apellido: 'Prueba',
      correo: 'sofia@example.com',
      acepta_whatsapp: true,
    });

    // Camila existe con aceptaWhatsapp=false; reservar aceptando WhatsApp lo enciende sin tocar nombre ni correo.
    const r2 = await reservar({
      hora: '11:00',
      cliente: { nombre: 'Intruso', apellido: 'Dos', celular: '+573000000003', correo: 'nuevo@example.com' },
      aceptaWhatsapp: true,
    });
    expect(r2.estado).toBe(201);
    const camila = await e.db
      .selectFrom('clientes')
      .selectAll()
      .where('id', '=', e.semilla.clientes.camila)
      .executeTakeFirstOrThrow();
    expect(camila).toMatchObject({
      nombre: 'Camila',
      apellido: 'Ficticia',
      correo: 'camila@example.com',
      acepta_whatsapp: true,
    });
    await e.db
      .updateTable('clientes')
      .set({ acepta_whatsapp: false })
      .where('id', '=', e.semilla.clientes.camila)
      .execute();

    // Clienta nueva sin correo con aceptaCorreo=true queda con acepta_correo=false.
    const sinCorreo = await reservar({
      hora: '12:00',
      cliente: { nombre: 'Elena', apellido: 'SinCorreo', celular: '+573007778899', correo: null },
      aceptaCorreo: true,
    });
    expect(sinCorreo.estado).toBe(201);
    const elena = await e.db
      .selectFrom('clientes')
      .selectAll()
      .where('celular', '=', '+573007778899')
      .executeTakeFirstOrThrow();
    expect(elena.acepta_correo).toBe(false);

    // Clienta inactiva no puede reservar en línea.
    await e.db.updateTable('clientes').set({ activo: false }).where('id', '=', e.semilla.clientes.valentina).execute();
    const inactiva = await reservar({
      hora: '12:30',
      cliente: { nombre: 'Valentina', apellido: '', celular: '+573000000002', correo: null },
    });
    await e.db.updateTable('clientes').set({ activo: true }).where('id', '=', e.semilla.clientes.valentina).execute();
    expect(inactiva).toMatchObject({
      estado: 422,
      cuerpo: { codigo: 'REGLA_NEGOCIO', mensaje: 'Comunícate con el negocio para reservar.' },
    });
  });

  it('al mover detecta conflicto de la misma clienta sin filtrar citaId y valida versión', async () => {
    const primera = await reservar({
      hora: '10:00',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
      cliente: { nombre: 'Sofía', apellido: 'Prueba', celular: '+573000000001', correo: null },
    });
    const segunda = await reservar({
      hora: '11:00',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.luz }],
      cliente: { nombre: 'Sofía', apellido: 'Prueba', celular: '+573000000001', correo: null },
    });
    expect([primera.estado, segunda.estado]).toEqual([201, 201]);
    const cookie = cookieDe(segunda);

    const cruce = await e.pedir(
      'POST',
      '/v1/gestion/mover',
      { version: 1, fecha: MIERCOLES, hora: '10:00' },
      { cookie },
    );
    expect(cruce).toMatchObject({
      estado: 422,
      cuerpo: {
        codigo: 'CONFLICTOS',
        conflictos: [{ tipo: 'cliente_ocupado', recursoId: null, citaId: null }],
      },
    });

    expect(
      await e.pedir('POST', '/v1/gestion/mover', { version: 99, fecha: MIERCOLES, hora: '12:00' }, { cookie }),
    ).toMatchObject({ estado: 409, cuerpo: { codigo: 'CAMBIOS_PENDIENTES' } });
  });
});

describe('aislamiento entre empresas y pedir enlace', () => {
  it('un slug de otra empresa no da acceso a servicios ni citas de la nuestra', async () => {
    const { id: otraEmpresa } = await e.db
      .insertInto('empresas')
      .values({ nombre: 'Otro Estudio', slug: 'otro-estudio' })
      .returning('id')
      .executeTakeFirstOrThrow();
    await e.db
      .insertInto('sedes')
      .values({ empresa_id: otraEmpresa, nombre: 'Otra Sede', slug: 'otro-estudio', reserva_en_linea: true })
      .execute();

    const fichaOtra = await e.pedir('GET', '/v1/publico/otro-estudio');
    expect(fichaOtra.estado).toBe(200);
    expect(fichaOtra.cuerpo).toMatchObject({ nombre: 'Otro Estudio', servicios: [], profesionales: [] });

    const intentoCruzado = await reservar({}, clave(), 'otro-estudio');
    expect(intentoCruzado).toMatchObject({ estado: 422, cuerpo: { codigo: 'REFERENCIA_INVALIDA' } });
  });

  it('pedir enlace siempre responde ok, respeta permiso de WhatsApp y tolera fallos del notificador', async () => {
    // Celular inexistente -> ok, sin envíos.
    expect(await e.pedir('POST', `/v1/publico/${SLUG}/enlaces`, { celular: '+573009990000' })).toMatchObject({
      estado: 200,
      cuerpo: { ok: true },
    });
    expect(e.notificador.enviados).toHaveLength(0);

    // Camila sin permiso de WhatsApp -> tiene cita, pero no se envía nada.
    await reservar({
      cliente: { nombre: 'Camila', apellido: 'Ficticia', celular: '+573000000003', correo: null },
      aceptaWhatsapp: false,
    });
    expect(await e.pedir('POST', `/v1/publico/${SLUG}/enlaces`, { celular: '+573000000003' })).toMatchObject({
      estado: 200,
      cuerpo: { ok: true },
    });
    expect(e.notificador.enviados).toHaveLength(0);

    // Sofía con permiso de WhatsApp -> recibe enlace válido que abre la gestión.
    await reservar({
      hora: '11:00',
      cliente: { nombre: 'Sofía', apellido: 'Prueba', celular: '+573000000001', correo: null },
      aceptaWhatsapp: true,
    });
    expect(await e.pedir('POST', `/v1/publico/${SLUG}/enlaces`, { celular: '+573000000001' })).toMatchObject({
      estado: 200,
      cuerpo: { ok: true },
    });
    expect(e.notificador.enviados).toHaveLength(1);
    const aviso = e.notificador.enviados[0]!;
    expect(aviso).toMatchObject({
      canal: 'whatsapp',
      destino: '+573000000001',
      plantilla: 'enlace',
      datos: { nombre: 'Sofía' },
    });
    expect(aviso.datos.enlace).toMatch(/^\/gestion\?negocio=estudio-demo#/);
    const abierta = await e.pedir('POST', '/v1/gestion/sesion', { token: tokenDeEnlace(aviso.datos.enlace!) });
    expect(abierta.estado).toBe(200);

    // Un fallo del notificador no cambia el 200 { ok: true }.
    const enviarOriginal = e.notificador.enviar;
    e.notificador.enviar = () => Promise.reject(new Error('caído'));
    try {
      expect(await e.pedir('POST', `/v1/publico/${SLUG}/enlaces`, { celular: '+573000000001' })).toMatchObject({
        estado: 200,
        cuerpo: { ok: true },
      });
    } finally {
      e.notificador.enviar = enviarOriginal;
    }
  });
});

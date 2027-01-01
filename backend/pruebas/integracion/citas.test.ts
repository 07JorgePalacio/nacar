import type { Evento } from '@nacar/contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';

const LUNES = '2027-01-04';
const MARTES = '2027-01-05';
const DOMINGO = '2027-01-10';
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

const cita = (cambios: Record<string, unknown> = {}) => ({
  sedeId: e.semilla.sedeId,
  clienteId: e.semilla.clientes.sofia,
  fecha: MARTES,
  hora: '10:00',
  servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
  ...cambios,
});
const crear = async (cambios: Record<string, unknown> = {}) => {
  const r = await e.como('duena')('POST', '/v1/citas', cita(cambios));
  expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
  return r.cuerpo;
};
const filas = () => e.db.selectFrom('ocupaciones').selectAll().execute();

describe('crear', () => {
  it('da el mismo precio, duración e instantes en vista previa, creación, lectura y evento', async () => {
    const eventos: Evento[] = [];
    const soltar = e.deps.eventos.suscribir(e.semilla.empresaId, (x) => eventos.push(x));
    const { clienteId, sedeId, fecha, hora, servicios } = cita();
    const previa = await e.como('duena')('POST', '/v1/citas/vista-previa', {
      clienteId,
      sedeId,
      fecha,
      hora,
      servicios,
    });
    const r = await e.como('duena')('POST', '/v1/citas', cita(), { 'x-correlacion-id': 'pestana-1' });
    soltar();
    expect(previa.cuerpo).toMatchObject({ disponible: true, duracionMin: 30, precioTotalCop: 45_000 });
    for (const campo of ['desde', 'hasta', 'precioTotalCop']) expect(r.cuerpo[campo], campo).toBe(previa.cuerpo[campo]);
    expect(r.cuerpo).toMatchObject({ desde: '2027-01-05T15:00:00.000Z', estado: 'reservada', version: 1 });
    expect((await e.como('duena')('GET', `/v1/citas/${r.cuerpo.id}`)).cuerpo).toEqual(r.cuerpo);
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({ tipo: 'cita.creada', correlacionId: 'pestana-1', datos: r.cuerpo });
  });
  it('de dos reservas simultáneas solo entra una', async () => {
    const pedir = (clienteId: string) => e.como('duena')('POST', '/v1/citas', cita({ clienteId }));
    await e.como('duena')('GET', '/v1/sesion');
    const r = await Promise.all([pedir(e.semilla.clientes.sofia), pedir(e.semilla.clientes.camila)]);
    expect(r.map((x) => x.estado).sort()).toEqual([201, 422]);
    expect(r.find((x) => x.estado === 422)!.cuerpo).toMatchObject({
      codigo: 'CONFLICTOS',
      forzable: false,
      conflictos: [{ tipo: 'recurso_ocupado', severidad: 'bloqueo' }],
    });
    expect(await filas()).toHaveLength(1);
  });
  it('una hora ocupada no se fuerza nunca', async () => {
    await crear();
    const r = await e.como('duena')('POST', '/v1/citas', cita({ clienteId: e.semilla.clientes.camila, forzar: true }));
    expect(r).toMatchObject({ estado: 422, cuerpo: { codigo: 'CONFLICTOS', forzable: false } });
  });
  it('abrir un día cerrado pide forzar y permiso', async () => {
    const cerrado = cita({ fecha: DOMINGO });
    expect((await e.como('duena')('POST', '/v1/citas', cerrado)).cuerpo).toMatchObject({
      codigo: 'CONFLICTOS',
      forzable: true,
    });
    const recepcion = await e.como('recepcion')('POST', '/v1/citas', { ...cerrado, forzar: true });
    expect(recepcion).toMatchObject({ estado: 403, cuerpo: { codigo: 'SIN_PERMISO' } });
    expect((await e.como('duena')('POST', '/v1/citas', { ...cerrado, forzar: true })).estado).toBe(201);
  });
  it('avisa si la clienta ya tiene otra cita a esa hora', async () => {
    await crear();
    const otra = { servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.luz }] };
    const r = await e.como('recepcion')('POST', '/v1/citas', cita(otra));
    expect(r.cuerpo.conflictos.map((c: { tipo: string }) => c.tipo)).toEqual(['cliente_ocupado']);
    expect((await e.como('recepcion')('POST', '/v1/citas', cita({ ...otra, forzar: true }))).estado).toBe(201);
  });
  it.each([
    [{ hora: '25:00' }, 400, 'ENTRADA_INVALIDA'],
    [{ hora: '9:00' }, 400, 'ENTRADA_INVALIDA'],
    [{ fecha: '2027-02-30' }, 400, 'ENTRADA_INVALIDA'],
    [{ servicios: [] }, 400, 'ENTRADA_INVALIDA'],
    [{ cliente_id: 'x' }, 400, 'ENTRADA_INVALIDA'],
    [{ notas: null }, 400, 'ENTRADA_INVALIDA'],
    [{ fecha: '2027-01-03' }, 422, 'CONFLICTOS'],
    [{ clienteId: '00000000-0000-4000-8000-000000000000' }, 422, 'REFERENCIA_INVALIDA'],
    [{ sedeId: '00000000-0000-4000-8000-000000000000' }, 404, 'NO_ENCONTRADO'],
  ])('rechaza %j con %i', async (cambios, estado, codigo) => {
    expect(await e.como('duena')('POST', '/v1/citas', cita(cambios))).toMatchObject({ estado, cuerpo: { codigo } });
  });
});

describe('editar', () => {
  it('de dos cambios con la misma versión el segundo recibe 409 y no pisa el precio', async () => {
    const { id, version } = await crear();
    const r = await Promise.all(
      [70_000, 80_000].map((precioTotalCop) =>
        e.como('duena')('PATCH', `/v1/citas/${id}`, { version, precioTotalCop }),
      ),
    );
    expect(r.map((x) => x.estado).sort()).toEqual([200, 409]);
    expect(r.find((x) => x.estado === 409)!.cuerpo.codigo).toBe('CAMBIOS_PENDIENTES');
    const guardada = (await e.como('duena')('GET', `/v1/citas/${id}`)).cuerpo;
    expect(guardada.precioTotalCop).toBe(r.find((x) => x.estado === 200)!.cuerpo.precioTotalCop);
    expect(guardada.version).toBe(2);
  });
  it('se puede correr sobre su propio horario, conserva lo pactado y dice de dónde salió', async () => {
    const c = await crear({ servicios: [{ servicioId: e.semilla.servicios.unas, profesionalId: null }] });
    await e.db
      .updateTable('servicios')
      .set({ precio_cop: 99_000 })
      .where('id', '=', e.semilla.servicios.unas)
      .execute();
    const eventos: Evento[] = [];
    const soltar = e.deps.eventos.suscribir(e.semilla.empresaId, (x) => eventos.push(x));
    const r = await e.como('duena')('PATCH', `/v1/citas/${c.id}`, { version: 1, fecha: MARTES, hora: '10:30' });
    soltar();
    await e.db
      .updateTable('servicios')
      .set({ precio_cop: 60_000 })
      .where('id', '=', e.semilla.servicios.unas)
      .execute();
    expect(r.cuerpo).toMatchObject({ desde: '2027-01-05T15:30:00.000Z', precioTotalCop: 60_000, version: 2 });
    expect(r.cuerpo.servicios[0]).toMatchObject({ precioCop: 60_000, profesionalFija: false });
    expect(eventos[0]!.ubicacionAnterior).toMatchObject({ desde: c.desde, recursoIds: [e.semilla.recursos.luz] });
    expect(await filas()).toHaveLength(1);
  });
  it('editar una cancelada no la revive', async () => {
    const { id } = await crear();
    await e.como('duena')('POST', `/v1/citas/${id}/cancelar`, { version: 1, motivo: 'Viaje', por: 'cliente' });
    const r = await e.como('duena')('PATCH', `/v1/citas/${id}`, { version: 2, notas: 'Llamar', precioTotalCop: 1_000 });
    expect(r).toMatchObject({ estado: 200, cuerpo: { estado: 'cancelada', notas: 'Llamar', precioTotalCop: 1_000 } });
    const mover = await e.como('duena')('PATCH', `/v1/citas/${id}`, { version: 3, fecha: MARTES, hora: '11:00' });
    expect(mover).toMatchObject({ estado: 422, cuerpo: { codigo: 'CITA_CERRADA' } });
    expect(await filas()).toHaveLength(0);
  });
  it('omitir conserva, el texto vacío borra y el estado no entra por aquí', async () => {
    const { id } = await crear({ notas: 'Alergia' });
    const ruta = `/v1/citas/${id}`;
    expect((await e.como('duena')('PATCH', ruta, { version: 1, precioTotalCop: 5 })).cuerpo.notas).toBe('Alergia');
    expect((await e.como('duena')('PATCH', ruta, { version: 2, notas: '' })).cuerpo.notas).toBe('');
    expect((await e.como('duena')('PATCH', ruta, { version: 3, estado: 'finalizada' })).estado).toBe(400);
    expect((await e.como('duena')('PATCH', ruta, { version: 3, hora: '11:00' })).estado).toBe(400);
  });
});

describe('estados', () => {
  const estado = (id: string, version: number, a: string, rol: 'duena' | 'recepcion' = 'recepcion') =>
    e.como(rol)('POST', `/v1/citas/${id}/estado`, { version, estado: a });
  it('recorre el camino normal y solo reabre la dueña, con motivo', async () => {
    const { id } = await crear();
    for (const [i, a] of ['confirmada', 'llego', 'en_servicio', 'finalizada'].entries())
      expect((await estado(id, i + 1, a)).cuerpo.estado).toBe(a);
    expect((await estado(id, 5, 'reservada', 'duena')).cuerpo.codigo).toBe('TRANSICION_INVALIDA');
    const reabrir = (rol: 'duena' | 'recepcion') =>
      e.como(rol)('POST', `/v1/citas/${id}/reabrir`, { version: 5, motivo: 'Se cerró por error' });
    expect((await reabrir('recepcion')).estado).toBe(403);
    expect((await reabrir('duena')).cuerpo.estado).toBe('reservada');
    const h = (await e.como('duena')('GET', `/v1/citas/${id}/historial`)).cuerpo.movimientos;
    expect(h.map((m: { aEstado: string }) => m.aEstado)).toEqual([
      'reservada',
      'confirmada',
      'llego',
      'en_servicio',
      'finalizada',
      'reservada',
    ]);
    expect(h.at(-1)).toMatchObject({ accion: 'reabierta', motivo: 'Se cerró por error', usuario: 'Dueña Demo' });
  });
  it('cancelar libera la hora; restaurar solo si sigue libre', async () => {
    const a = await crear();
    const cancelada = await e.como('recepcion')('POST', `/v1/citas/${a.id}/cancelar`, {
      version: 1,
      motivo: 'Viaje',
      por: 'cliente',
    });
    expect(cancelada.cuerpo).toMatchObject({ estado: 'cancelada', tipoCancelacion: 'a_tiempo' });
    const b = await crear({ clienteId: e.semilla.clientes.camila });
    const restaurar = (version: number) =>
      e.como('duena')('POST', `/v1/citas/${a.id}/restaurar`, { version, forzar: true });
    expect((await restaurar(2)).cuerpo.codigo).toBe('CONFLICTOS');
    await e.como('duena')('POST', `/v1/citas/${b.id}/cancelar`, { version: 1, motivo: 'Error', por: 'negocio' });
    expect((await restaurar(2)).cuerpo).toMatchObject({ estado: 'reservada', motivoCancelacion: null, version: 3 });
    expect(await filas()).toHaveLength(1);
  });
  it('un anticipo vencido libera la hora sin esperar la tarea periódica', async () => {
    const labios = { servicios: [{ servicioId: e.semilla.servicios.labios, profesionalId: e.semilla.recursos.ana }] };
    const { id } = await crear(labios);
    await e.db
      .updateTable('citas')
      .set({ anticipo_vence_en: new Date('2027-01-04T13:30:00Z') })
      .where('id', '=', id)
      .execute();
    const otra = cita({ ...labios, clienteId: e.semilla.clientes.camila });
    expect((await e.como('duena')('POST', '/v1/citas', otra)).estado).toBe(422);
    e.ponerHora('2027-01-04T13:31:00Z');
    expect((await e.como('duena')('POST', '/v1/citas', otra)).estado).toBe(201);
    expect((await e.como('duena')('GET', `/v1/citas/${id}`)).cuerpo.estado).toBe('anticipo_vencido');
  });
});

describe('permisos y avisos', () => {
  it('la profesional solo ve y agenda lo suyo', async () => {
    const suya = await crear();
    const ajena = await crear({
      clienteId: e.semilla.clientes.camila,
      servicios: [{ servicioId: e.semilla.servicios.unas, profesionalId: e.semilla.recursos.luz }],
    });
    const pro = e.como('profesional');
    const lista = await pro('GET', `/v1/citas?sedeId=${e.semilla.sedeId}&desde=${LUNES}&hasta=${DOMINGO}`);
    expect(lista.cuerpo.citas.map((c: { id: string }) => c.id)).toEqual([suya.id]);
    for (const [metodo, ruta, cuerpo] of [
      ['GET', '', undefined],
      ['GET', '/historial', undefined],
      ['PATCH', '', { version: 1, notas: 'x' }],
      ['POST', '/cancelar', { version: 1, motivo: 'x', por: 'negocio' }],
    ] as const)
      expect((await pro(metodo, `/v1/citas/${ajena.id}${ruta}`, cuerpo)).estado, ruta).toBe(404);
    const enOtra = cita({
      hora: '15:00',
      servicios: ajena.servicios.map((s: { servicioId: string }) => ({
        servicioId: s.servicioId,
        profesionalId: e.semilla.recursos.luz,
      })),
    });
    expect((await pro('POST', '/v1/citas', enOtra)).estado).toBe(403);
  });
  it('sin contacto o sin permiso no hay avisos; con permiso se envía una vez', async () => {
    await crear({ clienteId: e.semilla.clientes.sinContacto });
    await crear({ clienteId: e.semilla.clientes.camila, hora: '11:00' });
    expect(await e.db.selectFrom('avisos').selectAll().execute()).toHaveLength(0);
    // Jueves: queda a más de 24 horas y alcanza a tener recordatorio.
    const { id } = await crear({ clienteId: e.semilla.clientes.valentina, fecha: '2027-01-07' });
    const antes = e.notificador.enviados.length;
    await Promise.all([e.casos.avisos.enviarPendientes(), e.casos.avisos.enviarPendientes()]);
    expect(e.notificador.enviados.slice(antes)).toMatchObject([{ canal: 'whatsapp', plantilla: 'confirmacion' }]);
    await e.como('duena')('POST', `/v1/citas/${id}/cancelar`, { version: 1, motivo: 'x', por: 'negocio' });
    const estados = await e.db.selectFrom('avisos').select(['plantilla', 'estado']).orderBy('plantilla').execute();
    expect(estados).toEqual([
      { plantilla: 'cancelacion', estado: 'pendiente' },
      { plantilla: 'confirmacion', estado: 'enviado' },
      { plantilla: 'recordatorio', estado: 'anulado' },
    ]);
  });
});

describe('huecos', () => {
  const pedir = (cambios: Record<string, unknown> = {}) =>
    e.como('duena')('POST', '/v1/disponibilidad/huecos', {
      sedeId: e.semilla.sedeId,
      desde: LUNES,
      hasta: MARTES,
      servicios: [{ servicioId: e.semilla.servicios.cejas }],
      ...cambios,
    });
  it('toda hora ofrecida se puede reservar', async () => {
    const { cuerpo } = await pedir();
    expect(cuerpo.dias).toHaveLength(2);
    const hueco = cuerpo.dias[1].huecos[0];
    expect(hueco).toMatchObject({ fecha: MARTES, hora: '09:00' });
    await crear({ hora: hueco.hora, servicios: [{ servicioId: hueco.servicios[0].servicioId }] });
  });
  it('limita el rango', async () => {
    expect(await pedir({ hasta: '2027-02-10' })).toMatchObject({ estado: 400, cuerpo: { codigo: 'RANGO_INVALIDO' } });
    expect(await pedir({ hasta: '2027-01-01' })).toMatchObject({ estado: 400, cuerpo: { codigo: 'RANGO_INVALIDO' } });
  });
});

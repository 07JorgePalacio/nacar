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
let n = 0;
const clave = () => ({ 'idempotency-key': `oculta-clave-${++n}-abcdef` });
const P = '/v1/publico/estudio-demo';
const reserva = (x: Record<string, unknown> = {}, c: Record<string, unknown> = {}) => ({
  fecha: '2027-01-06',
  hora: '11:00',
  servicios: [{ servicioId: e.semilla.servicios.cejas }],
  cliente: { nombre: 'Nueva', celular: '+573009998877', ...c },
  aceptaPolitica: true,
  aceptaDatos: true,
  versionPolitica: version,
  ...x,
});
let version = '';
beforeAll(async () => {
  version = (await e.pedir('GET', P)).cuerpo.sede.versionPolitica;
});
const reservar = (x = {}, c = {}, k = clave()) => e.pedir('POST', `${P}/reservas`, reserva(x, c), k);
const cookieDe = (r: Awaited<ReturnType<typeof reservar>>) => {
  const c = r.cookies.find((x) => x.name === 'nacar_gestion')!;
  return { cookie: `nacar_gestion=${c.value}` };
};
const token = (r: Awaited<ReturnType<typeof reservar>>) => r.cuerpo.enlaceGestion.split('#')[1] as string;

describe('ocultas: portal', () => {
  it('ficha sin datos internos', async () => {
    const r = await e.pedir('GET', P);
    expect(r.estado).toBe(200);
    const t = JSON.stringify(r.cuerpo);
    for (const x of [
      '@example.com',
      e.semilla.empresaId,
      e.semilla.sedeId,
      e.semilla.recursos.cabina,
      'Lámpara',
      'Sofía',
    ])
      expect(t).not.toContain(x);
    expect((await e.pedir('GET', '/v1/publico/no-existe')).estado).toBe(404);
  });
  it('reserva, cookie segura, enlace de un solo uso aun en carrera', async () => {
    const r = await reservar();
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
    const c = r.cookies.find((x) => x.name === 'nacar_gestion')!;
    expect(c).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/v1/gestion' });
    expect((await e.pedir('GET', '/v1/gestion', undefined, cookieDe(r))).estado).toBe(200);
    const canjes = await Promise.all([1, 2, 3].map(() => e.pedir('POST', '/v1/gestion/sesion', { token: token(r) })));
    expect(canjes.map((x) => x.estado).sort()).toEqual([200, 401, 401]);
    expect((await e.pedir('GET', '/v1/gestion', undefined, { cookie: `nacar_gestion=${token(r)}` })).estado).toBe(401);
    expect((await e.pedir('POST', '/v1/gestion/sesion', { token: c.value })).estado).toBe(401);
    expect((await e.pedir('GET', '/v1/gestion')).cuerpo.codigo).toBe('ENLACE_INVALIDO');
    const guardado = JSON.stringify([
      await e.db.selectFrom('idempotencia').selectAll().execute(),
      await e.db.selectFrom('enlaces_gestion').selectAll().execute(),
    ]);
    expect(guardado).not.toContain(token(r));
    expect(guardado).not.toContain(c.value);
  });
  it('vencimientos: enlace 24 h y sesión 30 min', async () => {
    const r = await reservar();
    e.ponerHora('2027-01-04T13:31:00Z');
    expect((await e.pedir('GET', '/v1/gestion', undefined, cookieDe(r))).estado).toBe(401);
    e.ponerHora('2027-01-05T13:01:00Z');
    expect((await e.pedir('POST', '/v1/gestion/sesion', { token: token(r) })).estado).toBe(401);
  });
  it('misma clave: una cita, repetición con enlace vivo', async () => {
    const k = clave();
    const r = await Promise.all([reservar({}, {}, k), reservar({}, {}, k)]);
    for (const x of r) expect([201, 409]).toContain(x.estado);
    expect(await contar('citas')).toBe(1);
    const otra = await reservar({}, {}, k);
    expect(otra.estado).toBe(201);
    expect((await e.pedir('POST', '/v1/gestion/sesion', { token: token(otra) })).estado).toBe(200);
    expect((await reservar({ hora: '12:00' }, {}, k)).cuerpo.codigo).toBe('CLAVE_REUTILIZADA');
  });
  it('mismo celular nuevo en paralelo: una sola clienta, sin 500', async () => {
    const r = await Promise.all([
      reservar({ hora: '09:00' }, { celular: '+573001112233' }),
      reservar({ hora: '15:00' }, { celular: '+573001112233' }),
    ]);
    expect(r.map((x) => x.estado)).toEqual([201, 201]);
    expect(await e.db.selectFrom('clientes').selectAll().where('celular', '=', '+573001112233').execute()).toHaveLength(
      1,
    );
  });
  it('no suplanta a una clienta ni filtra quién ocupa', async () => {
    await e.db
      .updateTable('clientes')
      .set({ acepta_whatsapp: true })
      .where('id', '=', e.semilla.clientes.sofia)
      .execute();
    expect(
      (
        await reservar(
          { aceptaWhatsapp: false },
          { nombre: 'Intrusa', correo: 'mala@example.com', celular: '+573000000001' },
        )
      ).estado,
    ).toBe(201);
    expect(
      await e.db
        .selectFrom('clientes')
        .selectAll()
        .where('id', '=', e.semilla.clientes.sofia)
        .executeTakeFirstOrThrow(),
    ).toMatchObject({ nombre: 'Sofía', correo: 'sofia@example.com', acepta_whatsapp: true });
    const s = [{ servicioId: e.semilla.servicios.unas }];
    const uno = await reservar({ servicios: s, fecha: '2027-01-07' }, { celular: '+573005550001' });
    expect(uno.estado).toBe(201);
    const dos = await reservar({ servicios: s, fecha: '2027-01-07' }, { celular: '+573005550002' });
    expect(dos).toMatchObject({ estado: 422, cuerpo: { codigo: 'CONFLICTOS' } });
    for (const c of dos.cuerpo.conflictos) expect(c).toMatchObject({ citaId: null, recursoId: null });
    expect(JSON.stringify(dos.cuerpo)).not.toContain(e.semilla.recursos.luz);
  });
  it('política vieja y casillas', async () => {
    expect((await reservar({ versionPolitica: 'vieja' })).cuerpo.codigo).toBe('CAMBIOS_PENDIENTES');
    expect((await reservar({ aceptaDatos: false })).estado).toBe(400);
    expect((await reservar({ forzar: true })).estado).toBe(400);
    expect((await reservar({ fecha: '2027-01-10' })).cuerpo).toMatchObject({ codigo: 'CONFLICTOS' });
    expect(await contar('citas')).toBe(0);
  });
});
describe('ocultas: gestión', () => {
  it('mover hasta el máximo y cancelar', async () => {
    const r = await reservar();
    const g = cookieDe(r);
    let v = r.cuerpo.reserva.version;
    for (const hora of ['12:00', '15:00']) {
      const m = await e.pedir('POST', '/v1/gestion/mover', { version: v, fecha: '2027-01-07', hora }, g);
      expect(m.estado, JSON.stringify(m.cuerpo)).toBe(200);
      v = m.cuerpo.version;
    }
    const lista = (await e.pedir('GET', '/v1/gestion', undefined, g)).cuerpo;
    expect(lista).toMatchObject({ modificable: false, cambiosRestantes: 0, cancelable: true });
    expect(
      (await e.pedir('POST', '/v1/gestion/mover', { version: v, fecha: '2027-01-08', hora: '11:00' }, g)).cuerpo.codigo,
    ).toBe('NO_MODIFICABLE');
    expect((await e.pedir('POST', '/v1/gestion/cancelar', { version: 1 }, g)).estado).toBe(409);
    expect((await e.pedir('POST', '/v1/gestion/cancelar', { version: v }, g)).cuerpo).toMatchObject({
      estado: 'cancelada',
      cancelable: false,
      modificable: false,
    });
    expect(await contar('ocupaciones')).toBe(0);
    expect((await e.pedir('POST', '/v1/gestion/cancelar', { version: v + 1 }, g)).cuerpo.codigo).toBe('NO_CANCELABLE');
  });
  it('política: apagada o fuera de plazo, UI y API coinciden', async () => {
    const r = await reservar({ fecha: '2027-01-04', hora: '15:00' });
    const g = cookieDe(r);
    expect(r.cuerpo.reserva).toMatchObject({ cancelable: false, modificable: false });
    expect((await e.pedir('POST', '/v1/gestion/cancelar', { version: 1 }, g)).cuerpo.codigo).toBe('NO_CANCELABLE');
    await e.db.updateTable('sedes').set({ cancelable_en_linea: false }).execute();
    const q = await reservar({}, { celular: '+573005550009' });
    expect(q.cuerpo.reserva).toMatchObject({ cancelable: false, modificable: true });
    expect((await e.pedir('POST', '/v1/gestion/cancelar', { version: 1 }, cookieDe(q))).cuerpo.codigo).toBe(
      'NO_CANCELABLE',
    );
  });
  it('mover conserva el precio aunque el servicio suba', async () => {
    const r = await reservar();
    await e.db
      .updateTable('servicios')
      .set({ precio_cop: 99_000 })
      .where('id', '=', e.semilla.servicios.cejas)
      .execute();
    const m = await e.pedir(
      'POST',
      '/v1/gestion/mover',
      { version: 1, fecha: '2027-01-07', hora: '15:00' },
      cookieDe(r),
    );
    await e.db
      .updateTable('servicios')
      .set({ precio_cop: 45_000 })
      .where('id', '=', e.semilla.servicios.cejas)
      .execute();
    expect(m.cuerpo.precioTotalCop).toBe(45_000);
  });
  it('pedir enlace no delata y solo envía con permiso', async () => {
    const antes = e.notificador.enviados.length;
    await reservar({}, { celular: '+573000000003' });
    await reservar({ hora: '15:00' }, { celular: '+573000000002' });
    for (const celular of ['+573000000003', '+573111111111', '+573000000002'])
      expect(await e.pedir('POST', `${P}/enlaces`, { celular })).toMatchObject({ estado: 200, cuerpo: { ok: true } });
    await new Promise((ok) => setTimeout(ok, 50));
    expect(e.notificador.enviados.length - antes).toBe(1);
  });
});

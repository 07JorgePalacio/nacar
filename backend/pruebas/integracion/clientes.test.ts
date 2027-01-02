import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';
import { CLAVE_DEMO } from '../../src/infraestructura/bd/semilla.ts';

let e: Entorno;
beforeAll(async () => {
  e = await crearEntorno();
});
afterAll(() => e.cerrar());

const nueva = {
  nombre: 'Mariana',
  apellido: 'Gómez',
  celular: '+573001112233',
  correo: 'Mariana@example.com',
  notas: 'Prefiere tardes',
  aceptaWhatsapp: true,
  aceptaCorreo: false,
};

describe('clientes', () => {
  it('crea con 201, lee igual y aplica valores por defecto', async () => {
    const r = await e.como('duena')('POST', '/v1/clientes', { nombre: 'Andrea' });
    expect(r.estado).toBe(201);
    expect(r.cuerpo).toMatchObject({
      nombre: 'Andrea',
      apellido: '',
      celular: null,
      correo: null,
      notas: '',
      aceptaWhatsapp: false,
      aceptaCorreo: false,
      activo: true,
      version: 1,
    });
    expect((await e.como('recepcion')('GET', `/v1/clientes/${r.cuerpo.id}`)).cuerpo).toEqual(r.cuerpo);
  });

  it('celular único en la empresa al crear y editar, pero permitido en otra empresa', async () => {
    const r = await e.como('duena')('POST', '/v1/clientes', nueva);
    expect(r.estado).toBe(201);
    expect(r.cuerpo.correo).toBe('mariana@example.com');

    expect(await e.como('duena')('POST', '/v1/clientes', { nombre: 'Otra', celular: nueva.celular })).toMatchObject({
      estado: 409,
      cuerpo: { codigo: 'YA_EXISTE' },
    });

    const otra = await e.como('duena')('POST', '/v1/clientes', { nombre: 'SinCel' });
    expect(
      await e.como('duena')('PATCH', `/v1/clientes/${otra.cuerpo.id}`, { version: 1, celular: nueva.celular }),
    ).toMatchObject({
      estado: 409,
      cuerpo: { codigo: 'YA_EXISTE' },
    });

    const { id: empresa_id } = await e.db
      .insertInto('empresas')
      .values({ nombre: 'Otra', slug: 'otra-cel' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: clienteAjeno } = await e.db
      .insertInto('clientes')
      .values({ empresa_id, nombre: 'Ajena', celular: nueva.celular })
      .returning('id')
      .executeTakeFirstOrThrow();
    expect(clienteAjeno).toBeTruthy();
    expect((await e.como('duena')('GET', `/v1/clientes/${clienteAjeno}`)).estado).toBe(404);
    expect((await e.como('duena')('PATCH', `/v1/clientes/${clienteAjeno}`, { version: 1, nombre: 'X' })).estado).toBe(
      404,
    );
  });

  it('PATCH conserva omitidos, "" vacía textos, null quita contacto, version vieja da 409 y desactiva sin borrar', async () => {
    const creada = await e.como('duena')('POST', '/v1/clientes', {
      nombre: 'Daniela',
      apellido: 'Ruiz',
      celular: '+573009998877',
      correo: 'daniela@example.com',
      notas: 'Alergia',
    });
    const ruta = `/v1/clientes/${creada.cuerpo.id}`;

    const p1 = await e.como('recepcion')('PATCH', ruta, {
      version: 1,
      apellido: '',
      notas: '',
      celular: null,
      correo: null,
    });
    expect(p1.estado).toBe(200);
    expect(p1.cuerpo).toMatchObject({
      nombre: 'Daniela',
      apellido: '',
      notas: '',
      celular: null,
      correo: null,
      activo: true,
      version: 2,
    });

    expect(await e.como('duena')('PATCH', ruta, { version: 1, nombre: 'Vieja' })).toMatchObject({
      estado: 409,
      cuerpo: { codigo: 'CAMBIOS_PENDIENTES' },
    });

    const p2 = await e.como('duena')('PATCH', ruta, { version: 2, activo: false });
    expect(p2.estado).toBe(200);
    expect(p2.cuerpo).toMatchObject({ activo: false, version: 3 });
    expect((await e.como('duena')('DELETE', ruta)).estado).toBe(404);
  });

  it('busca ignorando tildes y mayúsculas, con varias palabras, celular, correo, % y _ literales y total real', async () => {
    await e.como('duena')('POST', '/v1/clientes', { nombre: 'Lucía_100%', apellido: 'Peña' });

    const porTilde = await e.como('duena')('GET', '/v1/clientes?q=SOFIA%20prueba');
    expect(porTilde.estado).toBe(200);
    expect(porTilde.cuerpo.clientes.map((c: { id: string }) => c.id)).toEqual([e.semilla.clientes.sofia]);
    expect(porTilde.cuerpo.total).toBe(1);

    const porCelular = await e.como('duena')('GET', '/v1/clientes?q=000002');
    expect(porCelular.cuerpo.clientes.map((c: { id: string }) => c.id)).toEqual([e.semilla.clientes.valentina]);

    const porCorreo = await e.como('duena')('GET', '/v1/clientes?q=camila@ex');
    expect(porCorreo.cuerpo.clientes.map((c: { id: string }) => c.id)).toEqual([e.semilla.clientes.camila]);

    const porPorcentaje = await e.como('duena')('GET', '/v1/clientes?q=%25');
    expect(porPorcentaje.cuerpo.total).toBe(1);
    expect(porPorcentaje.cuerpo.clientes[0].nombre).toBe('Lucía_100%');

    const porGuion = await e.como('duena')('GET', '/v1/clientes?q=_');
    expect(porGuion.cuerpo.total).toBe(1);
    expect(porGuion.cuerpo.clientes[0].nombre).toBe('Lucía_100%');

    const paginado = await e.como('duena')('GET', '/v1/clientes?limite=2&desplazamiento=1');
    expect(paginado.estado).toBe(200);
    expect(paginado.cuerpo.clientes).toHaveLength(2);
    expect(paginado.cuerpo.total).toBeGreaterThanOrEqual(4);
  });

  it('profesional solo ve y edita clientas con citas suyas, sin profesionalId ve vacío y sí puede crear', async () => {
    const citaAna = await e.como('duena')('POST', '/v1/citas', {
      sedeId: e.semilla.sedeId,
      clienteId: e.semilla.clientes.sofia,
      fecha: '2027-01-05',
      hora: '10:00',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.ana }],
    });
    expect(citaAna.estado).toBe(201);

    const citaLuz = await e.como('duena')('POST', '/v1/citas', {
      sedeId: e.semilla.sedeId,
      clienteId: e.semilla.clientes.valentina,
      fecha: '2027-01-05',
      hora: '11:00',
      servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.luz }],
    });
    expect(citaLuz.estado).toBe(201);

    const lista = await e.como('profesional')('GET', '/v1/clientes');
    expect(lista.estado).toBe(200);
    expect(lista.cuerpo.clientes.map((c: { id: string }) => c.id)).toEqual([e.semilla.clientes.sofia]);
    expect(lista.cuerpo.total).toBe(1);

    expect((await e.como('profesional')('GET', `/v1/clientes/${e.semilla.clientes.sofia}`)).estado).toBe(200);
    expect(
      (
        await e.como('profesional')('PATCH', `/v1/clientes/${e.semilla.clientes.sofia}`, {
          version: 1,
          notas: 'Nota de Ana',
        })
      ).estado,
    ).toBe(200);

    expect((await e.como('profesional')('GET', `/v1/clientes/${e.semilla.clientes.valentina}`)).estado).toBe(404);
    expect(
      (await e.como('profesional')('PATCH', `/v1/clientes/${e.semilla.clientes.valentina}`, { version: 1, notas: 'X' }))
        .estado,
    ).toBe(404);

    const creadaPorProf = await e.como('profesional')('POST', '/v1/clientes', { nombre: 'NuevaDeAna' });
    expect(creadaPorProf.estado).toBe(201);

    // Profesional sin profesionalId ve lista vacía
    const clave_hash = await e.deps.seguridad.cifrarClave(CLAVE_DEMO);
    await e.db
      .insertInto('usuarios')
      .values({
        empresa_id: e.semilla.empresaId,
        nombre: 'Prof Sin Recurso',
        correo: 'prof-sin-recurso@example.com',
        clave_hash,
        rol: 'profesional',
        profesional_id: null,
      })
      .execute();
    const login = await e.pedir('POST', '/v1/sesion', {
      correo: 'prof-sin-recurso@example.com',
      clave: CLAVE_DEMO,
    });
    const cookie = `nacar_sesion=${login.cookies[0]!.value}`;
    const vacia = await e.pedir('GET', '/v1/clientes', undefined, { cookie });
    expect(vacia.estado).toBe(200);
    expect(vacia.cuerpo).toEqual({ clientes: [], total: 0 });
    expect((await e.pedir('GET', `/v1/clientes/${e.semilla.clientes.sofia}`, undefined, { cookie })).estado).toBe(404);
  });

  it('consentimientos se registran presenciales con la hora del reloj, van del más reciente al antiguo y respetan visibilidad', async () => {
    e.ponerHora('2027-01-04T14:00:00.000Z');
    const c1 = await e.como('duena')('POST', `/v1/clientes/${e.semilla.clientes.sofia}/consentimientos`, {
      tipo: 'datos_personales',
      versionTexto: 'v1',
    });
    expect(c1.estado).toBe(201);
    expect(c1.cuerpo).toMatchObject({
      tipo: 'datos_personales',
      versionTexto: 'v1',
      canal: 'presencial',
      aceptadoEn: '2027-01-04T14:00:00.000Z',
    });

    e.ponerHora('2027-01-04T15:30:00.000Z');
    const c2 = await e.como('profesional')('POST', `/v1/clientes/${e.semilla.clientes.sofia}/consentimientos`, {
      tipo: 'politica_reserva',
      versionTexto: 'v2',
    });
    expect(c2.estado).toBe(201);

    const lista = await e.como('profesional')('GET', `/v1/clientes/${e.semilla.clientes.sofia}/consentimientos`);
    expect(lista.estado).toBe(200);
    expect(lista.cuerpo.consentimientos.map((c: { id: string }) => c.id)).toEqual([c2.cuerpo.id, c1.cuerpo.id]);

    expect(
      (await e.como('profesional')('GET', `/v1/clientes/${e.semilla.clientes.valentina}/consentimientos`)).estado,
    ).toBe(404);
    expect(
      (
        await e.como('profesional')('POST', `/v1/clientes/${e.semilla.clientes.valentina}/consentimientos`, {
          tipo: 'datos_personales',
          versionTexto: 'v1',
        })
      ).estado,
    ).toBe(404);
  });

  it.each([
    [{ acepta_whatsapp: true }],
    [{ desconocido: 1 }],
    [{ celular: '3001234567' }],
    [{ correo: 'no-es-correo' }],
  ])('rechaza entrada inválida %j con 400', async (cambios) => {
    expect(await e.como('duena')('POST', '/v1/clientes', { nombre: 'Test', ...cambios })).toMatchObject({
      estado: 400,
      cuerpo: { codigo: 'ENTRADA_INVALIDA' },
    });
  });

  it('responde 401 sin sesión y 404 para id inexistente', async () => {
    expect((await e.pedir('GET', '/v1/clientes')).estado).toBe(401);
    const id = randomUUID();
    expect((await e.como('duena')('GET', `/v1/clientes/${id}`)).estado).toBe(404);
    expect((await e.como('duena')('PATCH', `/v1/clientes/${id}`, { version: 1, nombre: 'X' })).estado).toBe(404);
    expect((await e.como('duena')('GET', `/v1/clientes/${id}/consentimientos`)).estado).toBe(404);
  });
});

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';
import { CLAVE_DEMO } from '../../src/infraestructura/bd/semilla.ts';

let e: Entorno;
beforeAll(async () => {
  e = await crearEntorno();
});
afterAll(() => e.cerrar());

const CLAVES_PROHIBIDAS = ['clave', 'claveHash', 'clave_hash', 'intentosFallidos', 'bloqueadoHasta'];
const sinSecretos = (obj: Record<string, unknown>) => {
  for (const k of CLAVES_PROHIBIDAS) expect(obj).not.toHaveProperty(k);
};

describe('usuarios', () => {
  it('solo la dueña gestiona usuarios; sin sesión da 401', async () => {
    expect((await e.pedir('GET', '/v1/usuarios')).estado).toBe(401);
    expect((await e.como('recepcion')('GET', '/v1/usuarios')).estado).toBe(403);
    expect((await e.como('profesional')('GET', '/v1/usuarios')).estado).toBe(403);
    expect(
      (
        await e.como('recepcion')('POST', '/v1/usuarios', {
          nombre: 'X',
          correo: 'x@example.com',
          clave: 'clave-segura-123',
          rol: 'recepcion',
        })
      ).estado,
    ).toBe(403);

    const lista = await e.como('duena')('GET', '/v1/usuarios');
    expect(lista.estado).toBe(200);
    expect(lista.cuerpo.usuarios.length).toBeGreaterThanOrEqual(3);
    for (const u of lista.cuerpo.usuarios) sinSecretos(u);
  });

  it('crea usuario, inicia sesión, y nunca expone secretos', async () => {
    const r = await e.como('duena')('POST', '/v1/usuarios', {
      nombre: 'Luz María',
      correo: 'Luz@Example.com',
      clave: 'clave-super-segura',
      rol: 'profesional',
      profesionalId: e.semilla.recursos.luz,
    });
    expect(r.estado).toBe(201);
    expect(r.cuerpo).toMatchObject({
      nombre: 'Luz María',
      correo: 'luz@example.com',
      rol: 'profesional',
      profesionalId: e.semilla.recursos.luz,
      activo: true,
    });
    sinSecretos(r.cuerpo);

    const login = await e.pedir('POST', '/v1/sesion', { correo: 'luz@example.com', clave: 'clave-super-segura' });
    expect(login.estado).toBe(200);
    expect(login.cuerpo.usuario.id).toBe(r.cuerpo.id);
  });

  it('correo es único en toda la plataforma sin distinguir mayúsculas', async () => {
    expect(
      await e.como('duena')('POST', '/v1/usuarios', {
        nombre: 'Duplicada',
        correo: 'DUENA@EXAMPLE.COM',
        clave: 'clave-segura-123',
        rol: 'recepcion',
      }),
    ).toMatchObject({ estado: 409, cuerpo: { codigo: 'YA_EXISTE' } });

    const { id: otraEmpresa } = await e.db
      .insertInto('empresas')
      .values({ nombre: 'Otra', slug: 'otra-usr' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const clave_hash = await e.deps.seguridad.cifrarClave(CLAVE_DEMO);
    const { id: ajeno } = await e.db
      .insertInto('usuarios')
      .values({
        empresa_id: otraEmpresa,
        nombre: 'Ajeno',
        correo: 'ajeno@example.com',
        clave_hash,
        rol: 'duena',
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    expect(
      await e.como('duena')('POST', '/v1/usuarios', {
        nombre: 'Choque Global',
        correo: 'AJENO@example.com',
        clave: 'clave-segura-123',
        rol: 'recepcion',
      }),
    ).toMatchObject({ estado: 409, cuerpo: { codigo: 'YA_EXISTE' } });

    // Aislamiento entre empresas
    const lista = await e.como('duena')('GET', '/v1/usuarios');
    expect(lista.cuerpo.usuarios.map((u: { id: string }) => u.id)).not.toContain(ajeno);
    expect((await e.como('duena')('PATCH', `/v1/usuarios/${ajeno}`, { nombre: 'Hack' })).estado).toBe(404);
  });

  it('valida profesionalId: tipo profesional, activo, misma empresa y obligatorio para rol profesional', async () => {
    // Rol profesional sin profesionalId -> REGLA_NEGOCIO
    expect(
      await e.como('duena')('POST', '/v1/usuarios', {
        nombre: 'Sin Prof',
        correo: 'sinprof@example.com',
        clave: 'clave-segura-123',
        rol: 'profesional',
      }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } });

    // Recurso no profesional (cabina) -> REFERENCIA_INVALIDA
    expect(
      await e.como('duena')('POST', '/v1/usuarios', {
        nombre: 'Cabina',
        correo: 'cabina@example.com',
        clave: 'clave-segura-123',
        rol: 'profesional',
        profesionalId: e.semilla.recursos.cabina,
      }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REFERENCIA_INVALIDA' } });

    // Recurso profesional inactivo -> REFERENCIA_INVALIDA
    const { id: profInactiva } = await e.db
      .insertInto('recursos')
      .values({
        empresa_id: e.semilla.empresaId,
        sede_id: e.semilla.sedeId,
        tipo: 'profesional',
        nombre: 'Inactiva',
        activo: false,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    expect(
      await e.como('duena')('POST', '/v1/usuarios', {
        nombre: 'Inactiva',
        correo: 'inactiva@example.com',
        clave: 'clave-segura-123',
        rol: 'profesional',
        profesionalId: profInactiva,
      }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REFERENCIA_INVALIDA' } });

    // Recurso profesional de otra empresa -> REFERENCIA_INVALIDA
    const { id: emp2 } = await e.db
      .insertInto('empresas')
      .values({ nombre: 'Otra 2', slug: 'otra-usr-2' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: sede2 } = await e.db
      .insertInto('sedes')
      .values({ empresa_id: emp2, nombre: 'Sede 2', slug: 'otra-usr-2' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const { id: profAjena } = await e.db
      .insertInto('recursos')
      .values({ empresa_id: emp2, sede_id: sede2, tipo: 'profesional', nombre: 'Ajena' })
      .returning('id')
      .executeTakeFirstOrThrow();
    expect(
      await e.como('duena')('POST', '/v1/usuarios', {
        nombre: 'Ajena',
        correo: 'ajena-prof@example.com',
        clave: 'clave-segura-123',
        rol: 'recepcion',
        profesionalId: profAjena,
      }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REFERENCIA_INVALIDA' } });

    // Editar solo rol a profesional sin profesionalId -> REGLA_NEGOCIO
    expect(
      await e.como('duena')('PATCH', `/v1/usuarios/${e.semilla.usuarios.recepcion}`, { rol: 'profesional' }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } });

    // Editar solo profesionalId a null en usuario con rol profesional -> REGLA_NEGOCIO
    expect(
      await e.como('duena')('PATCH', `/v1/usuarios/${e.semilla.usuarios.profesional}`, { profesionalId: null }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } });

    // Otros roles pueden tener profesionalId opcional (null o profesional válido)
    const recConProf = await e.como('duena')('POST', '/v1/usuarios', {
      nombre: 'Rec Con Prof',
      correo: 'recconprof@example.com',
      clave: 'clave-segura-123',
      rol: 'recepcion',
      profesionalId: e.semilla.recursos.ana,
    });
    expect(recConProf.estado).toBe(201);
    const quitado = await e.como('duena')('PATCH', `/v1/usuarios/${recConProf.cuerpo.id}`, { profesionalId: null });
    expect(quitado.estado).toBe(200);
    expect(quitado.cuerpo.profesionalId).toBeNull();
  });

  it('nadie puede desactivarse ni cambiarse el rol a sí misma', async () => {
    expect(await e.como('duena')('PATCH', `/v1/usuarios/${e.semilla.usuarios.duena}`, { activo: false })).toMatchObject(
      { estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } },
    );

    expect(
      await e.como('duena')('PATCH', `/v1/usuarios/${e.semilla.usuarios.duena}`, { rol: 'recepcion' }),
    ).toMatchObject({ estado: 422, cuerpo: { codigo: 'REGLA_NEGOCIO' } });
  });

  it('cambiar rol, clave o desactivar cierra sesiones, limpia bloqueo y desactivado no puede iniciar sesión', async () => {
    const u = await e.como('duena')('POST', '/v1/usuarios', {
      nombre: 'Temporal',
      correo: 'temp@example.com',
      clave: 'clave-inicial-123',
      rol: 'recepcion',
    });
    expect(u.estado).toBe(201);

    const entrar = async (clave: string) => {
      const r = await e.pedir('POST', '/v1/sesion', { correo: 'temp@example.com', clave });
      return { estado: r.estado, cookie: r.cookies[0] ? `nacar_sesion=${r.cookies[0].value}` : '' };
    };

    // 1. Cambiar rol invalida cookie anterior
    const s1 = await entrar('clave-inicial-123');
    expect(s1.estado).toBe(200);
    expect((await e.pedir('GET', '/v1/sesion', undefined, { cookie: s1.cookie })).estado).toBe(200);

    const cambioRol = await e.como('duena')('PATCH', `/v1/usuarios/${u.cuerpo.id}`, {
      rol: 'profesional',
      profesionalId: e.semilla.recursos.ana,
    });
    expect(cambioRol.estado).toBe(200);
    expect((await e.pedir('GET', '/v1/sesion', undefined, { cookie: s1.cookie })).estado).toBe(401);

    // 2. Bloqueo por 5 intentos fallidos se limpia al cambiar clave y cierra sesiones activas
    const s2 = await entrar('clave-inicial-123');
    expect(s2.estado).toBe(200);
    for (let i = 0; i < 5; i++) {
      expect((await entrar('clave-incorrecta')).estado).toBe(401);
    }
    // Bloqueado incluso con clave correcta
    expect((await entrar('clave-inicial-123')).estado).toBe(401);

    const cambioClave = await e.como('duena')('PATCH', `/v1/usuarios/${u.cuerpo.id}`, { clave: 'clave-nueva-456' });
    expect(cambioClave.estado).toBe(200);
    sinSecretos(cambioClave.cuerpo);
    // Cookie anterior ya no sirve
    expect((await e.pedir('GET', '/v1/sesion', undefined, { cookie: s2.cookie })).estado).toBe(401);
    // Puede entrar inmediatamente con nueva clave (bloqueo limpio)
    const s3 = await entrar('clave-nueva-456');
    expect(s3.estado).toBe(200);

    // 3. Desactivar cierra sesiones y bloquea inicio de sesión
    const desact = await e.como('duena')('PATCH', `/v1/usuarios/${u.cuerpo.id}`, { activo: false });
    expect(desact.estado).toBe(200);
    expect(desact.cuerpo.activo).toBe(false);
    expect((await e.pedir('GET', '/v1/sesion', undefined, { cookie: s3.cookie })).estado).toBe(401);
    expect((await entrar('clave-nueva-456')).estado).toBe(401);
  });

  it('cambiar la propia clave cierra las sesiones propias', async () => {
    const duena2 = await e.como('duena')('POST', '/v1/usuarios', {
      nombre: 'Segunda Dueña',
      correo: 'duena2@example.com',
      clave: 'clave-duena2-123',
      rol: 'duena',
    });
    expect(duena2.estado).toBe(201);

    const login = await e.pedir('POST', '/v1/sesion', { correo: 'duena2@example.com', clave: 'clave-duena2-123' });
    const cookie = `nacar_sesion=${login.cookies[0]!.value}`;
    const r = await e.pedir('PATCH', `/v1/usuarios/${duena2.cuerpo.id}`, { clave: 'clave-duena2-nueva' }, { cookie });
    expect(r.estado).toBe(200);
    expect((await e.pedir('GET', '/v1/sesion', undefined, { cookie })).estado).toBe(401);
    expect(
      (await e.pedir('POST', '/v1/sesion', { correo: 'duena2@example.com', clave: 'clave-duena2-nueva' })).estado,
    ).toBe(200);
  });

  it.each([[{ profesional_id: null }], [{ extra: true }], [{ clave: 'corta' }], [{ correo: 'mal' }]])(
    'rechaza entrada inválida %j con 400',
    async (cambios) => {
      expect(
        await e.como('duena')('POST', '/v1/usuarios', {
          nombre: 'Test',
          correo: 'val@example.com',
          clave: 'clave-segura-123',
          rol: 'recepcion',
          ...cambios,
        }),
      ).toMatchObject({ estado: 400, cuerpo: { codigo: 'ENTRADA_INVALIDA' } });
    },
  );

  it('responde 404 para id inexistente y no permite borrar', async () => {
    const id = randomUUID();
    expect((await e.como('duena')('PATCH', `/v1/usuarios/${id}`, { nombre: 'X' })).estado).toBe(404);
    expect((await e.como('duena')('DELETE', `/v1/usuarios/${e.semilla.usuarios.recepcion}`)).estado).toBe(404);
  });
});

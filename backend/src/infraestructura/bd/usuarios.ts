import { sql } from 'kysely';
import type { RepoUsuarios, UsuarioGuardado } from '../../aplicacion/puertos/usuarios.ts';
import type { Db } from './conexion.ts';
import type { Fila } from './esquema.ts';

const aUsuario = (f: Fila<'usuarios'>): UsuarioGuardado => ({
  id: f.id,
  empresaId: f.empresa_id,
  nombre: f.nombre,
  correo: f.correo,
  claveHash: f.clave_hash,
  rol: f.rol,
  profesionalId: f.profesional_id,
  activo: f.activo,
  intentosFallidos: f.intentos_fallidos,
  bloqueadoHasta: f.bloqueado_hasta,
});

export const crearRepoUsuarios = (db: Db): RepoUsuarios => ({
  async listar(empresaId) {
    const filas = await db
      .selectFrom('usuarios')
      .selectAll()
      .where('empresa_id', '=', empresaId)
      .orderBy('activo', 'desc')
      .orderBy('nombre')
      .orderBy('id')
      .execute();
    return filas.map(aUsuario);
  },
  async porId(empresaId, id) {
    const f = await db
      .selectFrom('usuarios')
      .selectAll()
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .executeTakeFirst();
    return f ? aUsuario(f) : null;
  },
  async porCorreo(correo) {
    const f = await db.selectFrom('usuarios').selectAll().where('correo', '=', correo).executeTakeFirst();
    return f ? aUsuario(f) : null;
  },
  async insertar(empresaId, d) {
    const { id } = await db
      .insertInto('usuarios')
      .values({
        empresa_id: empresaId,
        nombre: d.nombre,
        correo: d.correo,
        clave_hash: d.claveHash,
        rol: d.rol,
        profesional_id: d.profesionalId,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  },
  async actualizar(empresaId, id, d) {
    const valores = {
      nombre: d.nombre,
      clave_hash: d.claveHash,
      rol: d.rol,
      profesional_id: d.profesionalId,
      activo: d.activo,
    };
    if (Object.values(valores).every((v) => v === undefined)) return true;
    const r = await db
      .updateTable('usuarios')
      .set(valores)
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .executeTakeFirst();
    return r.numUpdatedRows === 1n;
  },
  async registrarFallo(id, limite, bloquearHasta) {
    await db
      .updateTable('usuarios')
      .set({
        bloqueado_hasta: sql`case when intentos_fallidos + 1 >= ${limite} then ${bloquearHasta}::timestamptz else bloqueado_hasta end`,
        intentos_fallidos: sql`case when intentos_fallidos + 1 >= ${limite} then 0 else intentos_fallidos + 1 end`,
      })
      .where('id', '=', id)
      .execute();
  },
  async limpiarFallos(id) {
    await db
      .updateTable('usuarios')
      .set({ intentos_fallidos: 0, bloqueado_hasta: null })
      .where('id', '=', id)
      .execute();
  },
  async crearSesion(tokenHash, usuarioId, expiraEn) {
    await db
      .insertInto('sesiones')
      .values({ token_hash: tokenHash, usuario_id: usuarioId, expira_en: expiraEn })
      .execute();
  },
  async sesion(tokenHash, ahora) {
    const f = await db
      .selectFrom('sesiones as s')
      .innerJoin('usuarios as u', 'u.id', 's.usuario_id')
      .innerJoin('empresas as e', 'e.id', 'u.empresa_id')
      .selectAll('u')
      .select(['e.nombre as empresa_nombre', 'e.slug as empresa_slug'])
      .where('s.token_hash', '=', tokenHash)
      .where('s.expira_en', '>', ahora)
      .where('u.activo', '=', true)
      .executeTakeFirst();
    if (!f) return null;
    return { usuario: aUsuario(f), empresa: { id: f.empresa_id, nombre: f.empresa_nombre, slug: f.empresa_slug } };
  },
  async borrarSesion(tokenHash) {
    await db.deleteFrom('sesiones').where('token_hash', '=', tokenHash).execute();
  },
  async borrarSesionesDeUsuario(usuarioId) {
    await db.deleteFrom('sesiones').where('usuario_id', '=', usuarioId).execute();
  },
});

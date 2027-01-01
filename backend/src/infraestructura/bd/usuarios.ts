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
  async porCorreo(correo) {
    const f = await db.selectFrom('usuarios').selectAll().where('correo', '=', correo).executeTakeFirst();
    return f ? aUsuario(f) : null;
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
});

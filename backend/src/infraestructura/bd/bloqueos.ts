import type { Bloqueo } from '@nacar/contratos';
import type { RepoBloqueos } from '../../aplicacion/puertos/bloqueos.ts';
import type { Db } from './conexion.ts';
import type { Fila } from './esquema.ts';

const aBloqueo = (b: Fila<'bloqueos'>): Bloqueo => ({
  id: b.id,
  sedeId: b.sede_id,
  recursoId: b.recurso_id,
  desde: b.desde.toISOString(),
  hasta: b.hasta.toISOString(),
  motivo: b.motivo,
});

export const crearRepoBloqueos = (db: Db): RepoBloqueos => ({
  async listar(f) {
    const filas = await db
      .selectFrom('bloqueos')
      .selectAll()
      .where('empresa_id', '=', f.empresaId)
      .where('sede_id', '=', f.sedeId)
      .where('hasta', '>', f.desde)
      .where('desde', '<', f.hasta)
      .$if(f.recursoId !== undefined, (q) => q.where('recurso_id', '=', f.recursoId!))
      .orderBy('desde')
      .orderBy('id')
      .execute();
    return filas.map(aBloqueo);
  },

  async porId(empresaId, id) {
    const b = await db
      .selectFrom('bloqueos')
      .selectAll()
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .executeTakeFirst();
    return b ? aBloqueo(b) : null;
  },

  async insertar(n) {
    const b = await db
      .insertInto('bloqueos')
      .values({
        empresa_id: n.empresaId,
        sede_id: n.sedeId,
        recurso_id: n.recursoId,
        desde: n.desde,
        hasta: n.hasta,
        motivo: n.motivo,
        creado_por: n.creadoPor,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    await db
      .insertInto('ocupaciones')
      .values({
        recurso_id: n.recursoId,
        bloqueo_id: b.id,
        desde: n.desde,
        hasta: n.hasta,
      })
      .execute();
    return aBloqueo(b);
  },

  async eliminar(empresaId, id) {
    // La ocupación se borra en cascada, solo si el bloqueo es de esta empresa.
    const r = await db
      .deleteFrom('bloqueos')
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .executeTakeFirst();
    return r.numDeletedRows === 1n;
  },
});

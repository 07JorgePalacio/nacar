import type { RepoIdempotencia } from '../../aplicacion/puertos/idempotencia.ts';
import { ErrorNegocio } from '../../dominio/errores.ts';
import type { Db } from './conexion.ts';

export const crearRepoIdempotencia = (db: Db): RepoIdempotencia => ({
  async reservar({ empresaId, operacion, clave, huella, ahora }) {
    const nueva = await db
      .insertInto('idempotencia')
      .values({ empresa_id: empresaId, operacion, clave, huella, respuesta: null, creada_en: ahora })
      .onConflict((c) => c.columns(['empresa_id', 'operacion', 'clave']).doNothing())
      .returning('clave')
      .executeTakeFirst();
    if (nueva) return null;
    const previa = await db
      .selectFrom('idempotencia')
      .select(['huella', 'respuesta'])
      .where('empresa_id', '=', empresaId)
      .where('operacion', '=', operacion)
      .where('clave', '=', clave)
      .executeTakeFirstOrThrow();
    if (previa.huella !== huella)
      throw new ErrorNegocio('CLAVE_REUTILIZADA', 'Esa clave de idempotencia ya se usó con otros datos.');
    return { respuesta: previa.respuesta };
  },
  async completar({ empresaId, operacion, clave }, respuesta) {
    await db
      .updateTable('idempotencia')
      .set({ respuesta: JSON.stringify(respuesta) })
      .where('empresa_id', '=', empresaId)
      .where('operacion', '=', operacion)
      .where('clave', '=', clave)
      .execute();
  },
});

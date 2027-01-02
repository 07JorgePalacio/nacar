import type { NuevaSerie, RepoSeries } from '../../aplicacion/puertos/series.ts';
import type { Db } from './conexion.ts';

export const crearRepoSeries = (db: Db): RepoSeries => ({
  async insertar(n: NuevaSerie) {
    const { id } = await db
      .insertInto('series')
      .values({
        empresa_id: n.empresaId,
        sede_id: n.sedeId,
        regla: JSON.stringify(n.regla),
        solicitadas: n.solicitadas,
        omitidas: JSON.stringify(n.omitidas),
        creada_en: n.creadaEn,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  },
});

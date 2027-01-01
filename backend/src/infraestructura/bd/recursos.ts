import type { Recurso } from '@nacar/contratos';
import { jsonArrayFrom } from 'kysely/helpers/postgres';
import type { RepoRecursos } from '../../aplicacion/puertos/recursos.ts';
import type { Db } from './conexion.ts';
import type { Fila } from './esquema.ts';

const aRecurso = (r: Fila<'recursos'> & Pick<Recurso, 'servicios'>): Recurso => ({
  id: r.id,
  sedeId: r.sede_id,
  tipo: r.tipo,
  nombre: r.nombre,
  color: r.color,
  enLinea: r.en_linea,
  activo: r.activo,
  version: r.version,
  servicios: r.servicios,
});
const consulta = (db: Db, empresaId: string) =>
  db
    .selectFrom('recursos as r')
    .selectAll('r')
    .select((eb) =>
      jsonArrayFrom(
        eb
          .selectFrom('recurso_servicios as rs')
          .select(['rs.servicio_id as servicioId', 'rs.minutos_extra as minutosExtra'])
          .whereRef('rs.recurso_id', '=', 'r.id')
          .orderBy('rs.servicio_id'),
      ).as('servicios'),
    )
    .where('r.empresa_id', '=', empresaId);

export const crearRepoRecursos = (db: Db): RepoRecursos => ({
  async listar(empresaId, sedeId) {
    const filas = await consulta(db, empresaId)
      .$if(sedeId !== undefined, (q) => q.where('r.sede_id', '=', sedeId!))
      .orderBy('r.activo', 'desc')
      .orderBy('r.tipo')
      .orderBy('r.nombre')
      .orderBy('r.id')
      .execute();
    return filas.map(aRecurso);
  },
  async porId(empresaId, id) {
    const fila = await consulta(db, empresaId).where('r.id', '=', id).executeTakeFirst();
    return fila ? aRecurso(fila) : null;
  },
});

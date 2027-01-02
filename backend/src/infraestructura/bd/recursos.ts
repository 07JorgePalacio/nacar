import type { Recurso } from '@nacar/contratos';
import { sql } from 'kysely';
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
  async insertar(empresaId, d) {
    const { id } = await db
      .insertInto('recursos')
      .values({
        empresa_id: empresaId,
        sede_id: d.sedeId,
        tipo: d.tipo,
        nombre: d.nombre,
        color: d.color,
        en_linea: d.enLinea,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  },
  async actualizar(empresaId, id, version, c) {
    const r = await db
      .updateTable('recursos')
      .set({
        nombre: c.nombre,
        color: c.color,
        en_linea: c.enLinea,
        activo: c.activo,
        version: sql`version + 1`,
      })
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .where('version', '=', version)
      .executeTakeFirst();
    return r.numUpdatedRows === 1n;
  },
  async asignarServicios(empresaId, id, servicios) {
    await db.deleteFrom('recurso_servicios').where('recurso_id', '=', id).execute();
    if (servicios.length > 0) {
      await db
        .insertInto('recurso_servicios')
        .values(
          servicios.map((s) => ({
            recurso_id: id,
            servicio_id: s.servicioId,
            minutos_extra: s.minutosExtra,
          })),
        )
        .execute();
    }
    await db
      .updateTable('recursos')
      .set({ version: sql`version + 1` })
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .execute();
  },
  async citasFuturas(recursoId, desde) {
    const { n } = await db
      .selectFrom('ocupaciones')
      .select(sql<number>`count(distinct cita_id)::int`.as('n'))
      .where('recurso_id', '=', recursoId)
      .where('cita_id', 'is not', null)
      .where('hasta', '>', desde)
      .executeTakeFirstOrThrow();
    return n;
  },
  async leerHorario(sedeId, recursoId) {
    const filas = await db
      .selectFrom('horarios')
      .select(['dia_semana', 'desde', 'hasta'])
      .where('sede_id', '=', sedeId)
      .where('recurso_id', '=', recursoId)
      .orderBy('dia_semana')
      .orderBy('desde')
      .orderBy('hasta')
      .execute();
    return filas.map((h) => ({ diaSemana: h.dia_semana, desde: h.desde, hasta: h.hasta }));
  },
  async guardarHorario(sedeId, recursoId, turnos) {
    await db.deleteFrom('horarios').where('sede_id', '=', sedeId).where('recurso_id', '=', recursoId).execute();
    if (turnos.length === 0) return;
    await db
      .insertInto('horarios')
      .values(
        turnos.map((t) => ({
          sede_id: sedeId,
          recurso_id: recursoId,
          dia_semana: t.diaSemana,
          desde: t.desde,
          hasta: t.hasta,
        })),
      )
      .execute();
  },
});

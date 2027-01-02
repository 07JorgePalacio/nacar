import type { Excepcion, Sede } from '@nacar/contratos';
import { sql } from 'kysely';
import type { CambiosSede, RepoSedes, SedeGuardada } from '../../aplicacion/puertos/sedes.ts';
import type { Db } from './conexion.ts';
import type { Fila } from './esquema.ts';

const aSede = (s: Fila<'sedes'> & { negocio: string }): SedeGuardada => ({
  id: s.id,
  empresaId: s.empresa_id,
  negocio: s.negocio,
  nombre: s.nombre,
  slug: s.slug,
  direccion: s.direccion,
  telefono: s.telefono,
  zonaHoraria: s.zona_horaria,
  activa: s.activa,
  version: s.version,
  pasoGrillaMin: s.paso_grilla_min as Sede['pasoGrillaMin'],
  anticipacionMinimaMin: s.anticipacion_minima_min,
  anticipacionMaximaDias: s.anticipacion_maxima_dias,
  reservaEnLinea: s.reserva_en_linea,
  cancelableEnLinea: s.cancelable_en_linea,
  modificableEnLinea: s.modificable_en_linea,
  horasLimiteCambio: s.horas_limite_cambio,
  maxCambiosCliente: s.max_cambios_cliente,
  minutosVenceAnticipo: s.minutos_vence_anticipo,
  textoPolitica: s.texto_politica,
  versionPolitica: s.version_politica,
});

const aExcepcion = (e: Fila<'excepciones_horario'>): Excepcion => ({
  id: e.id,
  sedeId: e.sede_id,
  recursoId: e.recurso_id,
  fecha: e.fecha,
  tramos: e.tramos,
  motivo: e.motivo,
});

const aFila = (c: CambiosSede) => ({
  nombre: c.nombre,
  direccion: c.direccion,
  telefono: c.telefono,
  activa: c.activa,
  paso_grilla_min: c.pasoGrillaMin,
  anticipacion_minima_min: c.anticipacionMinimaMin,
  anticipacion_maxima_dias: c.anticipacionMaximaDias,
  reserva_en_linea: c.reservaEnLinea,
  cancelable_en_linea: c.cancelableEnLinea,
  modificable_en_linea: c.modificableEnLinea,
  horas_limite_cambio: c.horasLimiteCambio,
  max_cambios_cliente: c.maxCambiosCliente,
  minutos_vence_anticipo: c.minutosVenceAnticipo,
  texto_politica: c.textoPolitica,
  version_politica: c.versionPolitica,
});

const consulta = (db: Db) =>
  db
    .selectFrom('sedes as s')
    .innerJoin('empresas as e', 'e.id', 's.empresa_id')
    .selectAll('s')
    .select('e.nombre as negocio');

export const crearRepoSedes = (db: Db): RepoSedes => ({
  async listar(empresaId) {
    const filas = await consulta(db)
      .where('s.empresa_id', '=', empresaId)
      .orderBy('s.activa', 'desc')
      .orderBy('s.nombre')
      .orderBy('s.id')
      .execute();
    return filas.map(aSede);
  },
  async porId(empresaId, id) {
    const s = await consulta(db).where('s.empresa_id', '=', empresaId).where('s.id', '=', id).executeTakeFirst();
    return s ? aSede(s) : null;
  },
  async porSlug(slug) {
    const s = await consulta(db).where('s.slug', '=', slug).executeTakeFirst();
    return s ? aSede(s) : null;
  },
  async insertar(empresaId, d) {
    const { id } = await db
      .insertInto('sedes')
      .values({
        empresa_id: empresaId,
        nombre: d.nombre,
        slug: d.slug,
        direccion: d.direccion,
        telefono: d.telefono,
        zona_horaria: d.zonaHoraria,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  },
  async actualizar(empresaId, id, version, cambios) {
    const r = await db
      .updateTable('sedes')
      .set({ ...aFila(cambios), version: sql`version + 1` })
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .where('version', '=', version)
      .executeTakeFirst();
    return r.numUpdatedRows === 1n;
  },
  async citasFuturas(sedeId, desde) {
    const { n } = await db
      .selectFrom('ocupaciones as o')
      .innerJoin('recursos as r', 'r.id', 'o.recurso_id')
      .select(sql<number>`count(distinct o.cita_id)::int`.as('n'))
      .where('r.sede_id', '=', sedeId)
      .where('o.cita_id', 'is not', null)
      .where('o.hasta', '>', desde)
      .executeTakeFirstOrThrow();
    return n;
  },
  async leerHorario(sedeId) {
    const filas = await db
      .selectFrom('horarios')
      .select(['dia_semana', 'desde', 'hasta'])
      .where('sede_id', '=', sedeId)
      .where('recurso_id', 'is', null)
      .orderBy('dia_semana')
      .orderBy('desde')
      .orderBy('hasta')
      .execute();
    return filas.map((h) => ({ diaSemana: h.dia_semana, desde: h.desde, hasta: h.hasta }));
  },
  async guardarHorario(sedeId, turnos) {
    await db.deleteFrom('horarios').where('sede_id', '=', sedeId).where('recurso_id', 'is', null).execute();
    if (turnos.length === 0) return;
    await db
      .insertInto('horarios')
      .values(
        turnos.map((t) => ({
          sede_id: sedeId,
          recurso_id: null,
          dia_semana: t.diaSemana,
          desde: t.desde,
          hasta: t.hasta,
        })),
      )
      .execute();
  },
  async listarExcepciones(sedeId, desde, hasta) {
    const filas = await db
      .selectFrom('excepciones_horario')
      .selectAll()
      .where('sede_id', '=', sedeId)
      .where('fecha', '>=', desde)
      .where('fecha', '<=', hasta)
      .orderBy('fecha')
      .orderBy('recurso_id')
      .orderBy('id')
      .execute();
    return filas.map(aExcepcion);
  },
  async insertarExcepcion(sedeId, d) {
    const fila = await db
      .insertInto('excepciones_horario')
      .values({
        sede_id: sedeId,
        recurso_id: d.recursoId,
        fecha: d.fecha,
        tramos: JSON.stringify(d.tramos),
        motivo: d.motivo,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return aExcepcion(fila);
  },
  async insertarFestivos(sedeId, festivos) {
    if (festivos.length === 0) return [];
    const filas = await db
      .insertInto('excepciones_horario')
      .values(
        festivos.map((f) => ({
          sede_id: sedeId,
          recurso_id: null,
          fecha: f.fecha,
          tramos: '[]',
          motivo: f.nombre,
        })),
      )
      .onConflict((oc) => oc.columns(['sede_id', 'recurso_id', 'fecha']).doNothing())
      .returningAll()
      .execute();
    return filas.map(aExcepcion).sort((a, b) => a.fecha.localeCompare(b.fecha));
  },
  async eliminarExcepcion(sedeId, excepcionId) {
    const r = await db
      .deleteFrom('excepciones_horario')
      .where('sede_id', '=', sedeId)
      .where('id', '=', excepcionId)
      .executeTakeFirst();
    return r.numDeletedRows === 1n;
  },
});

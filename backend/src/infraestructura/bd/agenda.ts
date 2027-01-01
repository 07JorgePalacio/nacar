import type { RepoAgenda } from '../../aplicacion/puertos/agenda.ts';
import { aInstante } from '../../dominio/tiempo.ts';
import type { Agenda, HorarioPropio } from '../../dominio/tipos.ts';
import type { Db } from './conexion.ts';

export const crearRepoAgenda = (db: Db): RepoAgenda => ({
  async cargar(f) {
    const sede = await db
      .selectFrom('sedes')
      .selectAll()
      .where('id', '=', f.sedeId)
      .where('empresa_id', '=', f.empresaId)
      .where('activa', '=', true)
      .$if(f.enLinea, (q) => q.where('reserva_en_linea', '=', true))
      .executeTakeFirst();
    if (!sede) return null;
    const desde = aInstante(f.desde, '00:00', sede.zona_horaria);
    const hasta = aInstante(f.hasta, '24:00', sede.zona_horaria);

    const recursos = await db
      .selectFrom('recursos')
      .select(['id', 'tipo', 'nombre'])
      .where('sede_id', '=', sede.id)
      .where('activo', '=', true)
      .$if(f.enLinea, (q) => q.where((eb) => eb.or([eb('tipo', '<>', 'profesional'), eb('en_linea', '=', true)])))
      .orderBy('nombre')
      .orderBy('id')
      .execute();
    const ids = recursos.map((r) => r.id);
    const servicios = await db
      .selectFrom('servicios')
      .selectAll()
      .where('empresa_id', '=', f.empresaId)
      .where('id', 'in', f.servicioIds.length > 0 ? f.servicioIds : [f.sedeId])
      .$if(f.enLinea, (q) => q.where('en_linea', '=', true))
      // Una cita ya agendada se puede mover aunque su servicio se haya retirado después.
      .where((eb) =>
        eb.or([
          eb('activo', '=', true),
          eb(
            'id',
            'in',
            eb
              .selectFrom('cita_servicios')
              .select('servicio_id')
              .where('cita_id', '=', f.excluirCitaId ?? f.sedeId),
          ),
        ]),
      )
      .execute();
    const horarios = await db.selectFrom('horarios').selectAll().where('sede_id', '=', sede.id).execute();
    const excepciones = await db
      .selectFrom('excepciones_horario')
      .select(['recurso_id', 'fecha', 'tramos'])
      .where('sede_id', '=', sede.id)
      .where('fecha', '>=', f.desde)
      .where('fecha', '<=', f.hasta)
      .execute();
    const presta =
      ids.length === 0
        ? []
        : await db.selectFrom('recurso_servicios').selectAll().where('recurso_id', 'in', ids).execute();
    const ocupaciones =
      ids.length === 0
        ? []
        : await db
            .selectFrom('ocupaciones as o')
            .leftJoin('citas as c', 'c.id', 'o.cita_id')
            .select(['o.recurso_id', 'o.cita_id', 'o.bloqueo_id', 'o.desde', 'o.hasta'])
            .where('o.recurso_id', 'in', ids)
            .where('o.desde', '<', hasta)
            .where('o.hasta', '>', desde)
            // Un anticipo vencido ya no aparta la hora, aunque la tarea que lo limpia no haya corrido.
            .where((eb) =>
              eb.or([
                eb('o.cita_id', 'is', null),
                eb('c.estado', '<>', 'pendiente_anticipo'),
                eb('c.anticipo_vence_en', 'is', null),
                eb('c.anticipo_vence_en', '>', f.ahora),
              ]),
            )
            .$if(f.excluirCitaId !== null, (q) =>
              q.where((eb) => eb.or([eb('o.cita_id', 'is', null), eb('o.cita_id', '<>', f.excluirCitaId)])),
            )
            .orderBy('o.desde')
            .execute();

    const horarioDe = (recursoId: string | null): HorarioPropio => ({
      turnos: horarios
        .filter((h) => h.recurso_id === recursoId)
        .map((h) => ({ diaSemana: h.dia_semana, desde: h.desde, hasta: h.hasta })),
      excepciones: excepciones
        .filter((e) => e.recurso_id === recursoId)
        .map((e) => ({ fecha: e.fecha, tramos: e.tramos })),
    });
    return {
      reglas: {
        zonaHoraria: sede.zona_horaria,
        pasoGrillaMin: sede.paso_grilla_min,
        anticipacionMinimaMin: sede.anticipacion_minima_min,
        anticipacionMaximaDias: sede.anticipacion_maxima_dias,
        minutosVenceAnticipo: sede.minutos_vence_anticipo,
      },
      horarioSede: horarioDe(null),
      recursos: recursos.map((r) => ({
        ...r,
        horario: r.tipo === 'profesional' ? horarioDe(r.id) : null,
        servicios: new Map(presta.filter((p) => p.recurso_id === r.id).map((p) => [p.servicio_id, p.minutos_extra])),
      })),
      servicios: servicios.map((s) => ({
        id: s.id,
        nombre: s.nombre,
        precioCop: s.precio_cop,
        anticipo: s.anticipo,
        margenAntesMin: s.margen_antes_min,
        margenDespuesMin: s.margen_despues_min,
        fases: s.fases,
      })),
      ocupaciones: ocupaciones.map((o) => ({
        recursoId: o.recurso_id,
        citaId: o.cita_id,
        bloqueoId: o.bloqueo_id,
        desde: o.desde,
        hasta: o.hasta,
      })),
    } satisfies Agenda;
  },
});

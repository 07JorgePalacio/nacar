import type { Anticipo, Fase, TipoRecurso, Tramo } from '@nacar/contratos';

/** Intervalo [desde, hasta) en instantes reales. */
export type Intervalo = { desde: Date; hasta: Date };
/** Tiempo que un recurso queda reservado, con márgenes incluidos. */
export type Ocupacion = Intervalo & { recursoId: string };
export type OcupacionActiva = Ocupacion & { citaId: string | null; bloqueoId: string | null };

export type TurnoDia = { diaSemana: number; desde: string; hasta: string };
export type HorarioPropio = { turnos: TurnoDia[]; excepciones: { fecha: string; tramos: Tramo[] }[] };

export type ServicioAgenda = {
  id: string;
  nombre: string;
  precioCop: number;
  anticipo: Anticipo;
  margenAntesMin: number;
  margenDespuesMin: number;
  fases: Fase[];
};
export type RecursoAgenda = {
  id: string;
  tipo: TipoRecurso;
  nombre: string;
  /** `null`: usa el horario de la sede (cabinas y equipos). */
  horario: HorarioPropio | null;
  /** Servicios que presta, con su ajuste en minutos. Vacío en cabinas y equipos. */
  servicios: Map<string, number>;
};
export type ReglasAgenda = {
  zonaHoraria: string;
  pasoGrillaMin: number;
  anticipacionMinimaMin: number;
  anticipacionMaximaDias: number;
  minutosVenceAnticipo: number;
};
/** Foto de la agenda en un rango: todo lo que el motor necesita para decidir, sin consultar nada. */
export type Agenda = {
  reglas: ReglasAgenda;
  horarioSede: HorarioPropio;
  recursos: RecursoAgenda[];
  servicios: ServicioAgenda[];
  /** Ya sin la cita que se está editando. */
  ocupaciones: OcupacionActiva[];
};
export type Pedido = { servicioId: string; profesionalId: string | null; recursoIds: string[] };

export type ServicioPlaneado = Intervalo & {
  servicioId: string;
  /** `null` cuando nadie presta el servicio; viene con su conflicto. */
  profesionalId: string | null;
  profesionalFija: boolean;
  precioCop: number;
  ocupaciones: Ocupacion[];
};

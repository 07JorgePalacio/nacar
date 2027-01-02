import type { Cita, Conflicto, EstadoCita, VistaPrevia } from '@nacar/contratos';
import { puede } from '@nacar/contratos';
import { conMargenDeDias, crearMotor, esForzable, type Motor, type Plan } from '../dominio/disponibilidad.ts';
import { conflicto, ErrorNegocio, noEncontrado } from '../dominio/errores.ts';
import { estadoCobro } from '../dominio/estados.ts';
import { sumarMinutos } from '../dominio/tiempo.ts';
import type { Agenda, Intervalo, Pedido } from '../dominio/tipos.ts';
import { sincronizarAvisos } from './avisos.ts';
import type { CitaGuardada, ServicioAsignado } from './puertos/citas.ts';
import type { Contexto, Deps, EventoEmpresa, Repositorios } from './puertos/index.ts';

/**
 * Piezas comunes para agendar. Las usan citas, series y portal público:
 * la vista previa y la creación siempre pasan por el mismo cálculo.
 */

export type Rango = {
  empresaId: string;
  sedeId: string;
  desde: string;
  hasta: string;
  pedidos: Pedido[];
  excluirCitaId?: string | null;
  enLinea?: boolean;
  ahora: Date;
};
/** Carga la agenda del rango y prepara el motor. Lanza `NO_ENCONTRADO` si la sede no sirve. */
export const cargarMotor = async (repos: Repositorios, r: Rango): Promise<{ motor: Motor; agenda: Agenda }> => {
  const agenda = await repos.agenda.cargar({
    empresaId: r.empresaId,
    sedeId: r.sedeId,
    ...conMargenDeDias(r.desde, r.hasta),
    servicioIds: [...new Set(r.pedidos.map((p) => p.servicioId))],
    excluirCitaId: r.excluirCitaId ?? null,
    enLinea: r.enLinea ?? false,
    ahora: r.ahora,
  });
  if (!agenda) throw noEncontrado('la sede');
  return { motor: crearMotor(agenda), agenda };
};

export const conflictoDeCliente = async (
  repos: Repositorios,
  empresaId: string,
  clienteId: string,
  x: Intervalo,
  ahora: Date,
  excluirCitaId: string | null = null,
): Promise<Conflicto[]> => {
  const citaId = await repos.citas.cruceDeCliente(empresaId, clienteId, x, excluirCitaId, ahora);
  return citaId ? [conflicto('cliente_ocupado', 'La clienta ya tiene otra cita a esa hora.', { citaId })] : [];
};

const PIDE_ABRIR: readonly Conflicto['tipo'][] = ['sede_cerrada', 'fuera_horario_sede'];
const puedeForzar = (ctx: Contexto, conflictos: Conflicto[]): boolean =>
  puede(ctx.rol, 'forzar_avisos') &&
  (puede(ctx.rol, 'abrir_sede_cerrada') || !conflictos.some((c) => PIDE_ABRIR.includes(c.tipo)));

/** Los avisos pasan con `forzar` y permiso. Los bloqueos no pasan nunca. */
export const exigirSinConflictos = (ctx: Contexto | null, conflictos: Conflicto[], forzar: boolean): void => {
  if (conflictos.length === 0) return;
  const forzable = ctx !== null && esForzable(conflictos) && puedeForzar(ctx, conflictos);
  if (forzable && forzar) return;
  if (forzar && ctx && esForzable(conflictos))
    throw new ErrorNegocio('SIN_PERMISO', 'Tu usuario no puede aceptar estos avisos.', { conflictos, forzable });
  throw new ErrorNegocio('CONFLICTOS', conflictos[0]!.mensaje, { conflictos, forzable });
};

/** El motor solo deja a alguien sin asignar junto con un bloqueo, que ya se rechazó antes. */
export const asignados = (plan: Pick<Plan, 'servicios'>): ServicioAsignado[] =>
  plan.servicios.map((s) => {
    if (s.profesionalId === null) throw new Error('Plan sin profesional asignada');
    return { ...s, profesionalId: s.profesionalId };
  });

export type DatosAgendar = {
  empresaId: string;
  sedeId: string;
  clienteId: string;
  serieId?: string | null;
  usuarioId: string | null;
  origen: Cita['origen'];
  notas: string;
  plan: Plan;
  minutosVenceAnticipo: number;
  ahora: Date;
};
/** Guarda una cita ya validada, con su historial y sus avisos. */
export const guardarCita = async (repos: Repositorios, d: DatosAgendar): Promise<CitaGuardada> => {
  const conAnticipo = d.plan.anticipoCop > 0;
  const estado: EstadoCita = conAnticipo ? 'pendiente_anticipo' : 'reservada';
  const vence = sumarMinutos(d.ahora, d.minutosVenceAnticipo);
  const id = await repos.citas.insertar({
    empresaId: d.empresaId,
    sedeId: d.sedeId,
    clienteId: d.clienteId,
    serieId: d.serieId ?? null,
    estado,
    origen: d.origen,
    desde: d.plan.desde,
    hasta: d.plan.hasta,
    servicios: asignados(d.plan),
    precioTotalCop: d.plan.precioTotalCop,
    anticipoCop: d.plan.anticipoCop,
    // Solo vence lo que reservó la clienta. Lo que agenda el equipo lo decide el equipo.
    anticipoVenceEn: conAnticipo && d.origen === 'en_linea' ? (vence < d.plan.desde ? vence : d.plan.desde) : null,
    notas: d.notas,
    creadaPor: d.usuarioId,
    creadaEn: d.ahora,
  });
  await repos.citas.anotar({
    citaId: id,
    usuarioId: d.usuarioId,
    accion: 'creada',
    deEstado: null,
    aEstado: estado,
    ocurridoEn: d.ahora,
  });
  const cita = (await repos.citas.porId(d.empresaId, id))!;
  await sincronizarAvisos(repos, cita, d.ahora, 'creada');
  return cita;
};

export const aCita = (c: CitaGuardada): Cita => ({
  id: c.id,
  sedeId: c.sedeId,
  serieId: c.serieId,
  cliente: { id: c.cliente.id, nombre: c.cliente.nombre, apellido: c.cliente.apellido, celular: c.cliente.celular },
  estado: c.estado,
  tipoCancelacion: c.tipoCancelacion,
  motivoCancelacion: c.motivoCancelacion,
  estadoCobro: estadoCobro(c.precioTotalCop, c.pagadoCop),
  origen: c.origen,
  desde: c.desde.toISOString(),
  hasta: c.hasta.toISOString(),
  servicios: c.servicios.map((s) => ({
    ...s,
    desde: s.desde.toISOString(),
    hasta: s.hasta.toISOString(),
    ocupaciones: s.ocupaciones.map((o) => ({
      recursoId: o.recursoId,
      desde: o.desde.toISOString(),
      hasta: o.hasta.toISOString(),
    })),
  })),
  precioTotalCop: c.precioTotalCop,
  anticipoCop: c.anticipoCop,
  pagadoCop: c.pagadoCop,
  anticipoVenceEn: c.anticipoVenceEn?.toISOString() ?? null,
  notas: c.notas,
  version: c.version,
  creadaEn: c.creadaEn.toISOString(),
});

export const aVistaPrevia = (ctx: Contexto | null, plan: Plan): VistaPrevia => ({
  disponible: plan.conflictos.length === 0,
  forzable: ctx !== null && esForzable(plan.conflictos) && puedeForzar(ctx, plan.conflictos),
  conflictos: plan.conflictos,
  desde: plan.desde.toISOString(),
  hasta: plan.hasta.toISOString(),
  duracionMin: plan.duracionMin,
  precioTotalCop: plan.precioTotalCop,
  anticipoCop: plan.anticipoCop,
  servicios: plan.servicios.map((s) => ({
    servicioId: s.servicioId,
    profesionalId: s.profesionalId,
    desde: s.desde.toISOString(),
    hasta: s.hasta.toISOString(),
    precioCop: s.precioCop,
  })),
});

/** Dónde estaba la cita en la agenda. El panel la quita de ahí al moverla. */
export const ubicacionDe = (c: CitaGuardada): NonNullable<EventoEmpresa['ubicacionAnterior']> => ({
  sedeId: c.sedeId,
  recursoIds: [...new Set(c.servicios.flatMap((s) => s.ocupaciones.map((o) => o.recursoId)))],
  desde: c.desde.toISOString(),
  hasta: c.hasta.toISOString(),
});
/** Llamar solo después de confirmar la transacción. */
export const avisarCambio = (
  { eventos, reloj }: Pick<Deps, 'eventos' | 'reloj'>,
  tipo: EventoEmpresa['tipo'],
  cita: CitaGuardada,
  extra: { anterior?: CitaGuardada; correlacionId?: string | null } = {},
): void =>
  eventos.publicar({
    empresaId: cita.empresaId,
    tipo,
    entidadId: cita.id,
    datos: aCita(cita),
    ubicacionAnterior: extra.anterior ? ubicacionDe(extra.anterior) : null,
    correlacionId: extra.correlacionId ?? null,
    ocurridoEn: reloj.ahora().toISOString(),
  });

/**
 * Libera las horas apartadas por anticipos que no llegaron. Se llama antes de agendar
 * porque la restricción de la base no sabe que esas filas ya vencieron.
 */
export const limpiarVencidas = async (deps: Deps, empresaId?: string): Promise<void> => {
  const vencidas = await deps.bd.transaccion(async (repos) => {
    const ids = await repos.citas.vencerAnticipos(deps.reloj.ahora(), empresaId);
    const citas = await Promise.all(ids.map((v) => repos.citas.porId(v.empresaId, v.id)));
    return citas.filter((c) => c !== null);
  });
  for (const cita of vencidas) avisarCambio(deps, 'cita.actualizada', cita);
};

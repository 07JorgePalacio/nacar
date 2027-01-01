import { z } from 'zod';
import { Cop, Fecha, Hora, Id, TextoLargo, Version, entrada, salida } from './comun.ts';
import { ServiciosPedidos } from './disponibilidad.ts';

export const EstadoCita = z.enum([
  'pendiente_anticipo',
  'reservada',
  'confirmada',
  'llego',
  'en_servicio',
  'finalizada',
  'cancelada',
  'no_asistio',
  'anticipo_vencido',
]);
export type EstadoCita = z.infer<typeof EstadoCita>;
/** Estados que dejan libre la agenda. */
export const ESTADOS_LIBRES: readonly EstadoCita[] = ['cancelada', 'no_asistio', 'anticipo_vencido'];
export const TipoCancelacion = z.enum(['a_tiempo', 'tarde', 'por_negocio']);
export type TipoCancelacion = z.infer<typeof TipoCancelacion>;
/** El cobro va aparte del estado: una cita finalizada puede seguir sin pagar. */
export const EstadoCobro = z.enum(['sin_pagar', 'parcial', 'pagada']);
export type EstadoCobro = z.infer<typeof EstadoCobro>;
export const OrigenCita = z.enum(['interno', 'en_linea']);

export const Ocupacion = salida({ recursoId: Id, desde: z.string(), hasta: z.string() });
export const CitaServicio = salida({
  id: Id,
  servicioId: Id,
  nombre: z.string(),
  nicho: z.string(),
  profesionalId: Id,
  profesionalFija: z.boolean().describe('La clienta pidió a esta persona'),
  desde: z.string(),
  hasta: z.string(),
  precioCop: z.int(),
  ocupaciones: z.array(Ocupacion),
});
export const Cita = salida({
  id: Id,
  sedeId: Id,
  serieId: Id.nullable(),
  cliente: salida({ id: Id, nombre: z.string(), apellido: z.string(), celular: z.string().nullable() }),
  estado: EstadoCita,
  tipoCancelacion: TipoCancelacion.nullable(),
  motivoCancelacion: z.string().nullable(),
  estadoCobro: EstadoCobro,
  origen: OrigenCita,
  desde: z.string(),
  hasta: z.string(),
  servicios: z.array(CitaServicio),
  precioTotalCop: z.int(),
  anticipoCop: z.int(),
  pagadoCop: z.int(),
  anticipoVenceEn: z.string().nullable(),
  notas: z.string(),
  version: z.int(),
  creadaEn: z.string(),
});
export type Cita = z.infer<typeof Cita>;

export const ConsultaCitas = entrada({
  sedeId: Id,
  desde: Fecha,
  hasta: Fecha,
  profesionalId: Id.optional(),
  clienteId: Id.optional(),
  incluirLibres: z.enum(['true', 'false']).default('false'),
});
export const ListaCitas = salida({ citas: z.array(Cita) });

export const CrearCita = entrada({
  sedeId: Id,
  clienteId: Id,
  fecha: Fecha,
  hora: Hora,
  servicios: ServiciosPedidos,
  notas: TextoLargo.default(''),
  forzar: z.boolean().default(false).describe('Acepta los avisos. Nunca los bloqueos.'),
});
export type CrearCita = z.infer<typeof CrearCita>;
/** Mover y editar. Nunca cambia el estado de la cita. */
export const EditarCita = entrada({
  version: Version,
  fecha: Fecha.optional(),
  hora: Hora.optional(),
  servicios: ServiciosPedidos.optional(),
  notas: TextoLargo.optional(),
  precioTotalCop: Cop.optional(),
  forzar: z.boolean().default(false),
}).refine((c) => (c.fecha === undefined) === (c.hora === undefined), {
  message: 'Envía fecha y hora juntas',
  path: ['hora'],
});
export type EditarCita = z.infer<typeof EditarCita>;
export const CambiarEstado = entrada({
  version: Version,
  estado: z.enum(['reservada', 'confirmada', 'llego', 'en_servicio', 'finalizada', 'no_asistio']),
});
export const CancelarCita = entrada({
  version: Version,
  motivo: z.string().trim().min(1, 'Escribe el motivo').max(300),
  por: z.enum(['cliente', 'negocio']),
});
export const RestaurarCita = entrada({ version: Version, forzar: z.boolean().default(false) });
export const ReabrirCita = entrada({ version: Version, motivo: z.string().trim().min(1).max(300) });

export const Movimiento = salida({
  id: Id,
  accion: z.string(),
  deEstado: EstadoCita.nullable(),
  aEstado: EstadoCita.nullable(),
  motivo: z.string().nullable(),
  usuario: z.string().nullable(),
  ocurridoEn: z.string(),
});
export const HistorialCita = salida({ movimientos: z.array(Movimiento) });

export const MedioPago = z.enum(['efectivo', 'transferencia', 'tarjeta', 'otro']);
export const RegistrarPago = entrada({
  montoCop: Cop.min(1),
  medio: MedioPago,
  nota: z.string().trim().max(200).default(''),
});
export const Pago = salida({
  id: Id,
  citaId: Id,
  montoCop: z.int(),
  medio: MedioPago,
  nota: z.string(),
  anulado: z.boolean(),
  motivoAnulacion: z.string().nullable(),
  creadoEn: z.string(),
});
export type Pago = z.infer<typeof Pago>;
export const ListaPagos = salida({ pagos: z.array(Pago) });
export const AnularPago = entrada({ motivo: z.string().trim().min(1).max(300) });

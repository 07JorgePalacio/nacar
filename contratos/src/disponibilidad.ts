import { z } from 'zod';
import { Fecha, Hora, Id, entrada, salida } from './comun.ts';
import { Conflicto } from './errores.ts';

/** Un servicio dentro de una cita. Sin `profesionalId`, el sistema elige a la menos ocupada. */
export const ServicioPedido = entrada({
  servicioId: Id,
  profesionalId: Id.nullable().default(null),
  recursoIds: z.array(Id).max(5).default([]).describe('Cabinas o equipos elegidos; vacío: automático'),
});
export type ServicioPedido = z.infer<typeof ServicioPedido>;
export const ServiciosPedidos = z.array(ServicioPedido).min(1).max(8);

export const MAX_DIAS_CONSULTA = 31;

export const PedirHuecos = entrada({
  sedeId: Id,
  desde: Fecha,
  hasta: Fecha,
  servicios: ServiciosPedidos,
  excluirCitaId: Id.nullable().default(null),
});
export const Hueco = salida({
  fecha: z.string(),
  hora: z.string(),
  desde: z.string().describe('Instante UTC'),
  hasta: z.string().describe('Instante UTC'),
  servicios: z.array(salida({ servicioId: Id, profesionalId: Id, desde: z.string(), hasta: z.string() })),
});
export type Hueco = z.infer<typeof Hueco>;
export const RespuestaHuecos = salida({
  zonaHoraria: z.string(),
  dias: z.array(salida({ fecha: z.string(), disponible: z.boolean(), huecos: z.array(Hueco) })),
});
export type RespuestaHuecos = z.infer<typeof RespuestaHuecos>;

export const ValidarHorario = entrada({
  sedeId: Id,
  fecha: Fecha,
  hora: Hora,
  clienteId: Id.nullable().default(null),
  servicios: ServiciosPedidos,
  excluirCitaId: Id.nullable().default(null),
});
/** `vista previa` y `crear` comparten cálculo: mismos precios, horas y conflictos. */
export const VistaPrevia = salida({
  disponible: z.boolean(),
  forzable: z.boolean(),
  conflictos: z.array(Conflicto),
  desde: z.string(),
  hasta: z.string(),
  duracionMin: z.int(),
  precioTotalCop: z.int(),
  anticipoCop: z.int(),
  servicios: z.array(
    salida({
      servicioId: Id,
      profesionalId: Id.nullable(),
      desde: z.string(),
      hasta: z.string(),
      precioCop: z.int(),
    }),
  ),
});
export type VistaPrevia = z.infer<typeof VistaPrevia>;

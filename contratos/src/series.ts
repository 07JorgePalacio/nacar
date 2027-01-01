import { z } from 'zod';
import { DiaSemana, Fecha, Hora, Id, TextoLargo, entrada, salida } from './comun.ts';
import { Cita } from './citas.ts';
import { ServiciosPedidos } from './disponibilidad.ts';
import { Conflicto } from './errores.ts';

export const MAX_CITAS_SERIE = 60;
export const MAX_DIAS_SERIE = 366;

export const ReglaSerie = entrada({
  frecuencia: z.enum(['dia', 'semana', 'mes']),
  intervalo: z.int().min(1).max(12),
  diasSemana: z.array(DiaSemana).max(7).default([]).describe('Solo para frecuencia semana'),
  fin: z.discriminatedUnion('tipo', [
    entrada({ tipo: z.literal('fecha'), fecha: Fecha }),
    entrada({ tipo: z.literal('veces'), veces: z.int().min(1) }),
  ]),
}).refine((r) => r.frecuencia === 'semana' || r.diasSemana.length === 0, {
  message: 'Los días solo aplican a la frecuencia semana',
  path: ['diasSemana'],
});
export type ReglaSerie = z.infer<typeof ReglaSerie>;

const pedido = {
  sedeId: Id,
  clienteId: Id,
  fecha: Fecha,
  hora: Hora,
  servicios: ServiciosPedidos,
  regla: ReglaSerie,
};
export const PrevisualizarSerie = entrada(pedido);
export const OcurrenciaSerie = salida({
  fecha: z.string(),
  hora: z.string(),
  disponible: z.boolean(),
  forzable: z.boolean(),
  conflictos: z.array(Conflicto),
});
export type OcurrenciaSerie = z.infer<typeof OcurrenciaSerie>;
export const VistaPreviaSerie = salida({
  solicitadas: z.int(),
  ocurrencias: z.array(OcurrenciaSerie),
  precioPorCitaCop: z.int(),
});
/** Se crean todas menos las fechas que la persona aceptó omitir, o no se crea ninguna. */
export const CrearSerie = entrada({
  ...pedido,
  notas: TextoLargo.default(''),
  omitirFechas: z.array(Fecha).max(MAX_CITAS_SERIE).default([]),
  forzar: z.boolean().default(false),
});
export type CrearSerie = z.infer<typeof CrearSerie>;
export const SerieCreada = salida({
  id: Id,
  solicitadas: z.int(),
  omitidas: z.array(z.string()),
  citas: z.array(Cita),
});
export const AlcanceSerie = z.enum(['una', 'esta_y_siguientes', 'todas']);
export const CancelarSerie = entrada({
  citaId: Id,
  alcance: AlcanceSerie,
  motivo: z.string().trim().min(1).max(300),
  por: z.enum(['cliente', 'negocio']),
});
export const SerieCancelada = salida({ canceladas: z.array(Id) });

import { z } from 'zod';
import { Fecha, Hora, HoraFin, Id, entrada, salida } from './comun.ts';

export const CrearBloqueo = entrada({
  recursoId: Id,
  fecha: Fecha,
  desde: Hora,
  hasta: HoraFin,
  motivo: z.string().trim().max(200).default(''),
}).refine((b) => b.desde < b.hasta, { message: 'La hora final debe ser posterior a la inicial', path: ['hasta'] });
export const Bloqueo = salida({
  id: Id,
  sedeId: Id,
  recursoId: Id,
  desde: z.string(),
  hasta: z.string(),
  motivo: z.string(),
});
export type Bloqueo = z.infer<typeof Bloqueo>;
export const ConsultaBloqueos = entrada({ sedeId: Id, desde: Fecha, hasta: Fecha });
export const ListaBloqueos = salida({ bloqueos: z.array(Bloqueo) });

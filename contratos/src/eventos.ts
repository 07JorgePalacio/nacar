import { z } from 'zod';
import { Id, salida } from './comun.ts';

export const TipoEvento = z.enum([
  'cita.creada',
  'cita.actualizada',
  'cita.cancelada',
  'cita.restaurada',
  'bloqueo.creado',
  'bloqueo.eliminado',
]);
/** Ubicación en la agenda; permite quitar la cita de su columna anterior al moverla. */
export const Ubicacion = salida({ sedeId: Id, recursoIds: z.array(Id), desde: z.string(), hasta: z.string() });
export const Evento = salida({
  id: Id,
  tipo: TipoEvento,
  entidadId: Id,
  datos: z.unknown(),
  ubicacionAnterior: Ubicacion.nullable(),
  correlacionId: z.string().nullable().describe('Eco de X-Correlacion-Id: permite ignorar el cambio propio'),
  ocurridoEn: z.string(),
});
export type Evento = z.infer<typeof Evento>;
export type TipoEvento = z.infer<typeof TipoEvento>;

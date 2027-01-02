import type {
  AnularPago,
  CambiarEstado,
  CancelarCita,
  CancelarSerie,
  Cita,
  CrearCita,
  CrearSerie,
  EditarCita,
  HistorialCita,
  ListaPagos,
  Movimiento,
  Pago,
  PedirHuecos,
  PrevisualizarSerie,
  ReabrirCita,
  RegistrarPago,
  RespuestaHuecos,
  RestaurarCita,
  SerieCancelada,
  SerieCreada,
  ValidarHorario,
  VistaPrevia,
  VistaPreviaSerie,
} from '@nacar/contratos';
import type { z } from 'zod';
import { pedir } from '../../compartido/api.ts';

export const pedirHuecos = (cuerpo: z.input<typeof PedirHuecos>) =>
  pedir<RespuestaHuecos>('POST', '/disponibilidad/huecos', { cuerpo });

export const vistaPreviaCita = (cuerpo: z.input<typeof ValidarHorario>) =>
  pedir<VistaPrevia>('POST', '/citas/vista-previa', { cuerpo });

export const crearCita = (cuerpo: z.input<typeof CrearCita>) => pedir<Cita>('POST', '/citas', { cuerpo });

export const vistaPreviaSerie = (cuerpo: z.input<typeof PrevisualizarSerie>) =>
  pedir<z.infer<typeof VistaPreviaSerie>>('POST', '/series/vista-previa', { cuerpo });

export const crearSerie = (cuerpo: z.input<typeof CrearSerie>, claveIdempotencia: string) =>
  pedir<z.infer<typeof SerieCreada>>('POST', '/series', { cuerpo, claveIdempotencia });

export const traerCita = (id: string) => pedir<Cita>('GET', `/citas/${id}`);

export const editarCita = (id: string, cuerpo: z.input<typeof EditarCita>) =>
  pedir<Cita>('PATCH', `/citas/${id}`, { cuerpo });

export const cambiarEstadoCita = (id: string, cuerpo: z.input<typeof CambiarEstado>) =>
  pedir<Cita>('POST', `/citas/${id}/estado`, { cuerpo });

export const cancelarCita = (id: string, cuerpo: z.input<typeof CancelarCita>) =>
  pedir<Cita>('POST', `/citas/${id}/cancelar`, { cuerpo });

export const cancelarSerie = (serieId: string, cuerpo: z.input<typeof CancelarSerie>) =>
  pedir<z.infer<typeof SerieCancelada>>('POST', `/series/${serieId}/cancelar`, { cuerpo });

export const restaurarCita = (id: string, cuerpo: z.input<typeof RestaurarCita>) =>
  pedir<Cita>('POST', `/citas/${id}/restaurar`, { cuerpo });

export const reabrirCita = (id: string, cuerpo: z.input<typeof ReabrirCita>) =>
  pedir<Cita>('POST', `/citas/${id}/reabrir`, { cuerpo });

export const traerPagos = (citaId: string) =>
  pedir<z.infer<typeof ListaPagos>>('GET', `/citas/${citaId}/pagos`).then((r) => r.pagos);

export const registrarPago = (citaId: string, cuerpo: z.input<typeof RegistrarPago>) =>
  pedir<Pago>('POST', `/citas/${citaId}/pagos`, { cuerpo });

export const anularPago = (pagoId: string, cuerpo: z.input<typeof AnularPago>) =>
  pedir<Pago>('POST', `/pagos/${pagoId}/anular`, { cuerpo });

export const traerHistorial = (citaId: string): Promise<z.infer<typeof Movimiento>[]> =>
  pedir<z.infer<typeof HistorialCita>>('GET', `/citas/${citaId}/historial`).then((r) => r.movimientos);

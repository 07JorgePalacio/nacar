import type {
  CancelarReserva,
  MoverReserva,
  NegocioPublico,
  PedirHuecosPublicos,
  ReservaCreada,
  ReservaPublica,
  ReservarEnLinea,
  RespuestaHuecos,
} from '@nacar/contratos';
import { pedir } from '../../compartido/api.ts';

export type EntradaHuecosPublicos = ReturnType<typeof PedirHuecosPublicos.parse>;
export type SalidaReservaCreada = ReturnType<typeof ReservaCreada.parse>;
export type EntradaMoverReserva = ReturnType<typeof MoverReserva.parse>;
export type EntradaCancelarReserva = ReturnType<typeof CancelarReserva.parse>;

export const traerNegocioPublico = (slug: string): Promise<NegocioPublico> =>
  pedir<NegocioPublico>('GET', `/publico/${encodeURIComponent(slug)}`);

export const pedirHuecosPublicos = (slug: string, cuerpo: EntradaHuecosPublicos): Promise<RespuestaHuecos> =>
  pedir<RespuestaHuecos>('POST', `/publico/${encodeURIComponent(slug)}/huecos`, { cuerpo });

export const reservarEnLinea = (
  slug: string,
  cuerpo: ReservarEnLinea,
  claveIdempotencia: string,
): Promise<SalidaReservaCreada> =>
  pedir<SalidaReservaCreada>('POST', `/publico/${encodeURIComponent(slug)}/reservas`, { cuerpo, claveIdempotencia });

export const pedirEnlaceGestion = (slug: string, celular: string): Promise<{ ok: true }> =>
  pedir<{ ok: true }>('POST', `/publico/${encodeURIComponent(slug)}/enlaces`, { cuerpo: { celular } });

export const canjearEnlaceGestion = (token: string): Promise<ReservaPublica> =>
  pedir<ReservaPublica>('POST', '/gestion/sesion', { cuerpo: { token } });

export const traerReservaGestion = (): Promise<ReservaPublica> => pedir<ReservaPublica>('GET', '/gestion');

export const traerHuecosGestion = (desde: string, hasta: string): Promise<RespuestaHuecos> =>
  pedir<RespuestaHuecos>('GET', '/gestion/huecos', { consulta: { desde, hasta } });

export const moverReservaGestion = (cuerpo: EntradaMoverReserva): Promise<ReservaPublica> =>
  pedir<ReservaPublica>('POST', '/gestion/mover', { cuerpo });

export const cancelarReservaGestion = (cuerpo: EntradaCancelarReserva): Promise<ReservaPublica> =>
  pedir<ReservaPublica>('POST', '/gestion/cancelar', { cuerpo });

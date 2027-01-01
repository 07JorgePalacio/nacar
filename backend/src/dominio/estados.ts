import type { EstadoCita, EstadoCobro, TipoCancelacion } from '@nacar/contratos';
import { ErrorNegocio } from './errores.ts';

/** Máquina cerrada: lo que no está aquí no se puede hacer. Cancelar, restaurar y reabrir tienen su propia acción. */
const SIGUIENTES: Record<EstadoCita, readonly EstadoCita[]> = {
  pendiente_anticipo: ['reservada'],
  reservada: ['confirmada', 'llego', 'en_servicio', 'no_asistio'],
  confirmada: ['reservada', 'llego', 'en_servicio', 'no_asistio'],
  llego: ['en_servicio', 'confirmada', 'no_asistio'],
  en_servicio: ['finalizada', 'llego'],
  finalizada: [],
  cancelada: [],
  no_asistio: [],
  anticipo_vencido: [],
};
const CANCELABLES: readonly EstadoCita[] = ['pendiente_anticipo', 'reservada', 'confirmada', 'llego'];
const RESTAURABLES: readonly EstadoCita[] = ['cancelada', 'no_asistio', 'anticipo_vencido'];
/** Estados en los que se puede cambiar hora o servicios. En los demás solo notas y precio. */
const MOVIBLES: readonly EstadoCita[] = ['pendiente_anticipo', 'reservada', 'confirmada', 'llego'];

const invalida = (mensaje: string) => new ErrorNegocio('TRANSICION_INVALIDA', mensaje);

export const validarTransicion = (de: EstadoCita, a: EstadoCita): void => {
  if (!SIGUIENTES[de].includes(a)) throw invalida(`Una cita en estado "${de}" no puede pasar a "${a}".`);
};
export const validarCancelacion = (de: EstadoCita): void => {
  if (!CANCELABLES.includes(de)) throw invalida(`Una cita en estado "${de}" no se puede cancelar.`);
};
export const validarRestauracion = (de: EstadoCita): void => {
  if (!RESTAURABLES.includes(de)) throw invalida(`Una cita en estado "${de}" no se puede restaurar.`);
};
export const validarReapertura = (de: EstadoCita): void => {
  if (de !== 'finalizada') throw invalida('Solo se reabre una cita finalizada.');
};
export const esMovible = (estado: EstadoCita): boolean => MOVIBLES.includes(estado);
export const esCancelable = (estado: EstadoCita): boolean => CANCELABLES.includes(estado);

export const tipoCancelacion = (
  por: 'cliente' | 'negocio',
  desde: Date,
  ahora: Date,
  horasLimite: number,
): TipoCancelacion => {
  if (por === 'negocio') return 'por_negocio';
  return desde.getTime() - ahora.getTime() >= horasLimite * 3_600_000 ? 'a_tiempo' : 'tarde';
};
export const estadoCobro = (precioTotalCop: number, pagadoCop: number): EstadoCobro => {
  if (pagadoCop >= precioTotalCop && pagadoCop > 0) return 'pagada';
  return pagadoCop > 0 ? 'parcial' : 'sin_pagar';
};

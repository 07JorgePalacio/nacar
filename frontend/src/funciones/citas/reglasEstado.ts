import type { EstadoCita } from '@nacar/contratos';

export type EstadoDestino = 'reservada' | 'confirmada' | 'llego' | 'en_servicio' | 'finalizada' | 'no_asistio';

export type AccionEstado = {
  estado: EstadoDestino;
  etiqueta: string;
  pideConfirmacion?: boolean;
  principal?: boolean;
};

/** Espejo de `backend/src/dominio/estados.ts` para ofrecer solo transiciones válidas en la interfaz. */
const TRANSICIONES: Record<EstadoCita, readonly AccionEstado[]> = {
  pendiente_anticipo: [{ estado: 'reservada', etiqueta: 'Marcar reservada', principal: true }],
  reservada: [
    { estado: 'confirmada', etiqueta: 'Confirmar', principal: true },
    { estado: 'llego', etiqueta: 'Marcar llegada' },
    { estado: 'en_servicio', etiqueta: 'Empezar' },
    { estado: 'no_asistio', etiqueta: 'No asistió', pideConfirmacion: true },
  ],
  confirmada: [
    { estado: 'llego', etiqueta: 'Marcar llegada', principal: true },
    { estado: 'en_servicio', etiqueta: 'Empezar' },
    { estado: 'reservada', etiqueta: 'Volver a reservada' },
    { estado: 'no_asistio', etiqueta: 'No asistió', pideConfirmacion: true },
  ],
  llego: [
    { estado: 'en_servicio', etiqueta: 'Empezar', principal: true },
    { estado: 'confirmada', etiqueta: 'Volver a confirmada' },
    { estado: 'no_asistio', etiqueta: 'No asistió', pideConfirmacion: true },
  ],
  en_servicio: [
    { estado: 'finalizada', etiqueta: 'Finalizar', principal: true },
    { estado: 'llego', etiqueta: 'Volver a llegada' },
  ],
  finalizada: [],
  cancelada: [],
  no_asistio: [],
  anticipo_vencido: [],
};

const CANCELABLES: readonly EstadoCita[] = ['pendiente_anticipo', 'reservada', 'confirmada', 'llego'];
const RESTAURABLES: readonly EstadoCita[] = ['cancelada', 'no_asistio', 'anticipo_vencido'];
const MOVIBLES: readonly EstadoCita[] = ['pendiente_anticipo', 'reservada', 'confirmada', 'llego'];

export const transicionesDe = (estado: EstadoCita): readonly AccionEstado[] => TRANSICIONES[estado];
export const esCancelable = (estado: EstadoCita): boolean => CANCELABLES.includes(estado);
export const esRestaurable = (estado: EstadoCita): boolean => RESTAURABLES.includes(estado);
export const esMovible = (estado: EstadoCita): boolean => MOVIBLES.includes(estado);

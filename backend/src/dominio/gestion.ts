import type { EstadoCita } from '@nacar/contratos';

const ESTADOS_GESTIONABLES: readonly EstadoCita[] = ['pendiente_anticipo', 'reservada', 'confirmada'];
const HORA_MS = 3_600_000;

export type DatosCitaGestion = {
  estado: EstadoCita;
  desde: Date;
  cambiosCliente: number;
  anticipoVenceEn: Date | null;
};

export type ReglasGestionSede = {
  activa: boolean;
  reservaEnLinea: boolean;
  cancelableEnLinea: boolean;
  modificableEnLinea: boolean;
  horasLimiteCambio: number;
  maxCambiosCliente: number;
};

export type PermisosCliente = {
  cancelable: boolean;
  modificable: boolean;
  cambiosRestantes: number;
};

/** Reglas de autogestión de la clienta. Es la única fuente para la ficha y las acciones. */
export const permisosDeCliente = (cita: DatosCitaGestion, reglas: ReglasGestionSede, ahora: Date): PermisosCliente => {
  // Un anticipo vencido ya soltó la hora, aunque la limpieza todavía no haya cambiado el estado.
  const vencida =
    cita.estado === 'pendiente_anticipo' && cita.anticipoVenceEn !== null && cita.anticipoVenceEn <= ahora;
  const gestionable =
    !vencida &&
    ESTADOS_GESTIONABLES.includes(cita.estado) &&
    cita.desde.getTime() - ahora.getTime() >= reglas.horasLimiteCambio * HORA_MS;
  const cancelable = reglas.cancelableEnLinea && gestionable;
  const restantes = Math.max(0, reglas.maxCambiosCliente - cita.cambiosCliente);
  // Mover exige buscar hora en el portal: sin reserva en línea solo queda cancelar.
  const abierta = reglas.activa && reglas.reservaEnLinea;
  const modificable = abierta && reglas.modificableEnLinea && gestionable && restantes > 0;
  return { cancelable, modificable, cambiosRestantes: modificable ? restantes : 0 };
};

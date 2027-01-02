import type { EstadoCita } from '@nacar/contratos';

const ESTADOS_GESTIONABLES: readonly EstadoCita[] = ['pendiente_anticipo', 'reservada', 'confirmada'];
const HORA_MS = 3_600_000;

export type DatosCitaGestion = {
  estado: EstadoCita;
  desde: Date;
  cambiosCliente: number;
};

export type ReglasGestionSede = {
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
  const gestionable =
    ESTADOS_GESTIONABLES.includes(cita.estado) &&
    cita.desde.getTime() - ahora.getTime() >= reglas.horasLimiteCambio * HORA_MS;
  const cancelable = reglas.cancelableEnLinea && gestionable;
  const restantes = Math.max(0, reglas.maxCambiosCliente - cita.cambiosCliente);
  const modificable = reglas.modificableEnLinea && gestionable && restantes > 0;
  return { cancelable, modificable, cambiosRestantes: modificable ? restantes : 0 };
};

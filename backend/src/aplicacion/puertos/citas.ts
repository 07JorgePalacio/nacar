import type { Cita, EstadoCita, TipoCancelacion } from '@nacar/contratos';
import type { Intervalo, ServicioPlaneado } from '../../dominio/tipos.ts';

/** Servicio que ya tiene quién lo atienda. */
export type ServicioAsignado = ServicioPlaneado & { profesionalId: string };
export type ClienteDeCita = {
  id: string;
  nombre: string;
  apellido: string;
  celular: string | null;
  correo: string | null;
  aceptaWhatsapp: boolean;
  aceptaCorreo: boolean;
};
export type CitaGuardada = Intervalo & {
  id: string;
  empresaId: string;
  sedeId: string;
  serieId: string | null;
  cliente: ClienteDeCita;
  estado: EstadoCita;
  tipoCancelacion: TipoCancelacion | null;
  motivoCancelacion: string | null;
  origen: Cita['origen'];
  servicios: (ServicioAsignado & { id: string; nombre: string; nicho: string })[];
  precioTotalCop: number;
  anticipoCop: number;
  anticipoVenceEn: Date | null;
  /** Suma de pagos sin anular. */
  pagadoCop: number;
  notas: string;
  cambiosCliente: number;
  version: number;
  creadaEn: Date;
};
export type NuevaCita = Intervalo &
  Pick<CitaGuardada, 'empresaId' | 'sedeId' | 'serieId' | 'estado' | 'origen' | 'precioTotalCop' | 'anticipoCop'> &
  Pick<CitaGuardada, 'anticipoVenceEn' | 'notas' | 'creadaEn'> & {
    clienteId: string;
    creadaPor: string | null;
    servicios: ServicioAsignado[];
  };
export type CambiosCita = Partial<
  Pick<CitaGuardada, 'estado' | 'tipoCancelacion' | 'motivoCancelacion' | 'precioTotalCop' | 'anticipoCop'> &
    Pick<CitaGuardada, 'anticipoVenceEn' | 'notas' | 'cambiosCliente'>
>;
export type NuevoMovimiento = {
  citaId: string;
  usuarioId: string | null;
  accion: string;
  deEstado: EstadoCita | null;
  aEstado: EstadoCita | null;
  motivo?: string | null;
  detalle?: Record<string, unknown>;
  ocurridoEn: Date;
};
export type FiltroCitas = {
  empresaId: string;
  sedeId?: string;
  desde?: Date;
  hasta?: Date;
  profesionalId?: string;
  clienteId?: string;
  serieId?: string;
  /** Incluye canceladas, no asistidas y con anticipo vencido. */
  incluirLibres: boolean;
};

export interface RepoCitas {
  porId(empresaId: string, id: string): Promise<CitaGuardada | null>;
  /** Ordenadas por inicio. */
  listar(filtro: FiltroCitas): Promise<CitaGuardada[]>;
  /**
   * Primer paso de toda modificación: comprueba la versión, la incrementa y bloquea la fila hasta el final.
   * Lanza `NO_ENCONTRADO` o `CAMBIOS_PENDIENTES`. Devuelve la cita con la versión nueva.
   */
  tomar(empresaId: string, id: string, version: number): Promise<CitaGuardada>;
  /** Guarda la cita, sus servicios y su ocupación. */
  insertar(nueva: NuevaCita): Promise<string>;
  actualizar(id: string, cambios: CambiosCita): Promise<void>;
  /** Reemplaza hora, servicios y ocupación. */
  mover(id: string, plan: Intervalo & { servicios: ServicioAsignado[] }): Promise<void>;
  liberar(id: string): Promise<void>;
  /** Vuelve a ocupar la agenda con el plan guardado. */
  ocupar(cita: CitaGuardada): Promise<void>;
  /** Otra cita activa de la clienta que se cruza con el intervalo. Un anticipo vencido en `ahora` no cuenta. */
  cruceDeCliente(
    empresaId: string,
    clienteId: string,
    x: Intervalo,
    excluirCitaId: string | null,
    ahora: Date,
  ): Promise<string | null>;
  clienteExiste(empresaId: string, clienteId: string): Promise<boolean>;
  anotar(movimiento: NuevoMovimiento): Promise<void>;
  historial(citaId: string): Promise<(Omit<NuevoMovimiento, 'usuarioId'> & { id: string; usuario: string | null })[]>;
  /** Marca como vencidas las citas cuyo anticipo no llegó a tiempo y devuelve cuáles fueron. */
  vencerAnticipos(ahora: Date, empresaId?: string): Promise<{ id: string; empresaId: string }[]>;
}

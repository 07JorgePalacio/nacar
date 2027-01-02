import type { Pago } from '@nacar/contratos';

export type NuevoPago = {
  empresaId: string;
  citaId: string;
  montoCop: number;
  medio: Pago['medio'];
  nota: string;
  creadoPor: string | null;
  creadoEn: Date;
};

/** Repositorio de pagos. Toda consulta filtra por `empresaId`. */
export interface RepoPagos {
  /** Ordenados por fecha de creación. Incluye anulados. */
  listar(empresaId: string, citaId: string): Promise<Pago[]>;
  porId(empresaId: string, id: string): Promise<Pago | null>;
  insertar(nuevo: NuevoPago): Promise<Pago>;
  /** Marca el pago como anulado. Devuelve `null` si no existe o ya estaba anulado. */
  anular(empresaId: string, id: string, motivo: string): Promise<Pago | null>;
}

import type { Bloqueo } from '@nacar/contratos';

export type NuevoBloqueo = {
  empresaId: string;
  sedeId: string;
  recursoId: string;
  desde: Date;
  hasta: Date;
  motivo: string;
  creadoPor: string | null;
};

export type FiltroBloqueos = {
  empresaId: string;
  sedeId: string;
  desde: Date;
  hasta: Date;
  recursoId?: string;
};

/** Repositorio de bloqueos. Toda consulta filtra por `empresaId`. */
export interface RepoBloqueos {
  /** Devuelve los que tocan el rango, ordenados por inicio. */
  listar(filtro: FiltroBloqueos): Promise<Bloqueo[]>;
  porId(empresaId: string, id: string): Promise<Bloqueo | null>;
  /** Guarda el bloqueo y su ocupación en la misma transacción. */
  insertar(nuevo: NuevoBloqueo): Promise<Bloqueo>;
  /** Borra el bloqueo y libera su ocupación. */
  eliminar(empresaId: string, id: string): Promise<boolean>;
}

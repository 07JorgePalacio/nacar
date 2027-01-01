import type { Canal } from '@nacar/contratos';
import type { Aviso } from './comun.ts';

export type AvisoPendiente = {
  id: string;
  empresaId: string;
  citaId: string;
  canal: Canal;
  plantilla: Aviso['plantilla'];
};
export interface RepoAvisos {
  /** Repetir el mismo aviso no crea otro. */
  programar(avisos: (Omit<AvisoPendiente, 'id'> & { programadoPara: Date })[]): Promise<void>;
  anularPendientes(citaId: string): Promise<void>;
  /** Toma avisos ya vencidos y los bloquea: dos procesos no toman el mismo. Usar dentro de una transacción. */
  tomarPendientes(ahora: Date, limite: number): Promise<AvisoPendiente[]>;
  marcar(id: string, estado: 'enviado' | 'anulado' | 'fallido'): Promise<void>;
}

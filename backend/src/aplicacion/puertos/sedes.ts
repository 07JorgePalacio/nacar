import type { Sede } from '@nacar/contratos';

export type SedeGuardada = Sede & { empresaId: string };
/** Repositorio de sedes. Toda consulta filtra por `empresaId`. */
export interface RepoSedes {
  porId(empresaId: string, id: string): Promise<SedeGuardada | null>;
}

import type { Recurso } from '@nacar/contratos';

/** Repositorio de recursos: profesionales, cabinas y equipos. Toda consulta filtra por `empresaId`. */
export interface RepoRecursos {
  /** Incluye inactivos, que van al final. */
  listar(empresaId: string, sedeId?: string): Promise<Recurso[]>;
  porId(empresaId: string, id: string): Promise<Recurso | null>;
}

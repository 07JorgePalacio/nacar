import type { Sede } from '@nacar/contratos';

/** `negocio` es el nombre de la empresa dueña de la sede. */
export type SedeGuardada = Sede & { empresaId: string; negocio: string };
/** Repositorio de sedes. Toda consulta filtra por `empresaId`, salvo `porSlug`, que es la entrada del portal. */
export interface RepoSedes {
  porId(empresaId: string, id: string): Promise<SedeGuardada | null>;
  /** El `slug` es único entre todas las empresas. Devuelve también sedes inactivas. */
  porSlug(slug: string): Promise<SedeGuardada | null>;
}

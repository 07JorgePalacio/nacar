import type { Servicio } from '@nacar/contratos';

export type DatosServicio = Omit<Servicio, 'id' | 'duracionMin' | 'activo' | 'version'>;
/** Repositorio de servicios. Toda consulta filtra por `empresaId`. */
export interface RepoServicios {
  listar(empresaId: string): Promise<Servicio[]>;
  porId(empresaId: string, id: string): Promise<Servicio | null>;
  insertar(empresaId: string, datos: DatosServicio): Promise<string>;
  /** `false` si la versión ya no es la actual o el servicio no existe. Un campo omitido se conserva. */
  actualizar(
    empresaId: string,
    id: string,
    version: number,
    cambios: Partial<DatosServicio & { activo: boolean }>,
  ): Promise<boolean>;
}

import type { Recurso, TurnoSemanal } from '@nacar/contratos';

export type NuevoRecurso = Pick<Recurso, 'sedeId' | 'tipo' | 'nombre' | 'color' | 'enLinea'>;
export type CambiosRecurso = Partial<Pick<Recurso, 'nombre' | 'color' | 'enLinea' | 'activo'>>;

/** Repositorio de recursos: profesionales, cabinas y equipos. Toda consulta filtra por `empresaId`. */
export interface RepoRecursos {
  /** Incluye inactivos, que van al final. */
  listar(empresaId: string, sedeId?: string): Promise<Recurso[]>;
  porId(empresaId: string, id: string): Promise<Recurso | null>;
  insertar(empresaId: string, datos: NuevoRecurso): Promise<string>;
  /** `false` si la versión ya no es la actual o el recurso no existe. Un campo omitido se conserva. */
  actualizar(empresaId: string, id: string, version: number, cambios: CambiosRecurso): Promise<boolean>;
  asignarServicios(empresaId: string, id: string, servicios: Recurso['servicios']): Promise<void>;
  citasFuturas(recursoId: string, desde: Date): Promise<number>;
  leerHorario(sedeId: string, recursoId: string): Promise<TurnoSemanal[]>;
  guardarHorario(sedeId: string, recursoId: string, turnos: TurnoSemanal[]): Promise<void>;
}

import type { Excepcion, Sede, Tramo, TurnoSemanal } from '@nacar/contratos';

/** `negocio` es el nombre de la empresa dueña de la sede. */
export type SedeGuardada = Sede & { empresaId: string; negocio: string };
export type NuevaSede = Pick<Sede, 'nombre' | 'slug' | 'direccion' | 'telefono' | 'zonaHoraria'>;
export type CambiosSede = Partial<Omit<Sede, 'id' | 'slug' | 'zonaHoraria' | 'version'>>;
export type NuevaExcepcion = { fecha: string; recursoId: string | null; tramos: Tramo[]; motivo: string };

/** Repositorio de sedes. Toda consulta filtra por `empresaId`, salvo `porSlug`, que es la entrada del portal. */
export interface RepoSedes {
  listar(empresaId: string): Promise<SedeGuardada[]>;
  porId(empresaId: string, id: string): Promise<SedeGuardada | null>;
  /** El `slug` es único entre todas las empresas. Devuelve también sedes inactivas. */
  porSlug(slug: string): Promise<SedeGuardada | null>;
  insertar(empresaId: string, datos: NuevaSede): Promise<string>;
  /** `false` si la versión ya no es la actual o la sede no existe. Un campo omitido se conserva. */
  actualizar(empresaId: string, id: string, version: number, cambios: CambiosSede): Promise<boolean>;
  citasFuturas(sedeId: string, desde: Date): Promise<number>;
  leerHorario(sedeId: string): Promise<TurnoSemanal[]>;
  guardarHorario(sedeId: string, turnos: TurnoSemanal[]): Promise<void>;
  listarExcepciones(sedeId: string, desde: string, hasta: string): Promise<Excepcion[]>;
  insertarExcepcion(sedeId: string, datos: NuevaExcepcion): Promise<Excepcion>;
  insertarFestivos(sedeId: string, festivos: { fecha: string; nombre: string }[]): Promise<Excepcion[]>;
  eliminarExcepcion(sedeId: string, excepcionId: string): Promise<boolean>;
}

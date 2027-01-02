import type { ReglaSerie } from '@nacar/contratos';

export type NuevaSerie = {
  empresaId: string;
  sedeId: string;
  regla: ReglaSerie;
  solicitadas: number;
  omitidas: string[];
  creadaEn: Date;
};

/** Repositorio de series. Toda consulta filtra por `empresaId`. */
export interface RepoSeries {
  insertar(nueva: NuevaSerie): Promise<string>;
}

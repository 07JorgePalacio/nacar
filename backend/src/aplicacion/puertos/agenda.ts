import type { Agenda } from '../../dominio/tipos.ts';

export type FiltroAgenda = {
  empresaId: string;
  sedeId: string;
  /** Fechas locales, ambas incluidas. */
  desde: string;
  hasta: string;
  servicioIds: string[];
  excluirCitaId: string | null;
  /** Deja solo servicios y profesionales publicados, y exige que la sede reserve en línea. */
  enLinea: boolean;
  ahora: Date;
};

/** Carga en pocas consultas la foto que usa el motor de disponibilidad. */
export interface RepoAgenda {
  /** `null` si la sede no existe, está inactiva o es de otra empresa. */
  cargar(filtro: FiltroAgenda): Promise<Agenda | null>;
}

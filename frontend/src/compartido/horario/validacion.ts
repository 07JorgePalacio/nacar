import type { Tramo, TurnoSemanal } from '@nacar/contratos';

export type ErrorTramos = {
  /** Mensaje por índice de tramo, si ese tramo tiene error propio. */
  porTramo: Record<number, string>;
  /** Error general del día (por ejemplo, cruces entre turnos). */
  general?: string;
};

/** Valida una lista de tramos de un mismo día: horas válidas, final posterior al inicio y sin cruces. */
export const validarTramos = (tramos: Tramo[]): ErrorTramos | null => {
  const porTramo: Record<number, string> = {};
  for (let i = 0; i < tramos.length; i++) {
    const t = tramos[i]!;
    if (!t.desde || !t.hasta) {
      porTramo[i] = 'Completa la hora de inicio y fin.';
    } else if (t.desde >= t.hasta) {
      porTramo[i] = 'La hora final debe ser posterior a la inicial.';
    }
  }

  let general: string | undefined;
  if (Object.keys(porTramo).length === 0) {
    for (let i = 0; i < tramos.length; i++) {
      for (let j = i + 1; j < tramos.length; j++) {
        const a = tramos[i]!;
        const b = tramos[j]!;
        if (!(a.hasta <= b.desde || b.hasta <= a.desde)) {
          general = 'Hay turnos que se cruzan en el mismo día.';
          break;
        }
      }
      if (general) break;
    }
  }

  if (Object.keys(porTramo).length === 0 && !general) return null;
  return { porTramo, general };
};

/** Agrupa turnos semanales en un mapa por día ISO (1 = lunes, 7 = domingo). */
export const agruparPorDia = (turnos: TurnoSemanal[]): Record<number, Tramo[]> => {
  const mapa: Record<number, Tramo[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
  for (const t of turnos) {
    mapa[t.diaSemana]?.push({ desde: t.desde, hasta: t.hasta });
  }
  for (let d = 1; d <= 7; d++) {
    mapa[d]!.sort((a, b) => a.desde.localeCompare(b.desde));
  }
  return mapa;
};

/** Convierte el mapa por día en la lista plana ordenada que espera la API. */
export const aplanarSemana = (porDia: Record<number, Tramo[]>): TurnoSemanal[] => {
  const turnos: TurnoSemanal[] = [];
  for (let diaSemana = 1; diaSemana <= 7; diaSemana++) {
    const tramos = [...(porDia[diaSemana] ?? [])].sort((a, b) => a.desde.localeCompare(b.desde));
    for (const t of tramos) {
      turnos.push({ diaSemana, desde: t.desde, hasta: t.hasta });
    }
  }
  return turnos;
};

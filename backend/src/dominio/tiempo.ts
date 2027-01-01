import { ErrorNegocio } from './errores.ts';

const MIN = 60_000;
const DIA = 86_400_000;
const formatos = new Map<string, Intl.DateTimeFormat>();
const formato = (zona: string) => {
  let f = formatos.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zona,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatos.set(zona, f);
  }
  return f;
};

/** Hora de pared de un instante, expresada como si fuera UTC. */
const pared = (instante: Date, zona: string): number => {
  const p: Record<string, string> = {};
  for (const { type, value } of formato(zona).formatToParts(instante)) p[type] = value;
  return Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!);
};

export const sumarMinutos = (d: Date, minutos: number): Date => new Date(d.getTime() + minutos * MIN);
export const minutosEntre = (a: Date, b: Date): number => Math.round((b.getTime() - a.getTime()) / MIN);

/**
 * Convierte fecha y hora locales en un instante real. Admite `24:00`.
 * Si el reloj se adelanta y esa hora no existe, usa la siguiente válida;
 * si se atrasa y existe dos veces, usa la primera.
 */
export const aInstante = (fecha: string, hora: string, zona: string): Date => {
  const [a, m, d] = fecha.split('-').map(Number) as [number, number, number];
  const [h, min] = hora.split(':').map(Number) as [number, number];
  const objetivo = Date.UTC(a, m - 1, d, h, min);
  if (Number.isNaN(objetivo)) throw new ErrorNegocio('ENTRADA_INVALIDA', 'Fecha u hora inválida.');
  const desfase = (t: number) => pared(new Date(t), zona) - t;
  // Se prueban los desfases de antes y después de un posible cambio de hora.
  const candidatos = [desfase(objetivo - DIA), desfase(objetivo + DIA)].map((x) => objetivo - x);
  const exactos = candidatos.filter((t) => pared(new Date(t), zona) === objetivo);
  return new Date(exactos.length > 0 ? Math.min(...exactos) : Math.max(...candidatos));
};

export const aLocal = (instante: Date, zona: string): { fecha: string; hora: string } => {
  const iso = new Date(pared(instante, zona)).toISOString();
  return { fecha: iso.slice(0, 10), hora: iso.slice(11, 16) };
};

const deFecha = (fecha: string) => new Date(`${fecha}T00:00:00Z`);
export const sumarDias = (fecha: string, dias: number): string =>
  new Date(deFecha(fecha).getTime() + dias * DIA).toISOString().slice(0, 10);
export const diasEntre = (desde: string, hasta: string): number =>
  Math.round((deFecha(hasta).getTime() - deFecha(desde).getTime()) / DIA);
/** Día ISO: lunes 1, domingo 7. */
export const diaSemana = (fecha: string): number => deFecha(fecha).getUTCDay() || 7;

/** Lista de fechas, con ambos extremos. Rechaza rangos invertidos o más largos que `maxDias`. */
export const rangoFechas = (desde: string, hasta: string, maxDias: number): string[] => {
  const dias = diasEntre(desde, hasta);
  if (dias < 0) throw new ErrorNegocio('RANGO_INVALIDO', 'La fecha final es anterior a la inicial.');
  if (dias >= maxDias) throw new ErrorNegocio('RANGO_INVALIDO', `Consulta máximo ${maxDias} días.`);
  return Array.from({ length: dias + 1 }, (_, i) => sumarDias(desde, i));
};

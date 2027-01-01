import { diaSemana, sumarDias } from './tiempo.ts';

/** Domingo de Pascua (algoritmo gregoriano anónimo). */
const pascua = (a: number): string => {
  const g = a % 19;
  const s = Math.floor(a / 100);
  const r = a % 100;
  const h = (19 * g + s - Math.floor(s / 4) - Math.floor((s - Math.floor((s + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (s % 4) + 2 * Math.floor(r / 4) - h - (r % 4)) % 7;
  const m = Math.floor((g + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${a}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
};
const alLunes = (fecha: string) => sumarDias(fecha, (8 - diaSemana(fecha)) % 7);

/** Festivos de Colombia. La Ley Emiliani traslada varios al lunes siguiente. */
export const festivosColombia = (anio: number): { fecha: string; nombre: string }[] => {
  const p = pascua(anio);
  const fijo = (md: string, nombre: string) => ({ fecha: `${anio}-${md}`, nombre });
  const movil = (md: string, nombre: string) => ({ fecha: alLunes(`${anio}-${md}`), nombre });
  const dePascua = (dias: number, nombre: string) => ({ fecha: sumarDias(p, dias), nombre });
  return [
    fijo('01-01', 'Año Nuevo'),
    movil('01-06', 'Reyes Magos'),
    movil('03-19', 'San José'),
    dePascua(-3, 'Jueves Santo'),
    dePascua(-2, 'Viernes Santo'),
    fijo('05-01', 'Día del Trabajo'),
    dePascua(43, 'Ascensión del Señor'),
    dePascua(64, 'Corpus Christi'),
    dePascua(71, 'Sagrado Corazón'),
    movil('06-29', 'San Pedro y San Pablo'),
    fijo('07-20', 'Independencia'),
    fijo('08-07', 'Batalla de Boyacá'),
    movil('08-15', 'Asunción de la Virgen'),
    movil('10-12', 'Día de la Raza'),
    movil('11-01', 'Todos los Santos'),
    movil('11-11', 'Independencia de Cartagena'),
    fijo('12-08', 'Inmaculada Concepción'),
    fijo('12-25', 'Navidad'),
  ].sort((x, y) => x.fecha.localeCompare(y.fecha));
};

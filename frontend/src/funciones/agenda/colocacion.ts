import { aLocal, horaDe, minutosDe } from '../../compartido/fechas.ts';

export const MIN_POR_DIA = 24 * 60;
export const HORA_INICIO_DEFECTO = 8 * 60;
export const HORA_FIN_DEFECTO = 20 * 60;
export const PX_POR_HORA = 64;
export const ALTO_MINIMO_BLOQUE_PX = 28;

export type RangoMinutos = { inicio: number; fin: number };
export type TramoHorario = { desde: string; hasta: string };
export type ConPosicion<T> = T & { columna: number; totalColumnas: number };

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Comprueba que `AAAA-MM-DD` sea una fecha real del calendario. */
export const esFechaValida = (valor: string | null | undefined): valor is string => {
  if (!valor || !FECHA_RE.test(valor)) return false;
  const d = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
};

/** Convierte un instante UTC a minutos desde las 00:00 del día local `fechaDia` en la zona de la sede. */
export const instanteAMinutosEnDia = (instante: string, fechaDia: string, zona: string, esFin = false): number => {
  const local = aLocal(instante, zona);
  if (local.fecha === fechaDia) return minutosDe(local.hora);
  if (local.fecha > fechaDia) return MIN_POR_DIA;
  return esFin ? 0 : 0;
};

/** Recorta un intervalo UTC `[desde, hasta)` al día local `fechaDia` en minutos `[0, 1440]`. */
export const tramoEnDia = (desde: string, hasta: string, fechaDia: string, zona: string): RangoMinutos | null => {
  const inicio = instanteAMinutosEnDia(desde, fechaDia, zona, false);
  const fin = instanteAMinutosEnDia(hasta, fechaDia, zona, true);
  if (fin <= inicio) return null;
  return { inicio, fin };
};

/** Rango visible en horas enteras: parte del horario de la sede y se amplía si hay citas o bloqueos fuera. */
export const rangoVisible = (turnos: readonly TramoHorario[], ocupaciones: readonly RangoMinutos[]): RangoMinutos => {
  let minInicio = turnos.length > 0 ? Math.min(...turnos.map((t) => minutosDe(t.desde))) : HORA_INICIO_DEFECTO;
  let maxFin = turnos.length > 0 ? Math.max(...turnos.map((t) => minutosDe(t.hasta))) : HORA_FIN_DEFECTO;

  for (const o of ocupaciones) {
    if (o.inicio < minInicio) minInicio = o.inicio;
    if (o.fin > maxFin) maxFin = o.fin;
  }

  const inicio = Math.max(0, Math.floor(minInicio / 60) * 60);
  const fin = Math.min(MIN_POR_DIA, Math.ceil(maxFin / 60) * 60);
  if (fin <= inicio) return { inicio: Math.max(0, inicio - 60), fin: Math.min(MIN_POR_DIA, inicio + 60) };
  return { inicio, fin };
};

/** Franjas cerradas dentro del rango visible a partir de los turnos abiertos del día. */
export const tramosCerrados = (turnos: readonly TramoHorario[], rango: RangoMinutos): RangoMinutos[] => {
  if (turnos.length === 0) return [{ inicio: rango.inicio, fin: rango.fin }];

  const abiertos = turnos
    .map((t) => ({
      inicio: Math.max(rango.inicio, minutosDe(t.desde)),
      fin: Math.min(rango.fin, minutosDe(t.hasta)),
    }))
    .filter((t) => t.fin > t.inicio)
    .sort((a, b) => a.inicio - b.inicio);

  const cerrados: RangoMinutos[] = [];
  let cursor = rango.inicio;
  for (const t of abiertos) {
    if (t.inicio > cursor) cerrados.push({ inicio: cursor, fin: t.inicio });
    if (t.fin > cursor) cursor = t.fin;
  }
  if (cursor < rango.fin) cerrados.push({ inicio: cursor, fin: rango.fin });
  return cerrados;
};

/** Convierte minutos del día a píxeles desde el borde superior de la rejilla. */
export const minutosAPosicion = (minutos: number, rangoInicio: number, pxPorHora = PX_POR_HORA): number =>
  ((minutos - rangoInicio) / 60) * pxPorHora;

/** Alto en píxeles de un bloque; garantiza un mínimo tocable y legible. */
export const altoBloque = (
  inicio: number,
  fin: number,
  pxPorHora = PX_POR_HORA,
  minimo = ALTO_MINIMO_BLOQUE_PX,
): number => Math.max(minimo, ((fin - inicio) / 60) * pxPorHora);

/** Convierte una coordenada vertical en la columna a hora local `HH:MM` redondeada a `pasoMin`. */
export const posicionAHora = (px: number, rangoInicio: number, pasoMin: number, pxPorHora = PX_POR_HORA): string => {
  const minutosBrutos = rangoInicio + (px / pxPorHora) * 60;
  const redondeado = Math.round(minutosBrutos / pasoMin) * pasoMin;
  const limitado = Math.max(0, Math.min(MIN_POR_DIA - pasoMin, redondeado));
  return horaDe(limitado);
};

/** Reparte el ancho entre elementos que se cruzan; los que solo se tocan en el borde no se dividen. */
export const repartirCruces = <T extends { id: string; inicio: number; fin: number }>(
  elementos: readonly T[],
): ConPosicion<T>[] => {
  if (elementos.length === 0) return [];

  const ordenados = [...elementos].sort((a, b) => a.inicio - b.inicio || b.fin - a.fin || a.id.localeCompare(b.id));
  const resultado: ConPosicion<T>[] = [];

  let grupo: T[] = [];
  let maxFinGrupo = -1;

  const cerrarGrupo = () => {
    if (grupo.length === 0) return;
    const finPorColumna: number[] = [];
    const asignados: { item: T; columna: number }[] = [];

    for (const item of grupo) {
      let col = finPorColumna.findIndex((fin) => fin <= item.inicio);
      if (col === -1) {
        col = finPorColumna.length;
        finPorColumna.push(item.fin);
      } else {
        finPorColumna[col] = item.fin;
      }
      asignados.push({ item, columna: col });
    }

    const totalColumnas = finPorColumna.length;
    for (const { item, columna } of asignados) {
      resultado.push({ ...item, columna, totalColumnas });
    }
    grupo = [];
    maxFinGrupo = -1;
  };

  for (const item of ordenados) {
    if (grupo.length > 0 && item.inicio >= maxFinGrupo) cerrarGrupo();
    grupo.push(item);
    if (item.fin > maxFinGrupo) maxFinGrupo = item.fin;
  }
  cerrarGrupo();

  return resultado;
};

/** Marcas de hora entera en minutos dentro del rango `[inicio, fin]`. */
export const horasDelRango = (rango: RangoMinutos): number[] => {
  const horas: number[] = [];
  for (let m = rango.inicio; m < rango.fin; m += 60) horas.push(m);
  return horas;
};

export type VistaAgenda = 'dia' | 'semana';

/** Lee los parámetros de la URL y cae al valor por defecto ante cualquier valor inválido. */
export const leerEstadoUrl = (
  params: URLSearchParams,
  opciones: {
    sedesActivasIds: readonly string[];
    profesionalesIds: readonly string[];
    zonaPorSede: (sedeId: string) => string;
    hoyEnZona: (zona: string) => string;
    profesionalForzadoId?: string | null;
  },
): { sedeId: string | undefined; fecha: string; vista: VistaAgenda; profesionalId: string } => {
  const sedeParam = params.get('sede');
  const sedeId = sedeParam && opciones.sedesActivasIds.includes(sedeParam) ? sedeParam : opciones.sedesActivasIds[0];

  const zona = sedeId ? opciones.zonaPorSede(sedeId) : 'America/Bogota';
  const fechaParam = params.get('fecha');
  const fecha = esFechaValida(fechaParam) ? fechaParam : opciones.hoyEnZona(zona);

  const vistaParam = params.get('vista');
  const vista: VistaAgenda = vistaParam === 'semana' ? 'semana' : 'dia';

  if (opciones.profesionalForzadoId) {
    return { sedeId, fecha, vista, profesionalId: opciones.profesionalForzadoId };
  }

  const profParam = params.get('profesional');
  const profesionalId = profParam && opciones.profesionalesIds.includes(profParam) ? profParam : 'todas';

  return { sedeId, fecha, vista, profesionalId };
};

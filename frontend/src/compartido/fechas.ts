/** Fechas locales `AAAA-MM-DD` y horas `HH:MM` siempre en la zona de la sede, nunca en la del navegador. */

const aUtc = (fecha: string) => new Date(`${fecha}T00:00:00Z`);
const aFecha = (d: Date) => d.toISOString().slice(0, 10);

export const sumarDias = (fecha: string, dias: number): string => {
  const d = aUtc(fecha);
  d.setUTCDate(d.getUTCDate() + dias);
  return aFecha(d);
};
/** Día ISO: lunes 1, domingo 7. */
export const diaSemana = (fecha: string): number => aUtc(fecha).getUTCDay() || 7;
export const lunesDe = (fecha: string): string => sumarDias(fecha, 1 - diaSemana(fecha));
export const fechasDesde = (fecha: string, cuantas: number): string[] =>
  Array.from({ length: cuantas }, (_, i) => sumarDias(fecha, i));

/** Fecha y hora locales de un instante UTC. */
export const aLocal = (instante: string | Date, zona: string): { fecha: string; hora: string } => {
  const [fecha, hora] = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zona,
    dateStyle: 'short',
    timeStyle: 'short',
  })
    .format(new Date(instante))
    .split(' ');
  return { fecha: fecha!, hora: hora! };
};
export const hoy = (zona: string): string => aLocal(new Date(), zona).fecha;
export const minutosDe = (hora: string): number => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
export const horaDe = (minutos: number): string =>
  `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;

/** `14:30` se lee `2:30 p. m.` */
export const textoHora = (hora: string): string =>
  new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' }).format(
    new Date(`2000-01-01T${hora}:00Z`),
  );
export const textoFecha = (
  fecha: string,
  opciones: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' },
): string => new Intl.DateTimeFormat('es-CO', { ...opciones, timeZone: 'UTC' }).format(aUtc(fecha));
/** `lunes, 4 de enero, 2:30 p. m.` */
export const textoInstante = (instante: string, zona: string): string => {
  const { fecha, hora } = aLocal(instante, zona);
  return `${textoFecha(fecha)}, ${textoHora(hora)}`;
};
export const textoDuracion = (minutos: number): string => {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ') || '0 min';
};

import { MAX_CITAS_SERIE, MAX_DIAS_SERIE, type ReglaSerie } from '@nacar/contratos';
import { ErrorNegocio } from './errores.ts';
import { diaSemana, diasEntre, sumarDias } from './tiempo.ts';

const esBisiesto = (anio: number): boolean => (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
const diasEnMes = (anio: number, mes: number): number =>
  mes === 2 ? (esBisiesto(anio) ? 29 : 28) : [4, 6, 9, 11].includes(mes) ? 30 : 31;

const fechaLocal = (anio: number, mes: number, dia: number): string =>
  `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;

const limiteSuperado = () =>
  new ErrorNegocio(
    'LIMITE_SUPERADO',
    `La serie supera el límite de ${MAX_CITAS_SERIE} citas o ${MAX_DIAS_SERIE} días.`,
    {
      detalle: { maximoCitas: MAX_CITAS_SERIE, maximoDias: MAX_DIAS_SERIE },
    },
  );

function* candidatasDeSerie(fecha: string, regla: ReglaSerie): Generator<string> {
  if (regla.frecuencia === 'dia') {
    for (let paso = 0; ; paso++) yield sumarDias(fecha, paso * regla.intervalo);
  }
  if (regla.frecuencia === 'semana') {
    const diaInicial = diaSemana(fecha);
    const dias = regla.diasSemana.length > 0 ? [...new Set(regla.diasSemana)].sort((a, b) => a - b) : [diaInicial];
    if (!dias.includes(diaInicial))
      throw new ErrorNegocio('REGLA_NEGOCIO', 'La fecha inicial debe caer en uno de los días elegidos.');
    const lunes = sumarDias(fecha, 1 - diaInicial);
    for (let semana = 0; ; semana++) {
      const inicioSemana = sumarDias(lunes, semana * regla.intervalo * 7);
      for (const dia of dias) {
        const candidata = sumarDias(inicioSemana, dia - 1);
        if (candidata >= fecha) yield candidata;
      }
    }
  }
  const [anio0, mes0, dia0] = fecha.split('-').map(Number) as [number, number, number];
  for (let paso = 0; ; paso++) {
    const totalMeses = anio0 * 12 + (mes0 - 1) + paso * regla.intervalo;
    const anio = Math.floor(totalMeses / 12);
    const mes = (totalMeses % 12) + 1;
    yield fechaLocal(anio, mes, Math.min(dia0, diasEnMes(anio, mes)));
  }
}

/** Calcula las fechas locales `AAAA-MM-DD` de una serie, en orden creciente y sin recortes silenciosos. */
export const fechasDeSerie = (fecha: string, regla: ReglaSerie): string[] => {
  if (regla.frecuencia !== 'semana' && regla.diasSemana.length > 0)
    throw new ErrorNegocio('REGLA_NEGOCIO', 'Los días de la semana solo aplican a la frecuencia semanal.');
  if (regla.fin.tipo === 'fecha' && diasEntre(fecha, regla.fin.fecha) < 0)
    throw new ErrorNegocio('RANGO_INVALIDO', 'La fecha final es anterior a la inicial.');

  const generador = candidatasDeSerie(fecha, regla);
  const fechas: string[] = [];

  if (regla.fin.tipo === 'veces') {
    if (regla.fin.veces > MAX_CITAS_SERIE) {
      // Valida la regla (por ejemplo, días de semana) antes de rechazar por límite.
      generador.next();
      throw limiteSuperado();
    }
    while (fechas.length < regla.fin.veces) {
      const candidata = generador.next().value as string;
      if (diasEntre(fecha, candidata) > MAX_DIAS_SERIE) throw limiteSuperado();
      fechas.push(candidata);
    }
    return fechas;
  }

  for (const candidata of generador) {
    if (candidata > regla.fin.fecha) break;
    if (fechas.length >= MAX_CITAS_SERIE || diasEntre(fecha, candidata) > MAX_DIAS_SERIE) throw limiteSuperado();
    fechas.push(candidata);
  }
  return fechas;
};

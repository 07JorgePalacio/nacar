import { MAX_COP, type Conflicto, type Fase, type Tramo } from '@nacar/contratos';
import { conflicto, ErrorNegocio } from './errores.ts';
import { aInstante, aLocal, diaSemana, diasEntre, minutosEntre, sumarDias, sumarMinutos } from './tiempo.ts';
import type {
  Agenda,
  HorarioPropio,
  Intervalo,
  Ocupacion,
  Pedido,
  RecursoAgenda,
  ServicioAgenda,
  ServicioPlaneado,
} from './tipos.ts';

export type Plan = Intervalo & {
  servicios: ServicioPlaneado[];
  conflictos: Conflicto[];
  duracionMin: number;
  precioTotalCop: number;
  anticipoCop: number;
};
/** En línea aplican la anticipación mínima y máxima. El equipo del negocio agenda sin esos límites. */
export type Opciones = { ahora: Date; enLinea: boolean };

const DIA_MIN = 1440;
const MINUTOS_MINIMOS = 5;
const seCruzan = (a: Intervalo, b: Intervalo) => a.desde < b.hasta && b.desde < a.hasta;
const esBloqueo = (c: Conflicto) => c.severidad === 'bloqueo';
export const esForzable = (conflictos: Conflicto[]): boolean => conflictos.length > 0 && !conflictos.some(esBloqueo);

export const calcularAnticipo = ({ anticipo, precioCop }: Pick<ServicioAgenda, 'anticipo' | 'precioCop'>): number => {
  if (anticipo.tipo === 'fijo') return Math.min(anticipo.valorCop, precioCop);
  return anticipo.tipo === 'porcentaje' ? Math.round((precioCop * anticipo.porcentaje) / 100) : 0;
};

/** Une intervalos del mismo recurso que se tocan o se cruzan: la base no admite dos filas cruzadas. */
const unir = (ocupaciones: Ocupacion[]): Ocupacion[] => {
  const salida: Ocupacion[] = [];
  const orden = ocupaciones.toSorted(
    (a, b) => a.recursoId.localeCompare(b.recursoId) || a.desde.getTime() - b.desde.getTime(),
  );
  for (const o of orden) {
    const previa = salida.at(-1);
    if (previa?.recursoId === o.recursoId && o.desde <= previa.hasta) {
      if (o.hasta > previa.hasta) previa.hasta = o.hasta;
    } else salida.push({ ...o });
  }
  return salida;
};

/** Ocupaciones de toda la cita, sin cruces internos entre servicios consecutivos. */
export const ocupacionesDe = (servicios: Pick<ServicioPlaneado, 'ocupaciones'>[]): Ocupacion[] =>
  unir(servicios.flatMap((s) => s.ocupaciones));

const ajustarFases = (fases: Fase[], minutosExtra: number): Fase[] => {
  const activa = fases.findIndex((f) => f.ocupaProfesional);
  return fases.map((f, i) =>
    i === activa ? { ...f, minutos: Math.max(MINUTOS_MINIMOS, f.minutos + minutosExtra) } : f,
  );
};

type Candidata = { puntaje: number; conflictos: Conflicto[]; servicio: ServicioPlaneado };
type Solucion = { puntaje: number; conflictos: Conflicto[]; servicios: ServicioPlaneado[] };

/**
 * Motor de agenda sobre una foto ya cargada. No consulta nada ni guarda estado entre fotos.
 * `planear` explica por qué un horario no sirve; `huecos` devuelve solo horarios sin conflictos.
 */
export const crearMotor = (agenda: Agenda) => {
  const { zonaHoraria: zona, pasoGrillaMin } = agenda.reglas;
  const servicios = new Map(agenda.servicios.map((s) => [s.id, s]));
  const recursos = new Map(agenda.recursos.map((r) => [r.id, r]));
  const ocupadas = Map.groupBy(agenda.ocupaciones, (o) => o.recursoId);

  const instantes = new Map<string, (hora: string) => Date>();
  /** Conversión local a UTC del día. En días sin cambio de hora suma minutos, que es mucho más rápido. */
  const enDia = (fecha: string, hora: string): Date => {
    let convertir = instantes.get(fecha);
    if (!convertir) {
      const inicio = aInstante(fecha, '00:00', zona);
      const normal = minutosEntre(inicio, aInstante(fecha, '24:00', zona)) === DIA_MIN;
      convertir = (h) => (normal ? sumarMinutos(inicio, aMinutos(h)) : aInstante(fecha, h, zona));
      instantes.set(fecha, convertir);
    }
    return convertir(hora);
  };
  const tramosDe = (horario: HorarioPropio, fecha: string): { tramos: Tramo[]; especial: boolean } => {
    const especial = horario.excepciones.find((e) => e.fecha === fecha);
    if (especial) return { tramos: especial.tramos, especial: true };
    return { tramos: horario.turnos.filter((t) => t.diaSemana === diaSemana(fecha)), especial: false };
  };
  const memoria = new Map<string, { intervalos: Intervalo[]; especial: boolean }>();
  /** Horas de trabajo del día como instantes. Los tramos que se tocan cuentan como uno. */
  const jornada = (id: string, horario: HorarioPropio, fecha: string) => {
    const llave = `${id}|${fecha}`;
    let dia = memoria.get(llave);
    if (!dia) {
      const { tramos, especial } = tramosDe(horario, fecha);
      const intervalos = unir(
        tramos.map((t) => ({ recursoId: id, desde: enDia(fecha, t.desde), hasta: enDia(fecha, t.hasta) })),
      );
      dia = { intervalos, especial };
      memoria.set(llave, dia);
    }
    return dia;
  };
  const cabe = (x: Intervalo, en: Intervalo[]) => en.some((t) => t.desde <= x.desde && x.hasta <= t.hasta);
  const cruce = (recursoId: string, x: Intervalo) => ocupadas.get(recursoId)?.find((o) => seCruzan(o, x));

  const cargas = new Map<string, number>();
  const carga = (recursoId: string, fecha: string): number => {
    const llave = `${recursoId}|${fecha}`;
    let total = cargas.get(llave);
    if (total === undefined) {
      const dia = { desde: enDia(fecha, '00:00'), hasta: enDia(fecha, '24:00') };
      total = (ocupadas.get(recursoId) ?? [])
        .filter((o) => o.citaId !== null && seCruzan(o, dia))
        .reduce((n, o) => n + minutosEntre(o.desde, o.hasta), 0);
      cargas.set(llave, total);
    }
    return total;
  };

  const conflictosHorario = (r: RecursoAgenda, activas: Intervalo[], fecha: string): Conflicto[] => {
    if (!r.horario) return [];
    const { intervalos, especial } = jornada(r.id, r.horario, fecha);
    if (activas.every((a) => cabe(a, intervalos))) return [];
    return especial && intervalos.length === 0
      ? [conflicto('profesional_ausente', `${r.nombre} no trabaja ese día.`, { recursoId: r.id })]
      : [conflicto('fuera_horario_profesional', `Está fuera del turno de ${r.nombre}.`, { recursoId: r.id })];
  };
  const conflictosCruce = (recursoId: string, ocupaciones: Ocupacion[]): Conflicto[] => {
    for (const o of ocupaciones) {
      const otra = cruce(recursoId, o);
      const nombre = recursos.get(recursoId)?.nombre ?? 'El recurso';
      if (otra)
        return [
          conflicto('recurso_ocupado', `${nombre} ya está en uso a esa hora.`, { recursoId, citaId: otra.citaId }),
        ];
    }
    return [];
  };

  /** Sitúa un servicio con una profesional a partir de `inicio`. */
  const situar = (
    servicio: ServicioAgenda,
    pedido: Pedido,
    prof: RecursoAgenda | null,
    inicio: Date,
    fecha: string,
  ): Candidata => {
    const fases = ajustarFases(servicio.fases, prof?.servicios.get(servicio.id) ?? 0);
    const conflictos: Conflicto[] = [];
    const activas: Ocupacion[] = [];
    const ocupaciones: Ocupacion[] = [];
    const porTipo = new Map<'cabina' | 'equipo', Intervalo[]>();
    let t = inicio;
    fases.forEach((f, i) => {
      const fin = sumarMinutos(t, f.minutos);
      const conMargen = {
        desde: i === 0 ? sumarMinutos(t, -servicio.margenAntesMin) : t,
        hasta: i === fases.length - 1 ? sumarMinutos(fin, servicio.margenDespuesMin) : fin,
      };
      if (f.ocupaProfesional && prof) {
        activas.push({ recursoId: prof.id, desde: t, hasta: fin });
        ocupaciones.push({ recursoId: prof.id, ...conMargen });
      }
      if (f.tipoRecurso) porTipo.set(f.tipoRecurso, [...(porTipo.get(f.tipoRecurso) ?? []), conMargen]);
      t = fin;
    });

    if (prof) {
      if (!prof.servicios.has(servicio.id))
        conflictos.push(
          conflicto('servicio_no_ofrecido', `${prof.nombre} no presta ${servicio.nombre}.`, { recursoId: prof.id }),
        );
      // Las fases seguidas se unen: un turno partido en dos tramos que se tocan no las separa.
      conflictos.push(...conflictosHorario(prof, unir(activas), fecha), ...conflictosCruce(prof.id, ocupaciones));
    } else conflictos.push(conflicto('servicio_no_ofrecido', `Nadie presta ${servicio.nombre} en esta sede.`));

    for (const [tipo, intervalos] of porTipo) {
      const deTipo = agenda.recursos.filter((r) => r.tipo === tipo);
      const elegidos = deTipo.filter((r) => pedido.recursoIds.includes(r.id));
      const opciones = elegidos.length > 0 ? elegidos : deTipo;
      const usar = (id: string) => intervalos.map((x) => ({ recursoId: id, ...x }));
      const libre = opciones.find((r) => conflictosCruce(r.id, usar(r.id)).length === 0) ?? opciones[0];
      if (!libre)
        conflictos.push(conflicto('recurso_requerido', `${servicio.nombre} necesita ${tipo} y la sede no tiene.`));
      else {
        ocupaciones.push(...usar(libre.id));
        conflictos.push(...conflictosCruce(libre.id, usar(libre.id)));
      }
    }
    return {
      puntaje: conflictos.reduce((n, c) => n + (esBloqueo(c) ? 1000 : 1), 0),
      conflictos,
      servicio: {
        servicioId: servicio.id,
        profesionalId: prof?.id ?? null,
        profesionalFija: pedido.profesionalId !== null,
        precioCop: servicio.precioCop,
        desde: inicio,
        hasta: t,
        ocupaciones: unir(ocupaciones),
      },
    };
  };

  const candidatas = (pedido: Pedido, fecha: string): (RecursoAgenda | null)[] => {
    if (pedido.profesionalId !== null) return [recursos.get(pedido.profesionalId)!];
    const lista = agenda.recursos
      .filter((r) => r.tipo === 'profesional' && r.servicios.has(pedido.servicioId))
      .toSorted((a, b) => carga(a.id, fecha) - carga(b.id, fecha) || a.nombre.localeCompare(b.nombre));
    return lista.length > 0 ? lista : [null];
  };

  /** Encadena los servicios sin huecos entre ellos y elige la combinación con menos conflictos. */
  const resolver = (pedidos: Pedido[], inicio: Date, fecha: string): Solucion => {
    const vistos = new Map<string, Solucion>();
    const desde = (i: number, t: Date): Solucion => {
      const pedido = pedidos[i];
      if (!pedido) return { puntaje: 0, conflictos: [], servicios: [] };
      const llave = `${i}|${t.getTime()}`;
      const visto = vistos.get(llave);
      if (visto) return visto;
      let mejor: Solucion | undefined;
      for (const prof of candidatas(pedido, fecha)) {
        const c = situar(servicios.get(pedido.servicioId)!, pedido, prof, t, fecha);
        if (mejor && c.puntaje >= mejor.puntaje) continue;
        const resto = desde(i + 1, c.servicio.hasta);
        const puntaje = c.puntaje + resto.puntaje;
        if (!mejor || puntaje < mejor.puntaje)
          mejor = {
            puntaje,
            conflictos: [...c.conflictos, ...resto.conflictos],
            servicios: [c.servicio, ...resto.servicios],
          };
        if (puntaje === 0) break;
      }
      vistos.set(llave, mejor!);
      return mejor!;
    };
    return desde(0, inicio);
  };

  const validarPedidos = (pedidos: Pedido[]): void => {
    for (const p of pedidos) {
      const ids = [p.profesionalId, ...p.recursoIds].filter((id) => id !== null);
      const existe = servicios.has(p.servicioId) && ids.every((id) => recursos.has(id));
      const esProfesional = p.profesionalId === null || recursos.get(p.profesionalId)?.tipo === 'profesional';
      if (!existe || !esProfesional)
        throw new ErrorNegocio(
          'REFERENCIA_INVALIDA',
          'Un servicio, profesional o recurso no está disponible en esta sede.',
        );
    }
  };

  const conflictosGenerales = (cita: Intervalo, fecha: string, { ahora, enLinea }: Opciones): Conflicto[] => {
    const lista: Conflicto[] = [];
    const { anticipacionMinimaMin, anticipacionMaximaDias } = agenda.reglas;
    if (cita.desde < ahora) lista.push(conflicto('en_el_pasado', 'Esa hora ya pasó.'));
    else if (enLinea && cita.desde < sumarMinutos(ahora, anticipacionMinimaMin))
      lista.push(conflicto('anticipacion_minima', 'Esa hora está demasiado cerca para reservar en línea.'));
    if (enLinea && diasEntre(aLocal(ahora, zona).fecha, fecha) > anticipacionMaximaDias)
      lista.push(
        conflicto('anticipacion_maxima', `Solo se reserva con ${anticipacionMaximaDias} días de anticipación.`),
      );
    if (cita.hasta > enDia(fecha, '24:00'))
      lista.push(conflicto('cruza_medianoche', 'La cita no puede pasar de la medianoche.'));
    const { intervalos } = jornada('sede', agenda.horarioSede, fecha);
    if (intervalos.length === 0) lista.push(conflicto('sede_cerrada', 'La sede está cerrada ese día.'));
    else if (!cabe(cita, intervalos)) lista.push(conflicto('fuera_horario_sede', 'Está fuera del horario de la sede.'));
    return lista;
  };

  const planear = (pedidos: Pedido[], fecha: string, hora: string, opciones: Opciones): Plan => {
    validarPedidos(pedidos);
    const desde = enDia(fecha, hora);
    const s = resolver(pedidos, desde, fecha);
    const hasta = s.servicios.at(-1)!.hasta;
    const precioTotalCop = s.servicios.reduce((n, x) => n + x.precioCop, 0);
    if (precioTotalCop > MAX_COP)
      throw new ErrorNegocio('LIMITE_SUPERADO', 'El precio total de la cita supera el máximo permitido.');
    return {
      desde,
      hasta,
      servicios: s.servicios,
      conflictos: [...conflictosGenerales({ desde, hasta }, fecha, opciones), ...s.conflictos],
      duracionMin: minutosEntre(desde, hasta),
      precioTotalCop,
      anticipoCop: pedidos.reduce((n, p) => n + calcularAnticipo(servicios.get(p.servicioId)!), 0),
    };
  };

  /** Recorre la grilla del día dentro del horario de la sede. */
  const huecos = (pedidos: Pedido[], fecha: string, opciones: Opciones): Plan[] => {
    validarPedidos(pedidos);
    const planes: Plan[] = [];
    const vistas = new Set<number>();
    for (const t of tramosDe(agenda.horarioSede, fecha).tramos) {
      const inicio = Math.ceil(aMinutos(t.desde) / pasoGrillaMin) * pasoGrillaMin;
      for (let m = inicio; m < aMinutos(t.hasta); m += pasoGrillaMin) {
        const hora = aHora(m);
        const instante = enDia(fecha, hora);
        // En un cambio de hora, dos horas locales pueden dar el mismo instante.
        if (instante < opciones.ahora || vistas.has(instante.getTime())) continue;
        vistas.add(instante.getTime());
        const plan = planear(pedidos, fecha, hora, opciones);
        if (plan.conflictos.length === 0) planes.push(plan);
      }
    }
    return planes.sort((a, b) => a.desde.getTime() - b.desde.getTime());
  };

  /** Revisa una cita ya planeada contra la agenda actual, sin moverla ni cambiar quién atiende. */
  const revisar = (cita: Intervalo & { servicios: ServicioPlaneado[] }, opciones: Opciones): Conflicto[] => {
    const { fecha } = aLocal(cita.desde, zona);
    const porRecurso = Map.groupBy(ocupacionesDe(cita.servicios), (o) => o.recursoId);
    return [
      ...conflictosGenerales(cita, fecha, opciones),
      ...[...porRecurso].flatMap(([id, lista]) => {
        const r = recursos.get(id);
        if (!r) return [conflicto('recurso_requerido', 'Un recurso de la cita ya no está activo.', { recursoId: id })];
        return [...conflictosHorario(r, lista, fecha), ...conflictosCruce(id, lista)];
      }),
    ];
  };

  return { zona, planear, huecos, revisar };
};
export type Motor = ReturnType<typeof crearMotor>;

const aMinutos = (hora: string): number => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
const aHora = (m: number): string =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** Fechas que hay que cargar para decidir un rango: un día más a cada lado por márgenes y zonas. */
export const conMargenDeDias = (desde: string, hasta: string) => ({
  desde: sumarDias(desde, -1),
  hasta: sumarDias(hasta, 1),
});

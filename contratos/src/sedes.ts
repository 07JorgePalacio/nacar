import { z } from 'zod';
import { DiaSemana, Fecha, Id, Nombre, Slug, TextoLargo, Tramo, Version, entrada, salida } from './comun.ts';

const zonaValida = (zona: string) => {
  try {
    new Intl.DateTimeFormat('es-CO', { timeZone: zona });
    return true;
  } catch {
    return false;
  }
};
export const ZonaHoraria = z.string().refine(zonaValida, 'Zona horaria IANA desconocida');

/** Reglas de agenda de la sede. Cada una es una decisión del negocio, con un valor prudente. */
const politica = {
  pasoGrillaMin: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(30), z.literal(60)]),
  anticipacionMinimaMin: z.int().min(0).max(43_200),
  anticipacionMaximaDias: z.int().min(1).max(365),
  reservaEnLinea: z.boolean(),
  cancelableEnLinea: z.boolean(),
  modificableEnLinea: z.boolean(),
  horasLimiteCambio: z.int().min(0).max(720),
  maxCambiosCliente: z.int().min(0).max(20),
  minutosVenceAnticipo: z.int().min(5).max(10_080),
  textoPolitica: TextoLargo,
  versionPolitica: z.string().min(1).max(30),
};

export const Sede = salida({
  id: Id,
  nombre: z.string(),
  slug: z.string(),
  direccion: z.string(),
  telefono: z.string(),
  zonaHoraria: z.string(),
  activa: z.boolean(),
  version: z.int(),
  ...politica,
});
export type Sede = z.infer<typeof Sede>;
export const ListaSedes = salida({ sedes: z.array(Sede) });

export const CrearSede = entrada({
  nombre: Nombre,
  slug: Slug,
  direccion: z.string().trim().max(200).default(''),
  telefono: z.string().trim().max(30).default(''),
  zonaHoraria: ZonaHoraria.default('America/Bogota'),
});
export const EditarSede = entrada({
  version: Version,
  nombre: Nombre.optional(),
  direccion: z.string().trim().max(200).optional(),
  telefono: z.string().trim().max(30).optional(),
  activa: z.boolean().optional(),
  ...z.strictObject(politica).partial().shape,
});

const sinCruces = (tramos: { diaSemana: number; desde: string; hasta: string }[]) =>
  tramos.every((a, i) =>
    tramos.every((b, j) => i >= j || a.diaSemana !== b.diaSemana || a.hasta <= b.desde || b.hasta <= a.desde),
  );
export const TurnoSemanal = entrada({ diaSemana: DiaSemana, ...Tramo.shape }).refine((t) => t.desde < t.hasta, {
  message: 'La hora final debe ser posterior a la inicial',
  path: ['hasta'],
});
export type TurnoSemanal = z.infer<typeof TurnoSemanal>;
/** Reemplaza la semana completa. Un día sin turnos está cerrado. */
export const HorarioSemanal = entrada({
  turnos: z.array(TurnoSemanal).max(70).refine(sinCruces, 'Hay turnos que se cruzan en el mismo día'),
});
export type HorarioSemanal = z.infer<typeof HorarioSemanal>;

/** Fecha especial: cierra el día o reemplaza sus horas. Sirve para la sede o para un recurso. */
export const CrearExcepcion = entrada({
  fecha: Fecha,
  recursoId: Id.nullable().default(null),
  tramos: z.array(Tramo).max(10).describe('Vacío: cerrado todo el día'),
  motivo: z.string().trim().max(200).default(''),
});
export const Excepcion = salida({
  id: Id,
  sedeId: Id,
  recursoId: Id.nullable(),
  fecha: z.string(),
  tramos: z.array(salida({ desde: z.string(), hasta: z.string() })),
  motivo: z.string(),
});
export type Excepcion = z.infer<typeof Excepcion>;
export const ConsultaExcepciones = entrada({ desde: Fecha, hasta: Fecha });
export const ListaExcepciones = salida({ excepciones: z.array(Excepcion) });
export const CargarFestivos = entrada({ anio: z.coerce.number().int().min(2020).max(2100) });

import { z } from 'zod';
import { Cop, Id, Nombre, TextoLargo, Version, entrada, salida } from './comun.ts';

export const Nicho = z.enum(['cejas', 'pestanas', 'unas', 'labios', 'otro']);
export type Nicho = z.infer<typeof Nicho>;

/** Parte de un servicio. En una pose la profesional queda libre y puede atender a otra persona. */
const fase = {
  nombre: z.string().trim().min(1).max(60),
  minutos: z.int().min(5).max(600),
  ocupaProfesional: z.boolean(),
  tipoRecurso: z.enum(['cabina', 'equipo']).nullable(),
};
export const Fase = salida(fase);
export type Fase = z.infer<typeof Fase>;
const Fases = z
  .array(entrada(fase))
  .min(1)
  .max(10)
  .refine((f) => f.some((x) => x.ocupaProfesional), 'Al menos una fase debe ocupar a la profesional');

const Anticipo = z.discriminatedUnion('tipo', [
  entrada({ tipo: z.literal('ninguno') }),
  entrada({ tipo: z.literal('fijo'), valorCop: Cop.min(1) }),
  entrada({ tipo: z.literal('porcentaje'), porcentaje: z.int().min(1).max(100) }),
]);
export type Anticipo = z.infer<typeof Anticipo>;

const campos = {
  nicho: Nicho,
  nombre: Nombre,
  descripcion: TextoLargo,
  precioCop: Cop,
  anticipo: Anticipo,
  margenAntesMin: z.int().min(0).max(120),
  margenDespuesMin: z.int().min(0).max(120),
  enLinea: z.boolean(),
};
export const Servicio = salida({
  id: Id,
  ...campos,
  fases: z.array(Fase),
  duracionMin: z.int().describe('Suma de fases, sin márgenes'),
  activo: z.boolean(),
  version: z.int(),
});
export type Servicio = z.infer<typeof Servicio>;
export const ListaServicios = salida({ servicios: z.array(Servicio) });
export const CrearServicio = entrada({
  ...campos,
  descripcion: TextoLargo.default(''),
  anticipo: Anticipo.default({ tipo: 'ninguno' }),
  margenAntesMin: campos.margenAntesMin.default(0),
  margenDespuesMin: campos.margenDespuesMin.default(0),
  enLinea: z.boolean().default(true),
  fases: Fases,
});
export const EditarServicio = entrada({
  version: Version,
  ...z.strictObject(campos).partial().shape,
  fases: Fases.optional(),
  activo: z.boolean().optional(),
});

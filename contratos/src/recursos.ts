import { z } from 'zod';
import { Id, Nombre, Version, entrada, salida } from './comun.ts';

export const TipoRecurso = z.enum(['profesional', 'cabina', 'equipo']);
export type TipoRecurso = z.infer<typeof TipoRecurso>;
const Color = z.string().regex(/^#[0-9a-f]{6}$/i);

/** Servicio que presta un profesional. `minutosExtra` ajusta su primera fase activa. */
const ServicioDeProfesional = { servicioId: Id, minutosExtra: z.int().min(-120).max(240) };

export const Recurso = salida({
  id: Id,
  sedeId: Id,
  tipo: TipoRecurso,
  nombre: z.string(),
  color: z.string(),
  enLinea: z.boolean(),
  activo: z.boolean(),
  version: z.int(),
  servicios: z.array(salida(ServicioDeProfesional)),
});
export type Recurso = z.infer<typeof Recurso>;
export const ListaRecursos = salida({ recursos: z.array(Recurso) });
export const CrearRecurso = entrada({
  sedeId: Id,
  tipo: TipoRecurso,
  nombre: Nombre,
  color: Color.default('#8a5a6b'),
  enLinea: z.boolean().default(true),
});
export const EditarRecurso = entrada({
  version: Version,
  nombre: Nombre.optional(),
  color: Color.optional(),
  enLinea: z.boolean().optional(),
  activo: z.boolean().optional(),
});
export const AsignarServicios = entrada({ servicios: z.array(entrada(ServicioDeProfesional)).max(200) });

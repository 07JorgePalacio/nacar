import { z } from 'zod';

/** Entrada de la API: un campo desconocido es un error, no se descarta. */
export const entrada = z.strictObject;
/** Salida de la API: solo sale lo declarado. */
export const salida = z.object;

export const Id = z.uuid();
export const Fecha = z.iso
  .date()
  .refine((f) => f >= '2000-01-01' && f <= '2100-12-31', 'Usa una fecha entre 2000 y 2100')
  .describe('Fecha local de la sede, AAAA-MM-DD');
export const Hora = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Usa HH:MM de 24 horas')
  .describe('Hora local de la sede, HH:MM');
/** Hora de cierre de un tramo: admite 24:00 para llegar hasta la medianoche. */
export const HoraFin = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, 'Usa HH:MM de 24 horas');
export const Instante = z.iso.datetime().describe('Instante UTC real, termina en Z');
export const DiaSemana = z.int().min(1).max(7).describe('Día ISO: lunes 1, domingo 7');
/** Cabe en un entero de la base, que llega a 2.147.483.647. */
export const MAX_COP = 1_000_000_000;
export const Cop = z.int().min(0).max(MAX_COP).describe('Pesos colombianos, sin decimales');
export const Nombre = z.string().trim().min(1).max(120);
export const TextoLargo = z.string().trim().max(2000);
export const Correo = z.email().max(200).toLowerCase();
export const Celular = z
  .string()
  .regex(/^\+[1-9]\d{7,14}$/, 'Usa el formato internacional, por ejemplo +573001234567')
  .describe('Celular en formato E.164');
export const Slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(60);
export const Version = z.int().min(1).max(2_147_483_647).describe('Versión leída; si cambió, la API responde 409');
export const ClaveIdempotencia = z.string().min(8).max(100);

export const Tramo = entrada({ desde: Hora, hasta: HoraFin }).refine((t) => t.desde < t.hasta, {
  message: 'La hora final debe ser posterior a la inicial',
  path: ['hasta'],
});
export type Tramo = z.infer<typeof Tramo>;

export const ParametroId = entrada({ id: Id });
export const Vacio = salida({ ok: z.literal(true) });
export const booleanoDeConsulta = z.enum(['true', 'false']).transform((v) => v === 'true');

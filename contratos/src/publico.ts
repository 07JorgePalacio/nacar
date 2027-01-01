import { z } from 'zod';
import { Celular, Correo, Fecha, Hora, Id, Nombre, Slug, entrada, salida } from './comun.ts';
import { EstadoCita } from './citas.ts';
import { Nicho } from './servicios.ts';

export const ParametroSlug = entrada({ slug: Slug });
/** Ficha pública: solo lo que una clienta necesita para reservar. */
export const NegocioPublico = salida({
  nombre: z.string(),
  sede: salida({
    nombre: z.string(),
    slug: z.string(),
    direccion: z.string(),
    telefono: z.string(),
    zonaHoraria: z.string(),
    anticipacionMaximaDias: z.int(),
    textoPolitica: z.string(),
    versionPolitica: z.string(),
    cancelableEnLinea: z.boolean(),
    modificableEnLinea: z.boolean(),
    horasLimiteCambio: z.int(),
  }),
  servicios: z.array(
    salida({
      id: Id,
      nicho: Nicho,
      nombre: z.string(),
      descripcion: z.string(),
      precioCop: z.int(),
      anticipoCop: z.int(),
      duracionMin: z.int(),
      profesionalIds: z.array(Id),
    }),
  ),
  profesionales: z.array(salida({ id: Id, nombre: z.string() })),
  modoPrueba: z.boolean(),
});
export type NegocioPublico = z.infer<typeof NegocioPublico>;

const ServicioPublico = entrada({ servicioId: Id, profesionalId: Id.nullable().default(null) });
const ServiciosPublicos = z.array(ServicioPublico).min(1).max(4);
export const PedirHuecosPublicos = entrada({ desde: Fecha, hasta: Fecha, servicios: ServiciosPublicos });
export const ReservarEnLinea = entrada({
  fecha: Fecha,
  hora: Hora,
  servicios: ServiciosPublicos,
  cliente: entrada({
    nombre: Nombre,
    apellido: z.string().trim().max(120).default(''),
    celular: Celular,
    correo: Correo.nullable().default(null),
  }),
  aceptaPolitica: z.literal(true),
  aceptaDatos: z.literal(true),
  versionPolitica: z.string().min(1).max(30),
  aceptaWhatsapp: z.boolean().default(false),
  aceptaCorreo: z.boolean().default(false),
});
export type ReservarEnLinea = z.infer<typeof ReservarEnLinea>;

/** Reserva vista por la clienta. `cancelable` ya aplica la política: es la única fuente. */
export const ReservaPublica = salida({
  estado: EstadoCita,
  negocio: z.string(),
  sede: z.string(),
  slug: z.string(),
  direccion: z.string(),
  zonaHoraria: z.string(),
  desde: z.string(),
  hasta: z.string(),
  servicios: z.array(salida({ servicioId: Id, nombre: z.string(), profesionalId: Id, profesional: z.string() })),
  precioTotalCop: z.int(),
  anticipoCop: z.int(),
  anticipoVenceEn: z.string().nullable(),
  cancelable: z.boolean(),
  modificable: z.boolean(),
  cambiosRestantes: z.int(),
  version: z.int(),
});
export type ReservaPublica = z.infer<typeof ReservaPublica>;
export const ReservaCreada = salida({
  reserva: ReservaPublica,
  enlaceGestion: z.string().describe('Ruta de un solo uso, con vencimiento'),
});
export const CanjearEnlace = entrada({ token: z.string().min(20).max(200) });
/** Horas libres para mover la reserva abierta. */
export const ConsultaHuecosGestion = entrada({ desde: Fecha, hasta: Fecha });
export const MoverReserva = entrada({ version: z.int().min(1), fecha: Fecha, hora: Hora });
export const CancelarReserva = entrada({ version: z.int().min(1), motivo: z.string().trim().max(300).default('') });
export const PedirEnlace = entrada({ celular: Celular });

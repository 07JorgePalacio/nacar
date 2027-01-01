import { z } from 'zod';
import { Celular, Correo, Id, Nombre, TextoLargo, Version, entrada, salida } from './comun.ts';

export const Canal = z.enum(['whatsapp', 'correo']);
export type Canal = z.infer<typeof Canal>;

export const Cliente = salida({
  id: Id,
  nombre: z.string(),
  apellido: z.string(),
  celular: z.string().nullable(),
  correo: z.string().nullable(),
  notas: z.string(),
  aceptaWhatsapp: z.boolean(),
  aceptaCorreo: z.boolean(),
  activo: z.boolean(),
  version: z.int(),
});
export type Cliente = z.infer<typeof Cliente>;
export const CrearCliente = entrada({
  nombre: Nombre,
  apellido: z.string().trim().max(120).default(''),
  celular: Celular.nullable().default(null),
  correo: Correo.nullable().default(null),
  notas: TextoLargo.default(''),
  aceptaWhatsapp: z.boolean().default(false),
  aceptaCorreo: z.boolean().default(false),
});
/** Omitir un campo lo conserva. `""` vacía un texto y `null` borra un contacto. */
export const EditarCliente = entrada({
  version: Version,
  nombre: Nombre.optional(),
  apellido: z.string().trim().max(120).optional(),
  celular: Celular.nullable().optional(),
  correo: Correo.nullable().optional(),
  notas: TextoLargo.optional(),
  aceptaWhatsapp: z.boolean().optional(),
  aceptaCorreo: z.boolean().optional(),
  activo: z.boolean().optional(),
});
export const BuscarClientes = entrada({
  q: z.string().trim().max(100).default(''),
  limite: z.coerce.number().int().min(1).max(100).default(30),
  desplazamiento: z.coerce.number().int().min(0).max(100_000).default(0),
});
export const ListaClientes = salida({ clientes: z.array(Cliente), total: z.int() });
/** Prueba de la autorización de datos (Ley 1581): qué texto, cuándo y por dónde. */
export const Consentimiento = salida({
  id: Id,
  tipo: z.enum(['datos_personales', 'politica_reserva']),
  versionTexto: z.string(),
  canal: z.enum(['presencial', 'en_linea']),
  aceptadoEn: z.string(),
});
export const ListaConsentimientos = salida({ consentimientos: z.array(Consentimiento) });
export const RegistrarConsentimiento = entrada({
  tipo: z.enum(['datos_personales', 'politica_reserva']),
  versionTexto: z.string().min(1).max(30),
});

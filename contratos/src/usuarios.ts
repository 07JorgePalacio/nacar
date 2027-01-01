import { z } from 'zod';
import { Correo, Id, Nombre, entrada, salida } from './comun.ts';

export const Rol = z.enum(['duena', 'recepcion', 'profesional']);
export type Rol = z.infer<typeof Rol>;

/** Lo que puede hacer cada rol. Back y front leen la misma tabla. */
export const PERMISOS = {
  configurar: ['duena'],
  gestionar_usuarios: ['duena'],
  ver_toda_la_agenda: ['duena', 'recepcion'],
  gestionar_citas: ['duena', 'recepcion', 'profesional'],
  forzar_avisos: ['duena', 'recepcion'],
  abrir_sede_cerrada: ['duena'],
  reabrir_cita: ['duena'],
  gestionar_clientes: ['duena', 'recepcion', 'profesional'],
  registrar_pagos: ['duena', 'recepcion'],
  anular_pagos: ['duena'],
} as const satisfies Record<string, readonly Rol[]>;
export type Permiso = keyof typeof PERMISOS;
export const puede = (rol: Rol, permiso: Permiso): boolean => (PERMISOS[permiso] as readonly Rol[]).includes(rol);

const Clave = z.string().min(10, 'Usa al menos 10 caracteres').max(200);

export const IniciarSesion = entrada({ correo: Correo, clave: z.string().min(1).max(200) });
export const Usuario = salida({
  id: Id,
  nombre: z.string(),
  correo: z.string(),
  rol: Rol,
  profesionalId: Id.nullable(),
  activo: z.boolean(),
});
export type Usuario = z.infer<typeof Usuario>;
export const SesionActual = salida({
  usuario: Usuario,
  empresa: salida({ id: Id, nombre: z.string(), slug: z.string() }),
  modoPrueba: z.boolean(),
});
export type SesionActual = z.infer<typeof SesionActual>;

export const CrearUsuario = entrada({
  nombre: Nombre,
  correo: Correo,
  clave: Clave,
  rol: Rol,
  profesionalId: Id.nullable().default(null),
});
export const EditarUsuario = entrada({
  nombre: Nombre.optional(),
  rol: Rol.optional(),
  profesionalId: Id.nullable().optional(),
  activo: z.boolean().optional(),
  clave: Clave.optional(),
});
export const ListaUsuarios = salida({ usuarios: z.array(Usuario) });

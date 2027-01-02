import type { Rol } from '@nacar/contratos';

export type UsuarioGuardado = {
  id: string;
  empresaId: string;
  nombre: string;
  correo: string;
  claveHash: string;
  rol: Rol;
  profesionalId: string | null;
  activo: boolean;
  intentosFallidos: number;
  bloqueadoHasta: Date | null;
};
export type SesionGuardada = { usuario: UsuarioGuardado; empresa: { id: string; nombre: string; slug: string } };

export type NuevoUsuario = {
  nombre: string;
  correo: string;
  claveHash: string;
  rol: Rol;
  profesionalId: string | null;
};
export type CambiosUsuario = {
  nombre?: string;
  claveHash?: string;
  rol?: Rol;
  profesionalId?: string | null;
  activo?: boolean;
};

export interface RepoUsuarios {
  listar(empresaId: string): Promise<UsuarioGuardado[]>;
  porId(empresaId: string, id: string): Promise<UsuarioGuardado | null>;
  porCorreo(correo: string): Promise<UsuarioGuardado | null>;
  insertar(empresaId: string, datos: NuevoUsuario): Promise<string>;
  actualizar(empresaId: string, id: string, cambios: CambiosUsuario): Promise<boolean>;
  /** Suma el fallo en la base, para que dos intentos simultáneos cuenten como dos. */
  registrarFallo(id: string, limite: number, bloquearHasta: Date): Promise<void>;
  limpiarFallos(id: string): Promise<void>;
  crearSesion(tokenHash: string, usuarioId: string, expiraEn: Date): Promise<void>;
  sesion(tokenHash: string, ahora: Date): Promise<SesionGuardada | null>;
  borrarSesion(tokenHash: string): Promise<void>;
  borrarSesionesDeUsuario(usuarioId: string): Promise<void>;
}

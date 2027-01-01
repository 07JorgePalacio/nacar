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

export interface RepoUsuarios {
  porCorreo(correo: string): Promise<UsuarioGuardado | null>;
  /** Suma el fallo en la base, para que dos intentos simultáneos cuenten como dos. */
  registrarFallo(id: string, limite: number, bloquearHasta: Date): Promise<void>;
  limpiarFallos(id: string): Promise<void>;
  crearSesion(tokenHash: string, usuarioId: string, expiraEn: Date): Promise<void>;
  sesion(tokenHash: string, ahora: Date): Promise<SesionGuardada | null>;
  borrarSesion(tokenHash: string): Promise<void>;
}

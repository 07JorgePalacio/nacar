import type { SesionActual, Usuario } from '@nacar/contratos';
import { ErrorNegocio } from '../dominio/errores.ts';
import { sumarMinutos } from '../dominio/tiempo.ts';
import type { Contexto, Deps } from './puertos/index.ts';
import type { SesionGuardada, UsuarioGuardado } from './puertos/usuarios.ts';

const MAX_FALLOS = 5;
const MINUTOS_BLOQUEO = 15;
const credencialesInvalidas = () =>
  new ErrorNegocio('CREDENCIALES_INVALIDAS', 'El correo o la contraseña no coinciden.');

export const aUsuario = (u: UsuarioGuardado): Usuario => ({
  id: u.id,
  nombre: u.nombre,
  correo: u.correo,
  rol: u.rol,
  profesionalId: u.profesionalId,
  activo: u.activo,
});

export const crearCasosSesion = ({ bd, reloj, seguridad, ajustes }: Deps) => {
  let hashSenuelo: Promise<string> | undefined;
  const aSesion = (s: SesionGuardada): SesionActual => ({
    usuario: aUsuario(s.usuario),
    empresa: s.empresa,
    modoPrueba: ajustes.modoPrueba,
  });
  return {
    async iniciar(correo: string, clave: string) {
      const ahora = reloj.ahora();
      const usuario = await bd.repos.usuarios.porCorreo(correo);
      // ! Se verifica siempre una clave: así el tiempo de respuesta no revela qué correos existen.
      hashSenuelo ??= seguridad.cifrarClave('senuelo-sin-uso');
      const coincide = await seguridad.verificarClave(clave, usuario?.claveHash ?? (await hashSenuelo));
      const bloqueado = (usuario?.bloqueadoHasta ?? ahora) > ahora;
      if (!usuario || !usuario.activo || bloqueado) throw credencialesInvalidas();
      if (!coincide) {
        await bd.transaccion((r) =>
          r.usuarios.registrarFallo(usuario.id, MAX_FALLOS, sumarMinutos(ahora, MINUTOS_BLOQUEO)),
        );
        throw credencialesInvalidas();
      }
      const { token, hash } = seguridad.crearToken();
      const expiraEn = sumarMinutos(ahora, ajustes.duracionSesionMin);
      await bd.transaccion(async (r) => {
        await r.usuarios.limpiarFallos(usuario.id);
        await r.usuarios.crearSesion(hash, usuario.id, expiraEn);
      });
      const sesion = await bd.repos.usuarios.sesion(hash, ahora);
      if (!sesion) throw credencialesInvalidas();
      return { token, expiraEn, sesion: aSesion(sesion) };
    },
    /** Resuelve la cookie. `null` si falta, venció o la persona fue desactivada. */
    async resolver(token: string | undefined, correlacionId: string | null) {
      if (!token) return null;
      const s = await bd.repos.usuarios.sesion(seguridad.hashToken(token), reloj.ahora());
      if (!s) return null;
      const contexto: Contexto = {
        empresaId: s.usuario.empresaId,
        usuarioId: s.usuario.id,
        rol: s.usuario.rol,
        profesionalId: s.usuario.profesionalId,
        correlacionId,
      };
      return { contexto, sesion: aSesion(s) };
    },
    async cerrar(token: string | undefined) {
      if (token) await bd.transaccion((r) => r.usuarios.borrarSesion(seguridad.hashToken(token)));
    },
  };
};

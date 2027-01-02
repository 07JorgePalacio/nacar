import type { CrearUsuario, EditarUsuario, Usuario } from '@nacar/contratos';
import type { z } from 'zod';
import { ErrorNegocio, noEncontrado } from '../dominio/errores.ts';
import { exigir } from './permisos.ts';
import type { Contexto, Deps, Repositorios } from './puertos/index.ts';
import { aUsuario } from './sesion.ts';

const buscar = async (repos: Repositorios, empresaId: string, id: string) => {
  const usuario = await repos.usuarios.porId(empresaId, id);
  if (!usuario) throw noEncontrado('el usuario');
  return usuario;
};

const validarProfesional = async (repos: Repositorios, empresaId: string, profesionalId: string) => {
  const recurso = await repos.recursos.porId(empresaId, profesionalId);
  if (!recurso || recurso.tipo !== 'profesional' || !recurso.activo)
    throw new ErrorNegocio('REFERENCIA_INVALIDA', 'El profesional indicado no existe o está inactivo.');
};

export const crearCasosUsuarios = ({ bd, seguridad }: Deps) => ({
  async listar(ctx: Contexto): Promise<Usuario[]> {
    exigir(ctx, 'gestionar_usuarios');
    return (await bd.repos.usuarios.listar(ctx.empresaId)).map(aUsuario);
  },

  async crear(ctx: Contexto, datos: z.output<typeof CrearUsuario>): Promise<Usuario> {
    exigir(ctx, 'gestionar_usuarios');
    if (datos.rol === 'profesional' && !datos.profesionalId)
      throw new ErrorNegocio('REGLA_NEGOCIO', 'Un usuario profesional debe tener un recurso profesional asignado.');
    const claveHash = await seguridad.cifrarClave(datos.clave);
    return bd.transaccion(async (repos) => {
      if (datos.profesionalId) await validarProfesional(repos, ctx.empresaId, datos.profesionalId);
      const id = await repos.usuarios.insertar(ctx.empresaId, {
        nombre: datos.nombre,
        correo: datos.correo.toLowerCase(),
        claveHash,
        rol: datos.rol,
        profesionalId: datos.profesionalId,
      });
      return aUsuario(await buscar(repos, ctx.empresaId, id));
    });
  },

  async editar(ctx: Contexto, id: string, cambios: z.output<typeof EditarUsuario>): Promise<Usuario> {
    exigir(ctx, 'gestionar_usuarios');
    const claveHash = cambios.clave !== undefined ? await seguridad.cifrarClave(cambios.clave) : undefined;
    return bd.transaccion(async (repos) => {
      const actual = await buscar(repos, ctx.empresaId, id);
      const rolFinal = cambios.rol ?? actual.rol;
      const profesionalFinal = cambios.profesionalId !== undefined ? cambios.profesionalId : actual.profesionalId;

      if (id === ctx.usuarioId) {
        if (cambios.activo === false)
          throw new ErrorNegocio('REGLA_NEGOCIO', 'No puedes desactivar tu propio usuario.');
        if (cambios.rol !== undefined && cambios.rol !== actual.rol)
          throw new ErrorNegocio('REGLA_NEGOCIO', 'No puedes cambiar tu propio rol.');
      }
      if (rolFinal === 'profesional' && !profesionalFinal)
        throw new ErrorNegocio('REGLA_NEGOCIO', 'Un usuario profesional debe tener un recurso profesional asignado.');
      if (
        profesionalFinal &&
        (cambios.profesionalId !== undefined || (cambios.rol === 'profesional' && actual.rol !== 'profesional'))
      )
        await validarProfesional(repos, ctx.empresaId, profesionalFinal);

      await repos.usuarios.actualizar(ctx.empresaId, id, {
        nombre: cambios.nombre,
        rol: cambios.rol,
        profesionalId: cambios.profesionalId,
        activo: cambios.activo,
        claveHash,
      });
      if (claveHash !== undefined) await repos.usuarios.limpiarFallos(id);
      if (
        claveHash !== undefined ||
        (cambios.rol !== undefined && cambios.rol !== actual.rol) ||
        cambios.activo === false
      )
        await repos.usuarios.borrarSesionesDeUsuario(id);
      return aUsuario(await buscar(repos, ctx.empresaId, id));
    });
  },
});

import type { CrearServicio, EditarServicio, Servicio } from '@nacar/contratos';
import type { z } from 'zod';
import { cambiosPendientes, noEncontrado } from '../dominio/errores.ts';
import { exigir } from './permisos.ts';
import type { Contexto, Deps, Repositorios } from './puertos/index.ts';

const buscar = async (repos: Repositorios, empresaId: string, id: string): Promise<Servicio> => {
  const servicio = await repos.servicios.porId(empresaId, id);
  if (!servicio) throw noEncontrado('el servicio');
  return servicio;
};

export const crearCasosServicios = ({ bd }: Deps) => ({
  listar: (ctx: Contexto): Promise<Servicio[]> => bd.repos.servicios.listar(ctx.empresaId),
  obtener: (ctx: Contexto, id: string): Promise<Servicio> => buscar(bd.repos, ctx.empresaId, id),

  async crear(ctx: Contexto, datos: z.output<typeof CrearServicio>): Promise<Servicio> {
    exigir(ctx, 'configurar');
    return bd.transaccion(async (repos) =>
      buscar(repos, ctx.empresaId, await repos.servicios.insertar(ctx.empresaId, datos)),
    );
  },

  async editar(ctx: Contexto, id: string, { version, ...cambios }: z.output<typeof EditarServicio>): Promise<Servicio> {
    exigir(ctx, 'configurar');
    return bd.transaccion(async (repos) => {
      await buscar(repos, ctx.empresaId, id);
      if (!(await repos.servicios.actualizar(ctx.empresaId, id, version, cambios))) throw cambiosPendientes();
      return buscar(repos, ctx.empresaId, id);
    });
  },
});

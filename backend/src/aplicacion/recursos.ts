import type { AsignarServicios, CrearRecurso, EditarRecurso, HorarioSemanal, Recurso } from '@nacar/contratos';
import type { z } from 'zod';
import { ErrorNegocio, cambiosPendientes, noEncontrado } from '../dominio/errores.ts';
import { exigir } from './permisos.ts';
import type { Contexto, Deps, Repositorios } from './puertos/index.ts';

const buscar = async (repos: Repositorios, empresaId: string, id: string): Promise<Recurso> => {
  const recurso = await repos.recursos.porId(empresaId, id);
  if (!recurso) throw noEncontrado('el recurso');
  return recurso;
};

export const crearCasosRecursos = ({ bd, reloj }: Deps) => ({
  listar: (ctx: Contexto): Promise<Recurso[]> => bd.repos.recursos.listar(ctx.empresaId),
  obtener: (ctx: Contexto, id: string): Promise<Recurso> => buscar(bd.repos, ctx.empresaId, id),

  async crear(ctx: Contexto, datos: z.output<typeof CrearRecurso>): Promise<Recurso> {
    exigir(ctx, 'configurar');
    return bd.transaccion(async (repos) => {
      if (!(await repos.sedes.porId(ctx.empresaId, datos.sedeId)))
        throw new ErrorNegocio('REFERENCIA_INVALIDA', 'La sede indicada no existe.');
      return buscar(repos, ctx.empresaId, await repos.recursos.insertar(ctx.empresaId, datos));
    });
  },

  async editar(ctx: Contexto, id: string, { version, ...cambios }: z.output<typeof EditarRecurso>): Promise<Recurso> {
    exigir(ctx, 'configurar');
    return bd.transaccion(async (repos) => {
      const actual = await buscar(repos, ctx.empresaId, id);
      if (cambios.activo === false && actual.activo) {
        const citas = await repos.recursos.citasFuturas(id, reloj.ahora());
        if (citas > 0)
          throw new ErrorNegocio('REGLA_NEGOCIO', 'El recurso tiene citas futuras activas.', { detalle: { citas } });
      }
      if (!(await repos.recursos.actualizar(ctx.empresaId, id, version, cambios))) throw cambiosPendientes();
      return buscar(repos, ctx.empresaId, id);
    });
  },

  async asignarServicios(
    ctx: Contexto,
    id: string,
    { servicios }: z.output<typeof AsignarServicios>,
  ): Promise<Recurso> {
    exigir(ctx, 'configurar');
    const ids = servicios.map((s) => s.servicioId);
    if (new Set(ids).size !== ids.length)
      throw new ErrorNegocio('REGLA_NEGOCIO', 'Hay servicios repetidos en la lista.');
    return bd.transaccion(async (repos) => {
      const recurso = await buscar(repos, ctx.empresaId, id);
      if (recurso.tipo !== 'profesional')
        throw new ErrorNegocio('REGLA_NEGOCIO', 'Solo las profesionales pueden tener servicios asignados.');
      if (ids.length > 0) {
        const propios = new Set((await repos.servicios.listar(ctx.empresaId)).map((s) => s.id));
        if (ids.some((servicioId) => !propios.has(servicioId)))
          throw new ErrorNegocio('REFERENCIA_INVALIDA', 'Uno de los servicios indicados no existe.');
      }
      await repos.recursos.asignarServicios(ctx.empresaId, id, servicios);
      return buscar(repos, ctx.empresaId, id);
    });
  },

  async leerHorario(ctx: Contexto, id: string): Promise<HorarioSemanal> {
    const recurso = await buscar(bd.repos, ctx.empresaId, id);
    return { turnos: await bd.repos.recursos.leerHorario(recurso.sedeId, id) };
  },

  async guardarHorario(
    ctx: Contexto,
    id: string,
    { turnos }: z.output<typeof HorarioSemanal>,
  ): Promise<HorarioSemanal> {
    exigir(ctx, 'configurar');
    return bd.transaccion(async (repos) => {
      const recurso = await buscar(repos, ctx.empresaId, id);
      await repos.recursos.guardarHorario(recurso.sedeId, id, turnos);
      return { turnos: await repos.recursos.leerHorario(recurso.sedeId, id) };
    });
  },
});

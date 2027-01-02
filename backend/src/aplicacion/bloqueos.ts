import type { Bloqueo, ConsultaBloqueos, CrearBloqueo } from '@nacar/contratos';
import { MAX_DIAS_CONSULTA, puede } from '@nacar/contratos';
import type { z } from 'zod';
import { ErrorNegocio, noEncontrado } from '../dominio/errores.ts';
import { aInstante, rangoFechas } from '../dominio/tiempo.ts';
import { limpiarVencidas } from './agendar.ts';
import { exigir } from './permisos.ts';
import type { Contexto, Deps } from './puertos/index.ts';

export const crearCasosBloqueos = (deps: Deps) => {
  const { bd, reloj, eventos } = deps;

  return {
    async listar(ctx: Contexto, q: z.output<typeof ConsultaBloqueos>): Promise<Bloqueo[]> {
      rangoFechas(q.desde, q.hasta, MAX_DIAS_CONSULTA);
      const sede = await bd.repos.sedes.porId(ctx.empresaId, q.sedeId);
      if (!sede) throw noEncontrado('la sede');
      const propia = !puede(ctx.rol, 'ver_toda_la_agenda');
      if (propia && !ctx.profesionalId) return [];
      return bd.repos.bloqueos.listar({
        empresaId: ctx.empresaId,
        sedeId: q.sedeId,
        desde: aInstante(q.desde, '00:00', sede.zonaHoraria),
        hasta: aInstante(q.hasta, '24:00', sede.zonaHoraria),
        recursoId: propia ? ctx.profesionalId! : undefined,
      });
    },

    async crear(ctx: Contexto, d: z.output<typeof CrearBloqueo>): Promise<Bloqueo> {
      exigir(ctx, 'gestionar_citas');
      if (!puede(ctx.rol, 'ver_toda_la_agenda') && d.recursoId !== ctx.profesionalId)
        throw new ErrorNegocio('SIN_PERMISO', 'Solo puedes bloquear tu propia agenda.');
      await limpiarVencidas(deps, ctx.empresaId);
      const bloqueo = await bd.transaccion(async (repos) => {
        const recurso = await repos.recursos.porId(ctx.empresaId, d.recursoId);
        if (!recurso || !recurso.activo)
          throw new ErrorNegocio('REFERENCIA_INVALIDA', 'El recurso no existe o está inactivo.');
        const sede = await repos.sedes.porId(ctx.empresaId, recurso.sedeId);
        if (!sede) throw new ErrorNegocio('REFERENCIA_INVALIDA', 'La sede del recurso no existe.');
        const desde = aInstante(d.fecha, d.desde, sede.zonaHoraria);
        const hasta = aInstante(d.fecha, d.hasta, sede.zonaHoraria);
        if (hasta <= desde)
          throw new ErrorNegocio('REGLA_NEGOCIO', 'Ese tramo no existe ese día por el cambio de hora.');
        return repos.bloqueos.insertar({
          empresaId: ctx.empresaId,
          sedeId: recurso.sedeId,
          recursoId: recurso.id,
          desde,
          hasta,
          motivo: d.motivo,
          creadoPor: ctx.usuarioId,
        });
      });
      eventos.publicar({
        empresaId: ctx.empresaId,
        tipo: 'bloqueo.creado',
        entidadId: bloqueo.id,
        datos: bloqueo,
        ubicacionAnterior: null,
        correlacionId: ctx.correlacionId,
        ocurridoEn: reloj.ahora().toISOString(),
      });
      return bloqueo;
    },

    async eliminar(ctx: Contexto, id: string): Promise<void> {
      exigir(ctx, 'gestionar_citas');
      const bloqueo = await bd.transaccion(async (repos) => {
        const actual = await repos.bloqueos.porId(ctx.empresaId, id);
        const visible = actual && (puede(ctx.rol, 'ver_toda_la_agenda') || actual.recursoId === ctx.profesionalId);
        if (!visible) throw noEncontrado('el bloqueo');
        await repos.bloqueos.eliminar(ctx.empresaId, id);
        return actual;
      });
      eventos.publicar({
        empresaId: ctx.empresaId,
        tipo: 'bloqueo.eliminado',
        entidadId: bloqueo.id,
        datos: bloqueo,
        ubicacionAnterior: {
          sedeId: bloqueo.sedeId,
          recursoIds: [bloqueo.recursoId],
          desde: bloqueo.desde,
          hasta: bloqueo.hasta,
        },
        correlacionId: ctx.correlacionId,
        ocurridoEn: reloj.ahora().toISOString(),
      });
    },
  };
};

import type { AnularPago, Pago, RegistrarPago } from '@nacar/contratos';
import { ESTADOS_LIBRES } from '@nacar/contratos';
import type { z } from 'zod';
import { ErrorNegocio, noEncontrado } from '../dominio/errores.ts';
import { avisarCambio, limpiarVencidas } from './agendar.ts';
import { sincronizarAvisos } from './avisos.ts';
import { exigirVisible } from './citas.ts';
import { exigir } from './permisos.ts';
import type { Contexto, Deps } from './puertos/index.ts';

export const crearCasosPagos = (deps: Deps) => {
  const { bd, reloj } = deps;

  return {
    async listar(ctx: Contexto, citaId: string): Promise<Pago[]> {
      exigirVisible(ctx, await bd.repos.citas.porId(ctx.empresaId, citaId));
      return bd.repos.pagos.listar(ctx.empresaId, citaId);
    },

    async registrar(ctx: Contexto, citaId: string, d: z.output<typeof RegistrarPago>): Promise<Pago> {
      exigir(ctx, 'registrar_pagos');
      await limpiarVencidas(deps, ctx.empresaId);
      const ahora = reloj.ahora();
      const { pago, cita } = await bd.transaccion(async (repos) => {
        const visible = exigirVisible(ctx, await repos.citas.porId(ctx.empresaId, citaId));
        const antes = await repos.citas.tomar(ctx.empresaId, citaId, visible.version);
        if (ESTADOS_LIBRES.includes(antes.estado))
          throw new ErrorNegocio('CITA_CERRADA', `No se pueden registrar pagos en una cita "${antes.estado}".`);
        const saldoCop = Math.max(0, antes.precioTotalCop - antes.pagadoCop);
        if (d.montoCop > saldoCop)
          throw new ErrorNegocio('REGLA_NEGOCIO', 'El pago supera el saldo pendiente de la cita.', {
            detalle: { saldoCop },
          });
        const pago = await repos.pagos.insertar({
          empresaId: ctx.empresaId,
          citaId,
          montoCop: d.montoCop,
          medio: d.medio,
          nota: d.nota,
          creadoPor: ctx.usuarioId,
          creadoEn: ahora,
        });
        const cubreAnticipo =
          antes.estado === 'pendiente_anticipo' && antes.pagadoCop + d.montoCop >= antes.anticipoCop;
        if (cubreAnticipo) await repos.citas.actualizar(citaId, { estado: 'reservada', anticipoVenceEn: null });
        const despues = (await repos.citas.porId(ctx.empresaId, citaId))!;
        await repos.citas.anotar({
          citaId,
          usuarioId: ctx.usuarioId,
          accion: 'pago',
          deEstado: antes.estado,
          aEstado: despues.estado,
          detalle: { montoCop: d.montoCop, medio: d.medio },
          ocurridoEn: ahora,
        });
        if (cubreAnticipo) await sincronizarAvisos(repos, despues, ahora, 'creada');
        return { pago, cita: despues };
      });
      avisarCambio(deps, 'cita.actualizada', cita, { correlacionId: ctx.correlacionId });
      return pago;
    },

    async anular(ctx: Contexto, id: string, d: z.output<typeof AnularPago>): Promise<Pago> {
      exigir(ctx, 'anular_pagos');
      const ahora = reloj.ahora();
      const { pago, cita } = await bd.transaccion(async (repos) => {
        const actual = await repos.pagos.porId(ctx.empresaId, id);
        if (!actual) throw noEncontrado('el pago');
        if (actual.anulado) throw new ErrorNegocio('REGLA_NEGOCIO', 'Este pago ya fue anulado.');
        const visible = exigirVisible(ctx, await repos.citas.porId(ctx.empresaId, actual.citaId));
        const antes = await repos.citas.tomar(ctx.empresaId, actual.citaId, visible.version);
        const anulado = await repos.pagos.anular(ctx.empresaId, id, d.motivo);
        if (!anulado) throw new ErrorNegocio('REGLA_NEGOCIO', 'Este pago ya fue anulado.');
        const despues = (await repos.citas.porId(ctx.empresaId, actual.citaId))!;
        await repos.citas.anotar({
          citaId: actual.citaId,
          usuarioId: ctx.usuarioId,
          accion: 'pago_anulado',
          deEstado: antes.estado,
          aEstado: despues.estado,
          motivo: d.motivo,
          detalle: { montoCop: actual.montoCop, medio: actual.medio },
          ocurridoEn: ahora,
        });
        return { pago: anulado, cita: despues };
      });
      avisarCambio(deps, 'cita.actualizada', cita, { correlacionId: ctx.correlacionId });
      return pago;
    },
  };
};

import type {
  CancelarCita,
  CambiarEstado,
  Cita,
  ConsultaCitas,
  CrearCita,
  EditarCita,
  HistorialCita,
  ReabrirCita,
  RestaurarCita,
  ValidarHorario,
  VistaPrevia,
} from '@nacar/contratos';
import { MAX_DIAS_CONSULTA, puede } from '@nacar/contratos';
import type { z } from 'zod';
import type { Plan } from '../dominio/disponibilidad.ts';
import { ErrorNegocio, noEncontrado } from '../dominio/errores.ts';
import {
  esMovible,
  tipoCancelacion,
  validarCancelacion,
  validarReapertura,
  validarRestauracion,
  validarTransicion,
} from '../dominio/estados.ts';
import { aInstante, aLocal, rangoFechas } from '../dominio/tiempo.ts';
import type { Pedido } from '../dominio/tipos.ts';
import {
  aCita,
  asignados,
  avisarCambio,
  aVistaPrevia,
  cargarMotor,
  conflictoDeCliente,
  exigirSinConflictos,
  guardarCita,
  limpiarVencidas,
} from './agendar.ts';
import { sincronizarAvisos } from './avisos.ts';
import { exigir } from './permisos.ts';
import type { CambiosCita, CitaGuardada } from './puertos/citas.ts';
import type { Contexto, Deps, Repositorios } from './puertos/index.ts';

type Entrada<T extends z.ZodType> = z.output<T>;

/** La profesional solo trabaja sobre su agenda: sin elección, el servicio queda a su nombre. */
export const pedidosPropios = (ctx: Contexto, pedidos: Pedido[]): Pedido[] => {
  if (puede(ctx.rol, 'ver_toda_la_agenda')) return pedidos;
  return pedidos.map((p) => {
    if (!ctx.profesionalId || (p.profesionalId !== null && p.profesionalId !== ctx.profesionalId))
      throw new ErrorNegocio('SIN_PERMISO', 'Solo puedes agendar en tu propia agenda.');
    return { ...p, profesionalId: ctx.profesionalId };
  });
};
/** Una cita ajena responde igual que una que no existe. */
export const exigirVisible = (ctx: Contexto, cita: CitaGuardada | null): CitaGuardada => {
  const visible =
    cita && (puede(ctx.rol, 'ver_toda_la_agenda') || cita.servicios.some((s) => s.profesionalId === ctx.profesionalId));
  if (!visible) throw noEncontrado('la cita');
  return cita;
};

export const crearCasosCitas = (deps: Deps) => {
  const { bd, reloj } = deps;

  const planear = async (repos: Repositorios, ctx: Contexto, d: Entrada<typeof ValidarHorario>) => {
    const ahora = reloj.ahora();
    const pedidos = pedidosPropios(ctx, d.servicios);
    const { motor, agenda } = await cargarMotor(repos, {
      empresaId: ctx.empresaId,
      sedeId: d.sedeId,
      desde: d.fecha,
      hasta: d.fecha,
      pedidos,
      excluirCitaId: d.excluirCitaId,
      ahora,
    });
    const plan = motor.planear(pedidos, d.fecha, d.hora, { ahora, enLinea: false });
    if (d.clienteId)
      plan.conflictos.push(
        ...(await conflictoDeCliente(repos, ctx.empresaId, d.clienteId, plan, ahora, d.excluirCitaId)),
      );
    return { plan, agenda, ahora };
  };

  /** Toda modificación: toma la versión, aplica, anota en el historial y avisa al confirmar. */
  const modificar = async (
    ctx: Contexto,
    id: string,
    version: number,
    evento: 'cita.actualizada' | 'cita.cancelada' | 'cita.restaurada',
    aplicar: (repos: Repositorios, cita: CitaGuardada, ahora: Date) => Promise<Anotacion>,
  ): Promise<Cita> => {
    exigir(ctx, 'gestionar_citas');
    const ahora = reloj.ahora();
    const { antes, despues } = await bd.transaccion(async (repos) => {
      exigirVisible(ctx, await repos.citas.porId(ctx.empresaId, id));
      const antes = await repos.citas.tomar(ctx.empresaId, id, version);
      const { avisos, ...anotacion } = await aplicar(repos, antes, ahora);
      const despues = (await repos.citas.porId(ctx.empresaId, id))!;
      await repos.citas.anotar({
        citaId: id,
        usuarioId: ctx.usuarioId,
        deEstado: antes.estado,
        aEstado: despues.estado,
        ocurridoEn: ahora,
        ...anotacion,
      });
      if (avisos) await sincronizarAvisos(repos, despues, ahora, avisos);
      return { antes, despues };
    });
    avisarCambio(deps, evento, despues, { anterior: antes, correlacionId: ctx.correlacionId });
    return aCita(despues);
  };
  type Anotacion = {
    accion: string;
    motivo?: string;
    detalle?: Record<string, unknown>;
    avisos?: 'creada' | 'editada' | 'cancelada';
  };

  const zonaDe = async (repos: Repositorios, ctx: Contexto, sedeId: string) => {
    const sede = await repos.sedes.porId(ctx.empresaId, sedeId);
    if (!sede) throw noEncontrado('la sede');
    return sede;
  };

  return {
    async vistaPrevia(ctx: Contexto, d: Entrada<typeof ValidarHorario>): Promise<VistaPrevia> {
      const { plan } = await planear(bd.repos, ctx, d);
      return aVistaPrevia(ctx, plan);
    },

    async crear(ctx: Contexto, d: Entrada<typeof CrearCita>): Promise<Cita> {
      exigir(ctx, 'gestionar_citas');
      await limpiarVencidas(deps, ctx.empresaId);
      const cita = await bd.transaccion(async (repos) => {
        const { plan, agenda, ahora } = await planear(repos, ctx, { ...d, excluirCitaId: null });
        if (!(await repos.citas.clienteExiste(ctx.empresaId, d.clienteId)))
          throw new ErrorNegocio('REFERENCIA_INVALIDA', 'La clienta no existe o está inactiva.');
        exigirSinConflictos(ctx, plan.conflictos, d.forzar);
        return guardarCita(repos, {
          empresaId: ctx.empresaId,
          sedeId: d.sedeId,
          clienteId: d.clienteId,
          usuarioId: ctx.usuarioId,
          origen: 'interno',
          notas: d.notas,
          plan,
          minutosVenceAnticipo: agenda.reglas.minutosVenceAnticipo,
          ahora,
        });
      });
      avisarCambio(deps, 'cita.creada', cita, { correlacionId: ctx.correlacionId });
      return aCita(cita);
    },

    async listar(ctx: Contexto, q: Entrada<typeof ConsultaCitas>): Promise<Cita[]> {
      rangoFechas(q.desde, q.hasta, MAX_DIAS_CONSULTA);
      const { zonaHoraria } = await zonaDe(bd.repos, ctx, q.sedeId);
      const propia = !puede(ctx.rol, 'ver_toda_la_agenda');
      if (propia && !ctx.profesionalId) return [];
      const citas = await bd.repos.citas.listar({
        empresaId: ctx.empresaId,
        sedeId: q.sedeId,
        desde: aInstante(q.desde, '00:00', zonaHoraria),
        hasta: aInstante(q.hasta, '24:00', zonaHoraria),
        clienteId: q.clienteId,
        profesionalId: propia ? ctx.profesionalId! : q.profesionalId,
        incluirLibres: q.incluirLibres === 'true',
      });
      return citas.map(aCita);
    },

    async obtener(ctx: Contexto, id: string): Promise<Cita> {
      return aCita(exigirVisible(ctx, await bd.repos.citas.porId(ctx.empresaId, id)));
    },

    async editar(ctx: Contexto, id: string, d: Entrada<typeof EditarCita>): Promise<Cita> {
      await limpiarVencidas(deps, ctx.empresaId);
      return modificar(ctx, id, d.version, 'cita.actualizada', async (repos, cita) => {
        const mueve = d.fecha !== undefined || d.servicios !== undefined;
        let cobro = { precioTotalCop: cita.precioTotalCop, anticipoCop: cita.anticipoCop };
        if (mueve) {
          if (!esMovible(cita.estado))
            throw new ErrorNegocio('CITA_CERRADA', `Una cita en estado "${cita.estado}" no se puede mover.`);
          const plan = await planearCambio(repos, ctx, cita, d);
          exigirSinConflictos(ctx, plan.conflictos, d.forzar);
          await repos.citas.mover(id, { ...plan, servicios: asignados(plan) });
          if (d.servicios)
            cobro = {
              precioTotalCop: plan.precioTotalCop,
              // Con el anticipo ya recibido no se vuelve a pedir otro.
              anticipoCop: cita.estado === 'pendiente_anticipo' ? plan.anticipoCop : cita.anticipoCop,
            };
        }
        if (d.precioTotalCop !== undefined) cobro.precioTotalCop = d.precioTotalCop;
        const cambiaCobro = d.servicios !== undefined || d.precioTotalCop !== undefined;
        const ajuste = cambiaCobro ? ajustarCobro(cita, cobro) : {};
        await repos.citas.actualizar(id, { notas: d.notas, ...ajuste });
        const enFirme = ajuste.estado === 'reservada';
        return {
          accion: mueve ? 'movida' : 'editada',
          avisos: enFirme ? 'creada' : mueve ? 'editada' : undefined,
          detalle: {
            campos: Object.keys(d).filter((k) => !['version', 'forzar'].includes(k)),
            desdeAnterior: cita.desde.toISOString(),
          },
        };
      });
    },

    async cambiarEstado(ctx: Contexto, id: string, d: Entrada<typeof CambiarEstado>): Promise<Cita> {
      return modificar(ctx, id, d.version, 'cita.actualizada', async (repos, cita) => {
        validarTransicion(cita.estado, d.estado);
        await repos.citas.actualizar(id, {
          estado: d.estado,
          ...(cita.estado === 'pendiente_anticipo' ? { anticipoVenceEn: null } : {}),
        });
        if (d.estado === 'no_asistio') await repos.citas.liberar(id);
        // La confirmación sale cuando la hora queda en firme.
        return { accion: 'estado', avisos: cita.estado === 'pendiente_anticipo' ? 'creada' : 'editada' };
      });
    },

    async cancelar(ctx: Contexto, id: string, d: Entrada<typeof CancelarCita>): Promise<Cita> {
      return modificar(ctx, id, d.version, 'cita.cancelada', async (repos, cita, ahora) => {
        const { horasLimiteCambio } = await zonaDe(repos, ctx, cita.sedeId);
        await cancelarCita(repos, cita, { ...d, ahora, horasLimite: horasLimiteCambio });
        return { accion: 'cancelada', motivo: d.motivo, avisos: 'cancelada' };
      });
    },

    /** Única forma de revivir una cita. Vuelve a comprobar la agenda completa. */
    async restaurar(ctx: Contexto, id: string, d: Entrada<typeof RestaurarCita>): Promise<Cita> {
      await limpiarVencidas(deps, ctx.empresaId);
      return modificar(ctx, id, d.version, 'cita.restaurada', async (repos, cita, ahora) => {
        validarRestauracion(cita.estado);
        const { zonaHoraria } = await zonaDe(repos, ctx, cita.sedeId);
        const { fecha } = aLocal(cita.desde, zonaHoraria);
        const { motor } = await cargarMotor(repos, {
          empresaId: ctx.empresaId,
          sedeId: cita.sedeId,
          desde: fecha,
          hasta: fecha,
          pedidos: pedidosDe(cita),
          excluirCitaId: id,
          ahora,
        });
        const conflictos = [
          ...motor.revisar(cita, { ahora, enLinea: false }),
          ...(await conflictoDeCliente(repos, ctx.empresaId, cita.cliente.id, cita, ahora, id)),
        ];
        exigirSinConflictos(ctx, conflictos, d.forzar);
        await repos.citas.ocupar(cita);
        const debeAnticipo = cita.anticipoCop > 0 && cita.pagadoCop < cita.anticipoCop;
        await repos.citas.actualizar(id, {
          estado: debeAnticipo ? 'pendiente_anticipo' : 'reservada',
          tipoCancelacion: null,
          motivoCancelacion: null,
          anticipoVenceEn: null,
        });
        return { accion: 'restaurada', avisos: 'editada' };
      });
    },

    async reabrir(ctx: Contexto, id: string, d: Entrada<typeof ReabrirCita>): Promise<Cita> {
      exigir(ctx, 'reabrir_cita');
      return modificar(ctx, id, d.version, 'cita.actualizada', async (repos, cita) => {
        validarReapertura(cita.estado);
        await repos.citas.actualizar(id, { estado: 'reservada' });
        return { accion: 'reabierta', motivo: d.motivo };
      });
    },

    async historial(ctx: Contexto, id: string): Promise<z.input<typeof HistorialCita>> {
      exigirVisible(ctx, await bd.repos.citas.porId(ctx.empresaId, id));
      const movimientos = await bd.repos.citas.historial(id);
      return {
        movimientos: movimientos.map((m) => ({
          id: m.id,
          accion: m.accion,
          deEstado: m.deEstado,
          aEstado: m.aEstado,
          motivo: m.motivo ?? null,
          usuario: m.usuario,
          ocurridoEn: m.ocurridoEn.toISOString(),
        })),
      };
    },

    limpiarVencidas: () => limpiarVencidas(deps),
  };

  async function planearCambio(
    repos: Repositorios,
    ctx: Contexto,
    cita: CitaGuardada,
    d: Entrada<typeof EditarCita>,
  ): Promise<Plan> {
    const { zonaHoraria } = await zonaDe(repos, ctx, cita.sedeId);
    const actual = aLocal(cita.desde, zonaHoraria);
    const { plan } = await planear(repos, ctx, {
      sedeId: cita.sedeId,
      fecha: d.fecha ?? actual.fecha,
      hora: d.hora ?? actual.hora,
      clienteId: cita.cliente.id,
      servicios: d.servicios ?? pedidosDe(cita),
      excluirCitaId: cita.id,
    });
    return d.servicios ? sinPasado(plan, cita) : sinPasado(conservar(plan, cita), cita);
  }
};

export const pedidosDe = (cita: CitaGuardada): Pedido[] =>
  cita.servicios.map((s) => ({ servicioId: s.servicioId, profesionalId: s.profesionalId, recursoIds: [] }));

/** El precio nunca baja de lo pagado ni el anticipo supera el precio. Con el anticipo cubierto, la cita queda en firme. */
const ajustarCobro = (cita: CitaGuardada, nuevo: { precioTotalCop: number; anticipoCop: number }): CambiosCita => {
  if (nuevo.precioTotalCop < cita.pagadoCop)
    throw new ErrorNegocio('REGLA_NEGOCIO', 'El precio no puede ser menor que lo ya pagado. Anula primero el pago.');
  const anticipoCop = Math.min(nuevo.anticipoCop, nuevo.precioTotalCop);
  const enFirme = cita.estado === 'pendiente_anticipo' && cita.pagadoCop >= anticipoCop;
  return {
    precioTotalCop: nuevo.precioTotalCop,
    anticipoCop,
    ...(enFirme ? { estado: 'reservada', anticipoVenceEn: null } : {}),
  };
};
/** Mover sin cambiar servicios conserva lo pactado: precios y si la clienta pidió a esa persona. */
export const conservar = (plan: Plan, cita: CitaGuardada): Plan => ({
  ...plan,
  servicios: plan.servicios.map((s, i) => ({
    ...s,
    precioCop: cita.servicios[i]!.precioCop,
    profesionalFija: cita.servicios[i]!.profesionalFija,
  })),
});
/** Cambiar servicios de una cita que ya empezó, sin moverla, no es agendar en el pasado. */
const sinPasado = (plan: Plan, cita: CitaGuardada): Plan =>
  plan.desde.getTime() === cita.desde.getTime()
    ? { ...plan, conflictos: plan.conflictos.filter((c) => c.tipo !== 'en_el_pasado') }
    : plan;

/** Cancela una cita ya tomada. La usan citas, series y portal. */
export const cancelarCita = async (
  repos: Repositorios,
  cita: CitaGuardada,
  d: { motivo: string; por: 'cliente' | 'negocio'; ahora: Date; horasLimite: number },
): Promise<void> => {
  validarCancelacion(cita.estado);
  await repos.citas.liberar(cita.id);
  await repos.citas.actualizar(cita.id, {
    estado: 'cancelada',
    tipoCancelacion: tipoCancelacion(d.por, cita.desde, d.ahora, d.horasLimite),
    motivoCancelacion: d.motivo,
    anticipoVenceEn: null,
  });
};

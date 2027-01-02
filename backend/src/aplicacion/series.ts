import type {
  CancelarSerie,
  CrearSerie,
  PrevisualizarSerie,
  SerieCancelada,
  SerieCreada,
  VistaPreviaSerie,
} from '@nacar/contratos';
import { puede } from '@nacar/contratos';
import type { z } from 'zod';
import type { Plan } from '../dominio/disponibilidad.ts';
import { ErrorNegocio, noEncontrado } from '../dominio/errores.ts';
import { esCancelable } from '../dominio/estados.ts';
import { fechasDeSerie } from '../dominio/series.ts';
import {
  aCita,
  avisarCambio,
  aVistaPrevia,
  cargarMotor,
  conflictoDeCliente,
  exigirSinConflictos,
  guardarCita,
  limpiarVencidas,
} from './agendar.ts';
import { sincronizarAvisos } from './avisos.ts';
import { cancelarCita, exigirVisible, pedidosPropios } from './citas.ts';
import { exigir } from './permisos.ts';
import type { CitaGuardada } from './puertos/citas.ts';
import type { Contexto, Deps, Repositorios } from './puertos/index.ts';

type Entrada<T extends z.ZodType> = z.output<T>;
type Salida<T extends z.ZodType> = z.output<T>;

export const crearCasosSeries = (deps: Deps) => {
  const { bd, reloj, seguridad } = deps;

  const planear = async (
    repos: Repositorios,
    ctx: Contexto,
    d: Entrada<typeof PrevisualizarSerie>,
    ahora = reloj.ahora(),
  ) => {
    const pedidos = pedidosPropios(ctx, d.servicios);
    const fechas = fechasDeSerie(d.fecha, d.regla);
    const { motor, agenda } = await cargarMotor(repos, {
      empresaId: ctx.empresaId,
      sedeId: d.sedeId,
      desde: fechas[0]!,
      hasta: fechas.at(-1)!,
      pedidos,
      ahora,
    });
    const planes: { fecha: string; plan: Plan }[] = [];
    for (const fecha of fechas) {
      const plan = motor.planear(pedidos, fecha, d.hora, { ahora, enLinea: false });
      plan.conflictos.push(...(await conflictoDeCliente(repos, ctx.empresaId, d.clienteId, plan, ahora)));
      planes.push({ fecha, plan });
    }
    return { planes, agenda, ahora };
  };

  return {
    async vistaPrevia(ctx: Contexto, d: Entrada<typeof PrevisualizarSerie>): Promise<Salida<typeof VistaPreviaSerie>> {
      exigir(ctx, 'gestionar_citas');
      const { planes } = await planear(bd.repos, ctx, d);
      return {
        solicitadas: planes.length,
        ocurrencias: planes.map(({ fecha, plan }) => {
          const { disponible, forzable, conflictos } = aVistaPrevia(ctx, plan);
          return { fecha, hora: d.hora, disponible, forzable, conflictos };
        }),
        precioPorCitaCop: planes[0]!.plan.precioTotalCop,
      };
    },

    async crear(ctx: Contexto, d: Entrada<typeof CrearSerie>, clave: string): Promise<Salida<typeof SerieCreada>> {
      exigir(ctx, 'gestionar_citas');
      await limpiarVencidas(deps, ctx.empresaId);
      const { respuesta, creadas } = await bd.transaccion(async (repos) => {
        const ahora = reloj.ahora();
        const op = { empresaId: ctx.empresaId, operacion: 'series.crear', clave };
        const huella = seguridad.huella({ usuarioId: ctx.usuarioId, cuerpo: d });
        const previa = await repos.idempotencia.reservar({ ...op, huella, ahora });
        if (previa) return { respuesta: previa.respuesta as Salida<typeof SerieCreada>, creadas: [] as CitaGuardada[] };

        const { planes, agenda } = await planear(repos, ctx, d, ahora);
        if (!(await repos.citas.clienteExiste(ctx.empresaId, d.clienteId)))
          throw new ErrorNegocio('REFERENCIA_INVALIDA', 'La clienta no existe o está inactiva.');

        const fechasSerie = new Set(planes.map((p) => p.fecha));
        const omitidas = [...new Set(d.omitirFechas)].sort();
        for (const fecha of omitidas) {
          if (!fechasSerie.has(fecha))
            throw new ErrorNegocio('REGLA_NEGOCIO', `La fecha ${fecha} no pertenece a esta serie.`);
        }
        const omitir = new Set(omitidas);
        const aCrear = planes.filter((p) => !omitir.has(p.fecha));
        if (aCrear.length === 0)
          throw new ErrorNegocio('REGLA_NEGOCIO', 'No puedes omitir todas las fechas de la serie.');

        const conConflictos = aCrear.filter((p) => p.plan.conflictos.length > 0);
        if (conConflictos.length > 0) {
          const conflictos = conConflictos.flatMap((p) => p.plan.conflictos);
          try {
            exigirSinConflictos(ctx, conflictos, d.forzar);
          } catch (error) {
            if (error instanceof ErrorNegocio && error.codigo === 'CONFLICTOS')
              throw new ErrorNegocio('SERIE_INCOMPLETA', 'Algunas fechas de la serie tienen conflictos.', {
                conflictos,
                forzable: error.extra.forzable,
                detalle: {
                  fechas: conConflictos.map((p) => ({ fecha: p.fecha, hora: d.hora, conflictos: p.plan.conflictos })),
                },
              });
            throw error;
          }
        }

        const serieId = await repos.series.insertar({
          empresaId: ctx.empresaId,
          sedeId: d.sedeId,
          regla: d.regla,
          solicitadas: planes.length,
          omitidas,
          creadaEn: ahora,
        });
        const creadas: CitaGuardada[] = [];
        for (const { plan } of aCrear) {
          creadas.push(
            await guardarCita(repos, {
              empresaId: ctx.empresaId,
              sedeId: d.sedeId,
              clienteId: d.clienteId,
              serieId,
              usuarioId: ctx.usuarioId,
              origen: 'interno',
              notas: d.notas,
              plan,
              minutosVenceAnticipo: agenda.reglas.minutosVenceAnticipo,
              ahora,
            }),
          );
        }
        if (creadas.length !== planes.length - omitidas.length)
          throw new ErrorNegocio('SERIE_INCOMPLETA', 'No se pudieron crear todas las citas de la serie.');

        const respuesta: Salida<typeof SerieCreada> = {
          id: serieId,
          solicitadas: planes.length,
          omitidas,
          citas: creadas.map(aCita),
        };
        await repos.idempotencia.completar(op, respuesta);
        return { respuesta, creadas };
      });
      for (const cita of creadas) avisarCambio(deps, 'cita.creada', cita, { correlacionId: ctx.correlacionId });
      return respuesta;
    },

    async cancelar(
      ctx: Contexto,
      id: string,
      d: Entrada<typeof CancelarSerie>,
    ): Promise<Salida<typeof SerieCancelada>> {
      exigir(ctx, 'gestionar_citas');
      const ahora = reloj.ahora();
      const canceladas = await bd.transaccion(async (repos) => {
        const refLeida = await repos.citas.porId(ctx.empresaId, d.citaId);
        const ref = exigirVisible(ctx, refLeida?.serieId === id ? refLeida : null);

        let objetivos: CitaGuardada[];
        if (d.alcance === 'una') {
          objetivos = [ref];
        } else {
          const propia = !puede(ctx.rol, 'ver_toda_la_agenda');
          const todas = await repos.citas.listar({
            empresaId: ctx.empresaId,
            serieId: id,
            profesionalId: propia ? ctx.profesionalId! : undefined,
            incluirLibres: true,
          });
          const elegidas =
            d.alcance === 'esta_y_siguientes' ? todas.filter((c) => c.id === ref.id || c.desde > ref.desde) : todas;
          objetivos = elegidas.filter((c) => esCancelable(c.estado));
        }

        if (objetivos.length === 0) return [];
        const sede = await repos.sedes.porId(ctx.empresaId, ref.sedeId);
        if (!sede) throw noEncontrado('la sede');

        const resultado: { antes: CitaGuardada; despues: CitaGuardada }[] = [];
        for (const objetivo of objetivos) {
          const antes = await repos.citas.tomar(ctx.empresaId, objetivo.id, objetivo.version);
          await cancelarCita(repos, antes, {
            motivo: d.motivo,
            por: d.por,
            ahora,
            horasLimite: sede.horasLimiteCambio,
          });
          const despues = (await repos.citas.porId(ctx.empresaId, antes.id))!;
          await repos.citas.anotar({
            citaId: antes.id,
            usuarioId: ctx.usuarioId,
            accion: 'cancelada',
            deEstado: antes.estado,
            aEstado: despues.estado,
            motivo: d.motivo,
            detalle: { alcance: d.alcance },
            ocurridoEn: ahora,
          });
          await sincronizarAvisos(repos, despues, ahora, 'cancelada');
          resultado.push({ antes, despues });
        }
        return resultado;
      });
      for (const { antes, despues } of canceladas)
        avisarCambio(deps, 'cita.cancelada', despues, { anterior: antes, correlacionId: ctx.correlacionId });
      return { canceladas: canceladas.map(({ despues }) => despues.id) };
    },
  };
};

import type { Hueco, PedirHuecos, RespuestaHuecos } from '@nacar/contratos';
import { MAX_DIAS_CONSULTA } from '@nacar/contratos';
import type { z } from 'zod';
import type { Motor, Plan } from '../dominio/disponibilidad.ts';
import { aLocal, rangoFechas } from '../dominio/tiempo.ts';
import type { Pedido } from '../dominio/tipos.ts';
import { asignados, cargarMotor } from './agendar.ts';
import { pedidosPropios } from './citas.ts';
import type { Contexto, Deps } from './puertos/index.ts';

const aHueco = (plan: Plan, zona: string): Hueco => ({
  ...aLocal(plan.desde, zona),
  desde: plan.desde.toISOString(),
  hasta: plan.hasta.toISOString(),
  servicios: asignados(plan).map((s) => ({
    servicioId: s.servicioId,
    profesionalId: s.profesionalId,
    desde: s.desde.toISOString(),
    hasta: s.hasta.toISOString(),
  })),
});
/** Horas libres por día. La usan el panel y el portal. */
export const huecosPorDia = (
  motor: Motor,
  pedidos: Pedido[],
  fechas: string[],
  opciones: { ahora: Date; enLinea: boolean },
): RespuestaHuecos => ({
  zonaHoraria: motor.zona,
  dias: fechas.map((fecha) => {
    const huecos = motor.huecos(pedidos, fecha, opciones).map((p) => aHueco(p, motor.zona));
    return { fecha, disponible: huecos.length > 0, huecos };
  }),
});

export const crearCasosDisponibilidad = ({ bd, reloj }: Deps) => ({
  async huecos(ctx: Contexto, d: z.output<typeof PedirHuecos>): Promise<RespuestaHuecos> {
    const ahora = reloj.ahora();
    const fechas = rangoFechas(d.desde, d.hasta, MAX_DIAS_CONSULTA);
    const pedidos = pedidosPropios(ctx, d.servicios);
    const { motor } = await cargarMotor(bd.repos, { ...d, empresaId: ctx.empresaId, pedidos, ahora });
    return huecosPorDia(motor, pedidos, fechas, { ahora, enLinea: false });
  },
});

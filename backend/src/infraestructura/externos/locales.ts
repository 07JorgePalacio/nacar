import { randomUUID } from 'node:crypto';
import type { Evento } from '@nacar/contratos';
import type { Aviso, BusEventos, Notificador, PasarelaPagos, Reloj } from '../../aplicacion/puertos/index.ts';

export const relojReal: Reloj = { ahora: () => new Date() };

export const crearBusLocal = (): BusEventos => {
  const oyentes = new Map<string, Set<(evento: Evento) => void>>();
  return {
    publicar({ empresaId, ...evento }) {
      const completo = { id: randomUUID(), ...evento };
      for (const avisar of oyentes.get(empresaId) ?? []) {
        // ! Un oyente roto no puede tumbar la operación que ya se guardó ni a los demás oyentes.
        try {
          avisar(completo);
        } catch (error) {
          console.error('Falló un oyente de eventos', error);
        }
      }
    },
    suscribir(empresaId, alRecibir) {
      const grupo = oyentes.get(empresaId) ?? new Set();
      oyentes.set(empresaId, grupo.add(alRecibir));
      return () => {
        grupo.delete(alRecibir);
        if (grupo.size === 0) oyentes.delete(empresaId);
      };
    },
  };
};

/** No envía nada: guarda los avisos en memoria para verlos en desarrollo y pruebas. */
export const crearNotificadorFalso = (): Notificador & { enviados: Aviso[] } => {
  const enviados: Aviso[] = [];
  return {
    enviados,
    async enviar(aviso) {
      enviados.push(aviso);
    },
  };
};

/** El negocio confirma el pago a mano; no hay enlace de cobro. */
export const pasarelaManual: PasarelaPagos = {
  crearCobro: async ({ citaId }) => ({ referencia: `manual:${citaId}`, url: null }),
};

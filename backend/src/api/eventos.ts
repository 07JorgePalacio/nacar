import type { Evento } from '@nacar/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { BusEventos } from '../aplicacion/puertos/index.ts';
import { contextoDe } from './sesion.ts';

const LATIDO_MS = 25_000;

/** Tiempo real con Server-Sent Events. El navegador reconecta solo. */
export const rutasEventos =
  (eventos: BusEventos): FastifyPluginAsyncZod =>
  async (app) => {
    const abiertas = new Set<() => void>();
    // `preClose` corre antes de esperar las conexiones abiertas; si no, el servidor no terminaría de cerrar.
    app.addHook('preClose', async () => abiertas.forEach((cerrar) => cerrar()));
    app.get(
      '/eventos',
      { schema: { tags: ['tiempo real'], description: 'Flujo text/event-stream de cambios en la agenda.' } },
      (req, res) => {
        const ctx = contextoDe(req);
        res.hijack();
        res.raw.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-store',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
        });
        res.raw.write(': conectado\n\n');
        // La señal no lleva datos de la cita: cada quien la vuelve a pedir y la API aplica sus permisos.
        const enviar = ({ datos: _datos, ...evento }: Evento) =>
          res.raw.write(`id: ${evento.id}\ndata: ${JSON.stringify(evento)}\n\n`);
        const dejar = eventos.suscribir(ctx.empresaId, enviar);
        const latido = setInterval(() => res.raw.write(': latido\n\n'), LATIDO_MS);
        const cerrar = () => {
          clearInterval(latido);
          dejar();
          abiertas.delete(cerrar);
          res.raw.end();
        };
        abiertas.add(cerrar);
        req.raw.on('close', cerrar);
      },
    );
  };

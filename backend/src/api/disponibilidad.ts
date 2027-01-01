import { PedirHuecos, RespuestaHuecos } from '@nacar/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';
import { contextoDe } from './sesion.ts';

export const rutasDisponibilidad =
  ({ disponibilidad }: Casos): FastifyPluginAsyncZod =>
  async (app) => {
    app.post(
      '/disponibilidad/huecos',
      { schema: { tags: ['disponibilidad'], body: PedirHuecos, response: { 200: RespuestaHuecos } } },
      (req) => disponibilidad.huecos(contextoDe(req), req.body),
    );
  };

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';

export const rutasUsuarios =
  (_casos: Casos): FastifyPluginAsyncZod =>
  async (_app) => {};

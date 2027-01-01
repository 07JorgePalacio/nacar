import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';

export const rutasPublico =
  (_casos: Casos, _cookieSegura: boolean): FastifyPluginAsyncZod =>
  async (_app) => {};

import { Bloqueo, ConsultaBloqueos, CrearBloqueo, ListaBloqueos, ParametroId, Vacio } from '@nacar/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';
import { contextoDe } from './sesion.ts';

export const rutasBloqueos =
  ({ bloqueos }: Casos): FastifyPluginAsyncZod =>
  async (app) => {
    const tags = ['bloqueos'];
    const config = { permiso: 'gestionar_citas' } as const;
    app.get(
      '/bloqueos',
      { schema: { tags, querystring: ConsultaBloqueos, response: { 200: ListaBloqueos } } },
      async (req) => ({ bloqueos: await bloqueos.listar(contextoDe(req), req.query) }),
    );
    app.post(
      '/bloqueos',
      { config, schema: { tags, body: CrearBloqueo, response: { 201: Bloqueo } } },
      async (req, res) => res.code(201).send(await bloqueos.crear(contextoDe(req), req.body)),
    );
    app.delete(
      '/bloqueos/:id',
      { config, schema: { tags, params: ParametroId, response: { 200: Vacio } } },
      async (req) => {
        await bloqueos.eliminar(contextoDe(req), req.params.id);
        return { ok: true as const };
      },
    );
  };

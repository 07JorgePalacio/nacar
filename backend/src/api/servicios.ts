import { CrearServicio, EditarServicio, ListaServicios, ParametroId, Servicio } from '@nacar/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';
import { contextoDe } from './sesion.ts';

export const rutasServicios =
  ({ servicios }: Casos): FastifyPluginAsyncZod =>
  async (app) => {
    const tags = ['servicios'];
    app.get('/servicios', { schema: { tags, response: { 200: ListaServicios } } }, async (req) => ({
      servicios: await servicios.listar(contextoDe(req)),
    }));
    app.get('/servicios/:id', { schema: { tags, params: ParametroId, response: { 200: Servicio } } }, (req) =>
      servicios.obtener(contextoDe(req), req.params.id),
    );
    app.post(
      '/servicios',
      { config: { permiso: 'configurar' }, schema: { tags, body: CrearServicio, response: { 201: Servicio } } },
      async (req, res) => res.code(201).send(await servicios.crear(contextoDe(req), req.body)),
    );
    app.patch(
      '/servicios/:id',
      {
        config: { permiso: 'configurar' },
        schema: { tags, params: ParametroId, body: EditarServicio, response: { 200: Servicio } },
      },
      (req) => servicios.editar(contextoDe(req), req.params.id, req.body),
    );
  };

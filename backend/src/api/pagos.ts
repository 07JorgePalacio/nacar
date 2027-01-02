import { AnularPago, ListaPagos, Pago, ParametroId, RegistrarPago } from '@nacar/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';
import { contextoDe } from './sesion.ts';

export const rutasPagos =
  ({ pagos }: Casos): FastifyPluginAsyncZod =>
  async (app) => {
    const tags = ['pagos'];
    app.get(
      '/citas/:id/pagos',
      { schema: { tags, params: ParametroId, response: { 200: ListaPagos } } },
      async (req) => ({ pagos: await pagos.listar(contextoDe(req), req.params.id) }),
    );
    app.post(
      '/citas/:id/pagos',
      {
        config: { permiso: 'registrar_pagos' },
        schema: { tags, params: ParametroId, body: RegistrarPago, response: { 201: Pago } },
      },
      async (req, res) => res.code(201).send(await pagos.registrar(contextoDe(req), req.params.id, req.body)),
    );
    app.post(
      '/pagos/:id/anular',
      {
        config: { permiso: 'anular_pagos' },
        schema: { tags, params: ParametroId, body: AnularPago, response: { 200: Pago } },
      },
      (req) => pagos.anular(contextoDe(req), req.params.id, req.body),
    );
  };

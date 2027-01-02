import {
  BuscarClientes,
  Cliente,
  Consentimiento,
  CrearCliente,
  EditarCliente,
  ListaClientes,
  ListaConsentimientos,
  ParametroId,
  RegistrarConsentimiento,
} from '@nacar/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';
import { contextoDe } from './sesion.ts';

export const rutasClientes =
  ({ clientes }: Casos): FastifyPluginAsyncZod =>
  async (app) => {
    const tags = ['clientes'];
    const config = { permiso: 'gestionar_clientes' } as const;

    app.get(
      '/clientes',
      { config, schema: { tags, querystring: BuscarClientes, response: { 200: ListaClientes } } },
      (req) => clientes.listar(contextoDe(req), req.query),
    );
    app.post(
      '/clientes',
      { config, schema: { tags, body: CrearCliente, response: { 201: Cliente } } },
      async (req, res) => res.code(201).send(await clientes.crear(contextoDe(req), req.body)),
    );
    app.get('/clientes/:id', { config, schema: { tags, params: ParametroId, response: { 200: Cliente } } }, (req) =>
      clientes.obtener(contextoDe(req), req.params.id),
    );
    app.patch(
      '/clientes/:id',
      { config, schema: { tags, params: ParametroId, body: EditarCliente, response: { 200: Cliente } } },
      (req) => clientes.editar(contextoDe(req), req.params.id, req.body),
    );
    app.get(
      '/clientes/:id/consentimientos',
      { config, schema: { tags, params: ParametroId, response: { 200: ListaConsentimientos } } },
      async (req) => ({ consentimientos: await clientes.consentimientos(contextoDe(req), req.params.id) }),
    );
    app.post(
      '/clientes/:id/consentimientos',
      {
        config,
        schema: { tags, params: ParametroId, body: RegistrarConsentimiento, response: { 201: Consentimiento } },
      },
      async (req, res) =>
        res.code(201).send(await clientes.registrarConsentimiento(contextoDe(req), req.params.id, req.body)),
    );
  };

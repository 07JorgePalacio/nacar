import { CrearUsuario, EditarUsuario, ListaUsuarios, ParametroId, Usuario } from '@nacar/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';
import { contextoDe } from './sesion.ts';

export const rutasUsuarios =
  ({ usuarios }: Casos): FastifyPluginAsyncZod =>
  async (app) => {
    const tags = ['usuarios'];
    const config = { permiso: 'gestionar_usuarios' } as const;

    app.get('/usuarios', { config, schema: { tags, response: { 200: ListaUsuarios } } }, async (req) => ({
      usuarios: await usuarios.listar(contextoDe(req)),
    }));
    app.post(
      '/usuarios',
      { config, schema: { tags, body: CrearUsuario, response: { 201: Usuario } } },
      async (req, res) => res.code(201).send(await usuarios.crear(contextoDe(req), req.body)),
    );
    app.patch(
      '/usuarios/:id',
      { config, schema: { tags, params: ParametroId, body: EditarUsuario, response: { 200: Usuario } } },
      (req) => usuarios.editar(contextoDe(req), req.params.id, req.body),
    );
  };

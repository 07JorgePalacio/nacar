import {
  AsignarServicios,
  CrearRecurso,
  EditarRecurso,
  HorarioSemanal,
  ListaRecursos,
  ParametroId,
  Recurso,
} from '@nacar/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';
import { contextoDe } from './sesion.ts';

export const rutasRecursos =
  ({ recursos }: Casos): FastifyPluginAsyncZod =>
  async (app) => {
    const tags = ['recursos'];
    const configurar = { permiso: 'configurar' } as const;

    app.get('/recursos', { schema: { tags, response: { 200: ListaRecursos } } }, async (req) => ({
      recursos: await recursos.listar(contextoDe(req)),
    }));
    app.get('/recursos/:id', { schema: { tags, params: ParametroId, response: { 200: Recurso } } }, (req) =>
      recursos.obtener(contextoDe(req), req.params.id),
    );
    app.post(
      '/recursos',
      { config: configurar, schema: { tags, body: CrearRecurso, response: { 201: Recurso } } },
      async (req, res) => res.code(201).send(await recursos.crear(contextoDe(req), req.body)),
    );
    app.patch(
      '/recursos/:id',
      { config: configurar, schema: { tags, params: ParametroId, body: EditarRecurso, response: { 200: Recurso } } },
      (req) => recursos.editar(contextoDe(req), req.params.id, req.body),
    );
    app.put(
      '/recursos/:id/servicios',
      {
        config: configurar,
        schema: { tags, params: ParametroId, body: AsignarServicios, response: { 200: Recurso } },
      },
      (req) => recursos.asignarServicios(contextoDe(req), req.params.id, req.body),
    );
    app.get(
      '/recursos/:id/horario',
      { schema: { tags, params: ParametroId, response: { 200: HorarioSemanal } } },
      (req) => recursos.leerHorario(contextoDe(req), req.params.id),
    );
    app.put(
      '/recursos/:id/horario',
      {
        config: configurar,
        schema: { tags, params: ParametroId, body: HorarioSemanal, response: { 200: HorarioSemanal } },
      },
      (req) => recursos.guardarHorario(contextoDe(req), req.params.id, req.body),
    );
  };

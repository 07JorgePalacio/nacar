import {
  CargarFestivos,
  ConsultaExcepciones,
  CrearExcepcion,
  CrearSede,
  EditarSede,
  Excepcion,
  HorarioSemanal,
  Id,
  ListaExcepciones,
  ListaSedes,
  ParametroId,
  Sede,
  Vacio,
  entrada,
} from '@nacar/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';
import { contextoDe } from './sesion.ts';

const ParametroExcepcion = entrada({ id: Id, excepcionId: Id });

export const rutasSedes =
  ({ sedes }: Casos): FastifyPluginAsyncZod =>
  async (app) => {
    const tags = ['sedes'];
    const configurar = { permiso: 'configurar' } as const;

    app.get('/sedes', { schema: { tags, response: { 200: ListaSedes } } }, async (req) => ({
      sedes: await sedes.listar(contextoDe(req)),
    }));
    app.get('/sedes/:id', { schema: { tags, params: ParametroId, response: { 200: Sede } } }, (req) =>
      sedes.obtener(contextoDe(req), req.params.id),
    );
    app.post(
      '/sedes',
      { config: configurar, schema: { tags, body: CrearSede, response: { 201: Sede } } },
      async (req, res) => res.code(201).send(await sedes.crear(contextoDe(req), req.body)),
    );
    app.patch(
      '/sedes/:id',
      { config: configurar, schema: { tags, params: ParametroId, body: EditarSede, response: { 200: Sede } } },
      (req) => sedes.editar(contextoDe(req), req.params.id, req.body),
    );
    app.get('/sedes/:id/horario', { schema: { tags, params: ParametroId, response: { 200: HorarioSemanal } } }, (req) =>
      sedes.leerHorario(contextoDe(req), req.params.id),
    );
    app.put(
      '/sedes/:id/horario',
      {
        config: configurar,
        schema: { tags, params: ParametroId, body: HorarioSemanal, response: { 200: HorarioSemanal } },
      },
      (req) => sedes.guardarHorario(contextoDe(req), req.params.id, req.body),
    );
    app.get(
      '/sedes/:id/excepciones',
      { schema: { tags, params: ParametroId, querystring: ConsultaExcepciones, response: { 200: ListaExcepciones } } },
      async (req) => ({ excepciones: await sedes.listarExcepciones(contextoDe(req), req.params.id, req.query) }),
    );
    app.post(
      '/sedes/:id/excepciones',
      { config: configurar, schema: { tags, params: ParametroId, body: CrearExcepcion, response: { 201: Excepcion } } },
      async (req, res) => res.code(201).send(await sedes.crearExcepcion(contextoDe(req), req.params.id, req.body)),
    );
    app.delete(
      '/sedes/:id/excepciones/:excepcionId',
      { config: configurar, schema: { tags, params: ParametroExcepcion, response: { 200: Vacio } } },
      async (req) => {
        await sedes.eliminarExcepcion(contextoDe(req), req.params.id, req.params.excepcionId);
        return { ok: true as const };
      },
    );
    app.post(
      '/sedes/:id/festivos',
      {
        config: configurar,
        schema: { tags, params: ParametroId, body: CargarFestivos, response: { 201: ListaExcepciones } },
      },
      async (req, res) =>
        res.code(201).send({ excepciones: await sedes.cargarFestivos(contextoDe(req), req.params.id, req.body) }),
    );
  };

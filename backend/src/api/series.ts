import {
  CancelarSerie,
  CrearSerie,
  ParametroId,
  PrevisualizarSerie,
  SerieCancelada,
  SerieCreada,
  VistaPreviaSerie,
} from '@nacar/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';
import { claveIdempotencia } from './idempotencia.ts';
import { contextoDe } from './sesion.ts';

export const rutasSeries =
  ({ series }: Casos): FastifyPluginAsyncZod =>
  async (app) => {
    const tags = ['series'];
    const config = { permiso: 'gestionar_citas' } as const;

    app.post(
      '/series/vista-previa',
      { config, schema: { tags, body: PrevisualizarSerie, response: { 200: VistaPreviaSerie } } },
      (req) => series.vistaPrevia(contextoDe(req), req.body),
    );
    app.post(
      '/series',
      { config, schema: { tags, body: CrearSerie, response: { 201: SerieCreada } } },
      async (req, res) => res.code(201).send(await series.crear(contextoDe(req), req.body, claveIdempotencia(req))),
    );
    app.post(
      '/series/:id/cancelar',
      { config, schema: { tags, params: ParametroId, body: CancelarSerie, response: { 200: SerieCancelada } } },
      (req) => series.cancelar(contextoDe(req), req.params.id, req.body),
    );
  };

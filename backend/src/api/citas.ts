import {
  CambiarEstado,
  CancelarCita,
  Cita,
  ConsultaCitas,
  CrearCita,
  EditarCita,
  HistorialCita,
  ListaCitas,
  ParametroId,
  ReabrirCita,
  RestaurarCita,
  ValidarHorario,
  VistaPrevia,
} from '@nacar/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Casos } from '../contenedor.ts';
import { contextoDe } from './sesion.ts';

export const rutasCitas =
  ({ citas }: Casos): FastifyPluginAsyncZod =>
  async (app) => {
    const tags = ['citas'];
    const config = { permiso: 'gestionar_citas' } as const;
    const unaCita = { tags, params: ParametroId, response: { 200: Cita } };

    app.post(
      '/citas/vista-previa',
      { config, schema: { tags, body: ValidarHorario, response: { 200: VistaPrevia } } },
      (req) => citas.vistaPrevia(contextoDe(req), req.body),
    );
    app.post('/citas', { config, schema: { tags, body: CrearCita, response: { 201: Cita } } }, async (req, res) =>
      res.code(201).send(await citas.crear(contextoDe(req), req.body)),
    );
    app.get('/citas', { schema: { tags, querystring: ConsultaCitas, response: { 200: ListaCitas } } }, async (req) => ({
      citas: await citas.listar(contextoDe(req), req.query),
    }));
    app.get('/citas/:id', { schema: unaCita }, (req) => citas.obtener(contextoDe(req), req.params.id));
    app.get(
      '/citas/:id/historial',
      { schema: { tags, params: ParametroId, response: { 200: HistorialCita } } },
      (req) => citas.historial(contextoDe(req), req.params.id),
    );
    app.patch('/citas/:id', { config, schema: { ...unaCita, body: EditarCita } }, (req) =>
      citas.editar(contextoDe(req), req.params.id, req.body),
    );
    app.post('/citas/:id/estado', { config, schema: { ...unaCita, body: CambiarEstado } }, (req) =>
      citas.cambiarEstado(contextoDe(req), req.params.id, req.body),
    );
    app.post('/citas/:id/cancelar', { config, schema: { ...unaCita, body: CancelarCita } }, (req) =>
      citas.cancelar(contextoDe(req), req.params.id, req.body),
    );
    app.post('/citas/:id/restaurar', { config, schema: { ...unaCita, body: RestaurarCita } }, (req) =>
      citas.restaurar(contextoDe(req), req.params.id, req.body),
    );
    app.post(
      '/citas/:id/reabrir',
      { config: { permiso: 'reabrir_cita' }, schema: { ...unaCita, body: ReabrirCita } },
      (req) => citas.reabrir(contextoDe(req), req.params.id, req.body),
    );
  };

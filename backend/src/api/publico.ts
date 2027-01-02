import {
  CancelarReserva,
  CanjearEnlace,
  ConsultaHuecosGestion,
  MoverReserva,
  NegocioPublico,
  ParametroSlug,
  PedirEnlace,
  PedirHuecosPublicos,
  ReservaCreada,
  ReservaPublica,
  ReservarEnLinea,
  RespuestaHuecos,
  Vacio,
} from '@nacar/contratos';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { EnlaceResuelto } from '../aplicacion/puertos/enlaces.ts';
import type { Casos } from '../contenedor.ts';
import { ErrorNegocio } from '../dominio/errores.ts';
import { claveIdempotencia } from './idempotencia.ts';

const COOKIE_GESTION = 'nacar_gestion';
const VENTANA = '1 minute';
const sesionesGestion = new WeakMap<FastifyRequest, EnlaceResuelto>();
const sesionDe = (req: FastifyRequest): EnlaceResuelto => {
  const s = sesionesGestion.get(req);
  if (!s) throw new ErrorNegocio('ENLACE_INVALIDO', 'Este enlace ya no es válido.');
  return s;
};

export const rutasPublico =
  ({ publico }: Casos, cookieSegura: boolean): FastifyPluginAsyncZod =>
  async (app) => {
    const opcionesCookie = {
      path: '/v1/gestion',
      httpOnly: true,
      sameSite: 'strict',
      secure: cookieSegura,
    } as const;

    app.get(
      '/publico/:slug',
      {
        config: { publica: true },
        schema: { tags: ['público'], params: ParametroSlug, response: { 200: NegocioPublico } },
      },
      (req) => publico.ficha(req.params.slug),
    );
    app.post(
      '/publico/:slug/huecos',
      {
        config: { publica: true, rateLimit: { max: 60, timeWindow: VENTANA } },
        schema: {
          tags: ['público'],
          params: ParametroSlug,
          body: PedirHuecosPublicos,
          response: { 200: RespuestaHuecos },
        },
      },
      (req) => publico.huecos(req.params.slug, req.body),
    );
    app.post(
      '/publico/:slug/reservas',
      {
        config: { publica: true, rateLimit: { max: 10, timeWindow: VENTANA } },
        schema: {
          tags: ['público'],
          params: ParametroSlug,
          body: ReservarEnLinea,
          response: { 201: ReservaCreada },
        },
      },
      async (req, res) => {
        const clave = claveIdempotencia(req);
        const { reserva, enlaceGestion, tokenSesion, expiraEn } = await publico.reservar(
          req.params.slug,
          clave,
          req.body,
        );
        res.setCookie(COOKIE_GESTION, tokenSesion, { ...opcionesCookie, expires: expiraEn });
        return res.code(201).send({ reserva, enlaceGestion });
      },
    );
    app.post(
      '/publico/:slug/enlaces',
      {
        config: { publica: true, rateLimit: { max: 5, timeWindow: VENTANA } },
        schema: { tags: ['público'], params: ParametroSlug, body: PedirEnlace, response: { 200: Vacio } },
      },
      async (req) => {
        await publico.pedirEnlace(req.params.slug, req.body);
        return { ok: true as const };
      },
    );

    app.post(
      '/gestion/sesion',
      {
        config: { publica: true, rateLimit: { max: 10, timeWindow: VENTANA } },
        schema: { tags: ['gestión'], body: CanjearEnlace, response: { 200: ReservaPublica } },
      },
      async (req, res) => {
        const { reserva, tokenSesion, expiraEn } = await publico.canjearEnlace(req.body.token);
        res.setCookie(COOKIE_GESTION, tokenSesion, { ...opcionesCookie, expires: expiraEn });
        return reserva;
      },
    );

    const rutasGestion: FastifyPluginAsyncZod = async (gestion) => {
      gestion.addHook('onRequest', async (req) => {
        sesionesGestion.set(req, await publico.resolverSesion(req.cookies[COOKIE_GESTION]));
      });
      gestion.get(
        '/gestion',
        { config: { publica: true }, schema: { tags: ['gestión'], response: { 200: ReservaPublica } } },
        (req) => publico.obtenerReserva(sesionDe(req)),
      );
      gestion.get(
        '/gestion/huecos',
        {
          config: { publica: true, rateLimit: { max: 60, timeWindow: VENTANA } },
          schema: { tags: ['gestión'], querystring: ConsultaHuecosGestion, response: { 200: RespuestaHuecos } },
        },
        (req) => publico.huecosGestion(sesionDe(req), req.query),
      );
      gestion.post(
        '/gestion/mover',
        {
          config: { publica: true },
          schema: { tags: ['gestión'], body: MoverReserva, response: { 200: ReservaPublica } },
        },
        (req) => publico.mover(sesionDe(req), req.body),
      );
      gestion.post(
        '/gestion/cancelar',
        {
          config: { publica: true },
          schema: { tags: ['gestión'], body: CancelarReserva, response: { 200: ReservaPublica } },
        },
        (req) => publico.cancelar(sesionDe(req), req.body),
      );
    };
    await app.register(rutasGestion);
  };

import { IniciarSesion, SesionActual, Vacio, puede, type Permiso } from '@nacar/contratos';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Contexto } from '../aplicacion/puertos/index.ts';
import type { Casos } from '../contenedor.ts';
import { ErrorNegocio } from '../dominio/errores.ts';

const COOKIE = 'nacar_sesion';

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Ruta sin sesión. Por defecto toda ruta la exige. */
    publica?: boolean;
    permiso?: Permiso;
  }
  interface FastifyRequest {
    sesion: { contexto: Contexto; sesion: SesionActual } | null;
  }
}

export const contextoDe = (req: FastifyRequest): Contexto => {
  if (!req.sesion) throw new ErrorNegocio('SIN_SESION', 'Inicia sesión para continuar.');
  return req.sesion.contexto;
};

/** Cierra por defecto: una ruta nueva exige sesión salvo que diga `config: { publica: true }`. */
export const protegerRutas = (app: FastifyInstance, casos: Casos): void => {
  app.decorateRequest('sesion', null);
  app.addHook('onRequest', async (req) => {
    const { publica, permiso } = req.routeOptions.config;
    if (publica || req.is404) return;
    const cabecera = req.headers['x-correlacion-id'];
    const correlacionId = typeof cabecera === 'string' ? cabecera.slice(0, 100) : null;
    req.sesion = await casos.sesion.resolver(req.cookies[COOKIE], correlacionId);
    const ctx = contextoDe(req);
    if (permiso && !puede(ctx.rol, permiso)) throw new ErrorNegocio('SIN_PERMISO', 'Tu usuario no puede hacer esto.');
  });
};

export const rutasSesion =
  (casos: Casos, cookieSegura: boolean): FastifyPluginAsyncZod =>
  async (app) => {
    const opciones = { path: '/', httpOnly: true, sameSite: 'strict', secure: cookieSegura } as const;
    app.post(
      '/sesion',
      {
        config: { publica: true, rateLimit: { max: 10, timeWindow: '1 minute' } },
        schema: { tags: ['sesión'], body: IniciarSesion, response: { 200: SesionActual } },
      },
      async (req, res) => {
        const { token, expiraEn, sesion } = await casos.sesion.iniciar(req.body.correo, req.body.clave);
        res.setCookie(COOKIE, token, { ...opciones, expires: expiraEn });
        return sesion;
      },
    );
    app.get('/sesion', { schema: { tags: ['sesión'], response: { 200: SesionActual } } }, async (req) => {
      contextoDe(req);
      return req.sesion!.sesion;
    });
    app.delete(
      '/sesion',
      { config: { publica: true }, schema: { tags: ['sesión'], response: { 200: Vacio } } },
      async (req, res) => {
        await casos.sesion.cerrar(req.cookies[COOKIE]);
        res.clearCookie(COOKIE, opciones);
        return { ok: true as const };
      },
    );
  };

import { ESTADO_HTTP, type RespuestaError } from '@nacar/contratos';
import type { FastifyError, FastifyInstance } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { ErrorNegocio } from '../dominio/errores.ts';

export const registrarErrores = (app: FastifyInstance): void => {
  app.setNotFoundHandler((_req, res) =>
    res.status(404).send({ codigo: 'NO_ENCONTRADO', mensaje: 'Esa ruta no existe.' } satisfies RespuestaError),
  );
  app.setErrorHandler((error: FastifyError | ErrorNegocio, req, res) => {
    const responder = (estado: number, cuerpo: RespuestaError) => res.status(estado).send(cuerpo);
    if (error instanceof ErrorNegocio)
      return responder(ESTADO_HTTP[error.codigo], { codigo: error.codigo, mensaje: error.message, ...error.extra });
    if (hasZodFastifySchemaValidationErrors(error))
      return responder(400, {
        codigo: 'ENTRADA_INVALIDA',
        mensaje: 'Revisa los datos enviados.',
        campos: error.validation.map((v) => ({
          ruta: v.instancePath.split('/').filter(Boolean).join('.'),
          mensaje: v.message ?? 'Valor inválido',
        })),
      });
    if (error.statusCode === 429)
      return responder(429, { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Demasiados intentos. Espera un momento.' });
    // JSON mal formado, cuerpo vacío, tipo de contenido no admitido o cuerpo demasiado grande.
    if (error.statusCode !== undefined && error.statusCode < 500)
      return responder(400, { codigo: 'ENTRADA_INVALIDA', mensaje: 'No pudimos leer la petición.' });
    req.log.error({ err: error }, 'error interno');
    return responder(500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo falló de nuestro lado. Intenta de nuevo.' });
  });
};

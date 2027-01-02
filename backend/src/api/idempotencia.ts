import { ClaveIdempotencia } from '@nacar/contratos';
import type { FastifyRequest } from 'fastify';
import { ErrorNegocio } from '../dominio/errores.ts';

/** Clave de la cabecera `Idempotency-Key`. Repetir la petición con la misma clave no crea otro recurso. */
export const claveIdempotencia = (req: FastifyRequest): string => {
  const clave = ClaveIdempotencia.safeParse(req.headers['idempotency-key']);
  if (!clave.success)
    throw new ErrorNegocio('FALTA_CLAVE_IDEMPOTENCIA', 'Envía la cabecera Idempotency-Key, de 8 a 100 caracteres.');
  return clave.data;
};

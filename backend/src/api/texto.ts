import type { FastifyInstance } from 'fastify';
import { ErrorNegocio } from '../dominio/errores.ts';

/** PostgreSQL no guarda el carácter nulo ni medio par sustituto. Recorre sin recursión: el cuerpo puede venir muy anidado. */
export const tieneTextoInvalido = (valor: unknown): boolean => {
  const pendientes = [valor];
  while (pendientes.length > 0) {
    const v = pendientes.pop();
    if (typeof v === 'string') {
      if (v.includes('\u0000') || !v.isWellFormed()) return true;
    } else if (v !== null && typeof v === 'object') {
      for (const hijo of Object.values(v)) pendientes.push(hijo);
    }
  }
  return false;
};

/** Se registra antes que las rutas para cubrirlas todas. */
export const rechazarTextoInvalido = (app: FastifyInstance): void => {
  app.addHook('preValidation', async (req) => {
    if ([req.params, req.query, req.body].some(tieneTextoInvalido))
      throw new ErrorNegocio('ENTRADA_INVALIDA', 'El texto tiene caracteres que no se pueden guardar.');
  });
};

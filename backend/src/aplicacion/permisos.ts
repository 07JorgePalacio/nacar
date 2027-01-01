import { puede, type Permiso } from '@nacar/contratos';
import { ErrorNegocio } from '../dominio/errores.ts';
import type { Contexto } from './puertos/index.ts';

export const exigir = (ctx: Contexto, permiso: Permiso): void => {
  if (!puede(ctx.rol, permiso)) throw new ErrorNegocio('SIN_PERMISO', 'Tu usuario no puede hacer esto.');
};

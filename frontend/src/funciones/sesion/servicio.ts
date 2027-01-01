import type { SesionActual } from '@nacar/contratos';
import { ErrorApi, pedir } from '../../compartido/api.ts';

/** `null` si no hay sesión: no es un fallo. */
export const traerSesion = (): Promise<SesionActual | null> =>
  pedir<SesionActual>('GET', '/sesion').catch((e: unknown) => {
    if (e instanceof ErrorApi && e.codigo === 'SIN_SESION') return null;
    throw e;
  });
export const iniciar = (datos: { correo: string; clave: string }) =>
  pedir<SesionActual>('POST', '/sesion', { cuerpo: datos });
export const cerrar = () => pedir<{ ok: true }>('DELETE', '/sesion');

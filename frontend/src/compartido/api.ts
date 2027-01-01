import type { RespuestaError } from '@nacar/contratos';

/** Identifica esta pestaña: sirve para ignorar el eco de los cambios propios. */
export const CORRELACION = crypto.randomUUID();

export class ErrorApi extends Error {
  readonly estado: number;
  readonly cuerpo: RespuestaError;
  constructor(estado: number, cuerpo: RespuestaError) {
    super(cuerpo.mensaje);
    this.name = 'ErrorApi';
    this.estado = estado;
    this.cuerpo = cuerpo;
  }
  get codigo() {
    return this.cuerpo.codigo;
  }
}

type Opciones = {
  cuerpo?: unknown;
  /** Los valores `undefined` y vacíos no se envían. */
  consulta?: Record<string, string | number | undefined>;
  claveIdempotencia?: string;
};
/** Único acceso a la API. Lanza `ErrorApi` con el `codigo` estable. */
export const pedir = async <T>(metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', ruta: string, o: Opciones = {}) => {
  const consulta = new URLSearchParams(
    Object.entries(o.consulta ?? {}).flatMap(([k, v]) => (v === undefined || v === '' ? [] : [[k, String(v)]])),
  ).toString();
  let respuesta: Response;
  try {
    respuesta = await fetch(`/v1${ruta}${consulta && `?${consulta}`}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: {
        'x-correlacion-id': CORRELACION,
        ...(o.cuerpo === undefined ? {} : { 'content-type': 'application/json' }),
        ...(o.claveIdempotencia ? { 'idempotency-key': o.claveIdempotencia } : {}),
      },
      body: o.cuerpo === undefined ? undefined : JSON.stringify(o.cuerpo),
    });
  } catch {
    throw new ErrorApi(0, {
      codigo: 'ERROR_INTERNO',
      mensaje: 'No hay conexión. Revisa tu internet e intenta de nuevo.',
    });
  }
  const cuerpo: unknown = await respuesta.json().catch(() => null);
  if (!respuesta.ok)
    throw new ErrorApi(
      respuesta.status,
      (cuerpo as RespuestaError | null) ?? {
        codigo: 'ERROR_INTERNO',
        mensaje: 'El servicio no respondió. Intenta de nuevo.',
      },
    );
  return cuerpo as T;
};

export const mensajeDe = (error: unknown): string =>
  error instanceof ErrorApi ? error.message : 'Algo falló. Intenta de nuevo.';
/** Mensaje de un campo concreto, para mostrarlo junto a él. */
export const errorDeCampo = (error: unknown, campo: string): string | undefined =>
  error instanceof ErrorApi ? error.cuerpo.campos?.find((c) => c.ruta === campo)?.mensaje : undefined;

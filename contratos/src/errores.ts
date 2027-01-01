import { z } from 'zod';
import { Id, salida } from './comun.ts';

/** Catálogo cerrado de códigos. El front decide por `codigo`, nunca por el mensaje. */
export const ESTADO_HTTP = {
  ENTRADA_INVALIDA: 400,
  RANGO_INVALIDO: 400,
  FALTA_CLAVE_IDEMPOTENCIA: 400,
  SIN_SESION: 401,
  CREDENCIALES_INVALIDAS: 401,
  ENLACE_INVALIDO: 401,
  SIN_PERMISO: 403,
  NO_ENCONTRADO: 404,
  CAMBIOS_PENDIENTES: 409,
  YA_EXISTE: 409,
  CLAVE_REUTILIZADA: 409,
  SOLICITUD_EN_CURSO: 409,
  CONFLICTOS: 422,
  TRANSICION_INVALIDA: 422,
  CITA_CERRADA: 422,
  NO_CANCELABLE: 422,
  NO_MODIFICABLE: 422,
  LIMITE_SUPERADO: 422,
  SERIE_INCOMPLETA: 422,
  REFERENCIA_INVALIDA: 422,
  REGLA_NEGOCIO: 422,
  DEMASIADOS_INTENTOS: 429,
  ERROR_INTERNO: 500,
} as const;
export type CodigoError = keyof typeof ESTADO_HTTP;

/**
 * Conflictos de agenda. Los `bloqueo` no se pueden forzar.
 * Los `aviso` se aceptan reenviando con `forzar: true` y permiso.
 */
export const SEVERIDAD_CONFLICTO = {
  recurso_ocupado: 'bloqueo',
  en_el_pasado: 'bloqueo',
  cruza_medianoche: 'bloqueo',
  servicio_no_ofrecido: 'bloqueo',
  recurso_requerido: 'bloqueo',
  fuera_horario_sede: 'aviso',
  sede_cerrada: 'aviso',
  fuera_horario_profesional: 'aviso',
  profesional_ausente: 'aviso',
  anticipacion_minima: 'aviso',
  anticipacion_maxima: 'aviso',
  cliente_ocupado: 'aviso',
} as const;
export type TipoConflicto = keyof typeof SEVERIDAD_CONFLICTO;

export const Conflicto = salida({
  tipo: z.enum(Object.keys(SEVERIDAD_CONFLICTO) as [TipoConflicto, ...TipoConflicto[]]),
  severidad: z.enum(['aviso', 'bloqueo']),
  mensaje: z.string(),
  recursoId: Id.nullable(),
  citaId: Id.nullable(),
});
export type Conflicto = z.infer<typeof Conflicto>;

export const RespuestaError = salida({
  codigo: z.enum(Object.keys(ESTADO_HTTP) as [CodigoError, ...CodigoError[]]),
  mensaje: z.string(),
  campos: z.array(salida({ ruta: z.string(), mensaje: z.string() })).optional(),
  conflictos: z.array(Conflicto).optional(),
  forzable: z.boolean().optional(),
  detalle: z.unknown().optional(),
});
export type RespuestaError = z.infer<typeof RespuestaError>;

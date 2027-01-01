import { SEVERIDAD_CONFLICTO, type CodigoError, type Conflicto, type TipoConflicto } from '@nacar/contratos';

/** Error esperado. `api/errores.ts` lo convierte a HTTP; cualquier otro error es un fallo nuestro. */
export class ErrorNegocio extends Error {
  readonly codigo: CodigoError;
  readonly extra: { conflictos?: Conflicto[]; forzable?: boolean; detalle?: unknown };
  constructor(codigo: CodigoError, mensaje: string, extra: ErrorNegocio['extra'] = {}) {
    super(mensaje);
    this.codigo = codigo;
    this.extra = extra;
  }
}
export const noEncontrado = (que: string) => new ErrorNegocio('NO_ENCONTRADO', `No encontramos ${que}.`);
export const cambiosPendientes = () =>
  new ErrorNegocio('CAMBIOS_PENDIENTES', 'Otra persona cambió estos datos. Vuelve a cargarlos antes de guardar.');

export const conflicto = (
  tipo: TipoConflicto,
  mensaje: string,
  ref: { recursoId?: string | null; citaId?: string | null } = {},
): Conflicto => ({
  tipo,
  severidad: SEVERIDAD_CONFLICTO[tipo],
  mensaje,
  recursoId: ref.recursoId ?? null,
  citaId: ref.citaId ?? null,
});

export type ClaveOperacion = { empresaId: string; operacion: string; clave: string };

/** Se usa dentro de la misma transacción que crea el recurso: o quedan los dos, o ninguno. */
export interface RepoIdempotencia {
  /**
   * `null` la primera vez. Si la clave ya se usó, devuelve lo guardado por `completar`.
   * Una petición simultánea con la misma clave espera a que termine la primera.
   * Lanza `CLAVE_REUTILIZADA` si la huella del cuerpo es distinta.
   */
  reservar(op: ClaveOperacion & { huella: string; ahora: Date }): Promise<{ respuesta: unknown } | null>;
  completar(op: ClaveOperacion, respuesta: unknown): Promise<void>;
}

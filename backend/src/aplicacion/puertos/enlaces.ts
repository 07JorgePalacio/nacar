export type TipoEnlace = 'enlace' | 'sesion';
export type NuevoEnlace = { tokenHash: string; citaId: string; tipo: TipoEnlace; expiraEn: Date };
export type EnlaceResuelto = { citaId: string; empresaId: string };

/** Repositorio de enlaces y sesiones de gestión de la clienta. Solo guarda el hash del token. */
export interface RepoEnlaces {
  crear(nuevo: NuevoEnlace): Promise<void>;
  /** Consume un enlace de un solo uso de forma atómica. `null` si no existe, venció o ya se usó. */
  usar(tokenHash: string, ahora: Date): Promise<EnlaceResuelto | null>;
  /** Resuelve una sesión de gestión vigente. `null` si no existe o venció. */
  sesion(tokenHash: string, ahora: Date): Promise<EnlaceResuelto | null>;
}

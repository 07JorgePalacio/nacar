import type { Ajustes, BusEventos, Notificador, PasarelaPagos, Reloj, Seguridad } from './comun.ts';
import type { RepoUsuarios } from './usuarios.ts';
import type { RepoSedes } from './sedes.ts';
import type { RepoRecursos } from './recursos.ts';
import type { RepoServicios } from './servicios.ts';
import type { RepoClientes } from './clientes.ts';
import type { RepoAgenda } from './agenda.ts';
import type { RepoCitas } from './citas.ts';
import type { RepoPagos } from './pagos.ts';
import type { RepoSeries } from './series.ts';
import type { RepoBloqueos } from './bloqueos.ts';
import type { RepoIdempotencia } from './idempotencia.ts';
import type { RepoEnlaces } from './enlaces.ts';
import type { RepoAvisos } from './avisos.ts';

export * from './comun.ts';

export interface Repositorios {
  usuarios: RepoUsuarios;
  sedes: RepoSedes;
  recursos: RepoRecursos;
  servicios: RepoServicios;
  clientes: RepoClientes;
  agenda: RepoAgenda;
  citas: RepoCitas;
  pagos: RepoPagos;
  series: RepoSeries;
  bloqueos: RepoBloqueos;
  idempotencia: RepoIdempotencia;
  enlaces: RepoEnlaces;
  avisos: RepoAvisos;
}
export interface Bd {
  /** Lecturas sueltas. Toda escritura va en `transaccion`, que también traduce los errores de la base. */
  repos: Repositorios;
  transaccion<T>(trabajo: (repos: Repositorios) => Promise<T>): Promise<T>;
}

/** Todo lo que un caso de uso puede usar del exterior. */
export type Deps = {
  bd: Bd;
  reloj: Reloj;
  eventos: BusEventos;
  notificador: Notificador;
  pasarela: PasarelaPagos;
  seguridad: Seguridad;
  ajustes: Ajustes;
};

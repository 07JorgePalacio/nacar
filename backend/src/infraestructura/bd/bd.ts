import type { Kysely } from 'kysely';
import type { Bd, Repositorios } from '../../aplicacion/puertos/index.ts';
import { ErrorNegocio, conflicto } from '../../dominio/errores.ts';
import type { Db } from './conexion.ts';
import type { BaseDatos } from './esquema.ts';
import { crearRepoUsuarios } from './usuarios.ts';
import { crearRepoSedes } from './sedes.ts';
import { crearRepoRecursos } from './recursos.ts';
import { crearRepoServicios } from './servicios.ts';
import { crearRepoClientes } from './clientes.ts';
import { crearRepoAgenda } from './agenda.ts';
import { crearRepoCitas } from './citas.ts';
import { crearRepoPagos } from './pagos.ts';
import { crearRepoSeries } from './series.ts';
import { crearRepoBloqueos } from './bloqueos.ts';
import { crearRepoIdempotencia } from './idempotencia.ts';
import { crearRepoEnlaces } from './enlaces.ts';
import { crearRepoAvisos } from './avisos.ts';

const crearRepositorios = (db: Db): Repositorios => ({
  usuarios: crearRepoUsuarios(db),
  sedes: crearRepoSedes(db),
  recursos: crearRepoRecursos(db),
  servicios: crearRepoServicios(db),
  clientes: crearRepoClientes(db),
  agenda: crearRepoAgenda(db),
  citas: crearRepoCitas(db),
  pagos: crearRepoPagos(db),
  series: crearRepoSeries(db),
  bloqueos: crearRepoBloqueos(db),
  idempotencia: crearRepoIdempotencia(db),
  enlaces: crearRepoEnlaces(db),
  avisos: crearRepoAvisos(db),
});

/** Convierte las restricciones de PostgreSQL en errores de negocio. */
const traducir = (error: unknown): unknown => {
  const codigo = (error as { code?: unknown } | null)?.code;
  if (codigo === '23P01')
    return new ErrorNegocio('CONFLICTOS', 'Ese horario se acaba de ocupar.', {
      conflictos: [conflicto('recurso_ocupado', 'Ese horario se acaba de ocupar.')],
      forzable: false,
    });
  if (codigo === '23505') return new ErrorNegocio('YA_EXISTE', 'Ya existe un registro con esos datos.');
  if (codigo === '23503') return new ErrorNegocio('REFERENCIA_INVALIDA', 'Uno de los datos enviados no existe.');
  return error;
};
const esReintentable = (error: unknown) =>
  ['40001', '40P01'].includes(String((error as { code?: unknown } | null)?.code));

export const crearBd = (db: Kysely<BaseDatos>): Bd => ({
  repos: crearRepositorios(db),
  async transaccion(trabajo) {
    for (let intento = 1; ; intento++) {
      try {
        return await db.transaction().execute((tx) => trabajo(crearRepositorios(tx)));
      } catch (error) {
        if (!esReintentable(error) || intento === 3) throw traducir(error);
      }
    }
  },
});

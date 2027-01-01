import type { Sede } from '@nacar/contratos';
import type { RepoSedes, SedeGuardada } from '../../aplicacion/puertos/sedes.ts';
import type { Db } from './conexion.ts';
import type { Fila } from './esquema.ts';

const aSede = (s: Fila<'sedes'> & { negocio: string }): SedeGuardada => ({
  id: s.id,
  empresaId: s.empresa_id,
  negocio: s.negocio,
  nombre: s.nombre,
  slug: s.slug,
  direccion: s.direccion,
  telefono: s.telefono,
  zonaHoraria: s.zona_horaria,
  activa: s.activa,
  version: s.version,
  pasoGrillaMin: s.paso_grilla_min as Sede['pasoGrillaMin'],
  anticipacionMinimaMin: s.anticipacion_minima_min,
  anticipacionMaximaDias: s.anticipacion_maxima_dias,
  reservaEnLinea: s.reserva_en_linea,
  cancelableEnLinea: s.cancelable_en_linea,
  modificableEnLinea: s.modificable_en_linea,
  horasLimiteCambio: s.horas_limite_cambio,
  maxCambiosCliente: s.max_cambios_cliente,
  minutosVenceAnticipo: s.minutos_vence_anticipo,
  textoPolitica: s.texto_politica,
  versionPolitica: s.version_politica,
});

const consulta = (db: Db) =>
  db
    .selectFrom('sedes as s')
    .innerJoin('empresas as e', 'e.id', 's.empresa_id')
    .selectAll('s')
    .select('e.nombre as negocio');

export const crearRepoSedes = (db: Db): RepoSedes => ({
  async porId(empresaId, id) {
    const s = await consulta(db).where('s.empresa_id', '=', empresaId).where('s.id', '=', id).executeTakeFirst();
    return s ? aSede(s) : null;
  },
  async porSlug(slug) {
    const s = await consulta(db).where('s.slug', '=', slug).executeTakeFirst();
    return s ? aSede(s) : null;
  },
});

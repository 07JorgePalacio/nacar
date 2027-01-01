import type { Servicio } from '@nacar/contratos';
import { sql } from 'kysely';
import type { DatosServicio, RepoServicios } from '../../aplicacion/puertos/servicios.ts';
import type { Db } from './conexion.ts';
import type { Fila } from './esquema.ts';

const aServicio = (s: Fila<'servicios'>): Servicio => ({
  id: s.id,
  nicho: s.nicho,
  nombre: s.nombre,
  descripcion: s.descripcion,
  precioCop: s.precio_cop,
  anticipo: s.anticipo,
  margenAntesMin: s.margen_antes_min,
  margenDespuesMin: s.margen_despues_min,
  enLinea: s.en_linea,
  fases: s.fases,
  duracionMin: s.fases.reduce((n, f) => n + f.minutos, 0),
  activo: s.activo,
  version: s.version,
});
/** Kysely ignora los campos `undefined`: lo omitido no se toca. */
const aFila = (d: Partial<DatosServicio>) => ({
  nicho: d.nicho,
  nombre: d.nombre,
  descripcion: d.descripcion,
  precio_cop: d.precioCop,
  anticipo: d.anticipo && JSON.stringify(d.anticipo),
  margen_antes_min: d.margenAntesMin,
  margen_despues_min: d.margenDespuesMin,
  en_linea: d.enLinea,
  fases: d.fases && JSON.stringify(d.fases),
});

export const crearRepoServicios = (db: Db): RepoServicios => ({
  async listar(empresaId) {
    const filas = await db
      .selectFrom('servicios')
      .selectAll()
      .where('empresa_id', '=', empresaId)
      .orderBy('nicho')
      .orderBy('nombre')
      .orderBy('id')
      .execute();
    return filas.map(aServicio);
  },
  async porId(empresaId, id) {
    const s = await db
      .selectFrom('servicios')
      .selectAll()
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .executeTakeFirst();
    return s ? aServicio(s) : null;
  },
  async insertar(empresaId, d) {
    const { id } = await db
      .insertInto('servicios')
      .values({
        ...aFila(d),
        empresa_id: empresaId,
        nicho: d.nicho,
        nombre: d.nombre,
        precio_cop: d.precioCop,
        fases: JSON.stringify(d.fases),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  },
  async actualizar(empresaId, id, version, { activo, ...cambios }) {
    const r = await db
      .updateTable('servicios')
      .set({ ...aFila(cambios), activo, version: sql`version + 1` })
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .where('version', '=', version)
      .executeTakeFirst();
    return r.numUpdatedRows === 1n;
  },
});

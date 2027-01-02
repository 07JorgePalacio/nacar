import type { RepoEnlaces } from '../../aplicacion/puertos/enlaces.ts';
import type { Db } from './conexion.ts';

export const crearRepoEnlaces = (db: Db): RepoEnlaces => ({
  async crear({ tokenHash, citaId, tipo, expiraEn }) {
    await db
      .insertInto('enlaces_gestion')
      .values({ token_hash: tokenHash, cita_id: citaId, tipo, expira_en: expiraEn, usado_en: null })
      .execute();
  },
  async usar(tokenHash, ahora) {
    const fila = await db
      .updateTable('enlaces_gestion')
      .from('citas')
      .set({ usado_en: ahora })
      .whereRef('citas.id', '=', 'enlaces_gestion.cita_id')
      .where('enlaces_gestion.token_hash', '=', tokenHash)
      .where('enlaces_gestion.tipo', '=', 'enlace')
      .where('enlaces_gestion.usado_en', 'is', null)
      .where('enlaces_gestion.expira_en', '>', ahora)
      .returning(['enlaces_gestion.cita_id as citaId', 'citas.empresa_id as empresaId'])
      .executeTakeFirst();
    return fila ?? null;
  },
  async sesion(tokenHash, ahora) {
    const fila = await db
      .selectFrom('enlaces_gestion as e')
      .innerJoin('citas as c', 'c.id', 'e.cita_id')
      .select(['e.cita_id as citaId', 'c.empresa_id as empresaId'])
      .where('e.token_hash', '=', tokenHash)
      .where('e.tipo', '=', 'sesion')
      .where('e.expira_en', '>', ahora)
      .executeTakeFirst();
    return fila ?? null;
  },
});

import type { RepoAvisos } from '../../aplicacion/puertos/avisos.ts';
import type { Db } from './conexion.ts';

export const crearRepoAvisos = (db: Db): RepoAvisos => ({
  async programar(avisos) {
    if (avisos.length === 0) return;
    await db
      .insertInto('avisos')
      .values(
        avisos.map((a) => ({
          empresa_id: a.empresaId,
          cita_id: a.citaId,
          canal: a.canal,
          plantilla: a.plantilla,
          programado_para: a.programadoPara,
        })),
      )
      // Una cita restaurada vuelve a activar su recordatorio anulado.
      .onConflict((c) =>
        c
          .columns(['cita_id', 'canal', 'plantilla', 'programado_para'])
          .doUpdateSet({ estado: 'pendiente' })
          .where('avisos.estado', '=', 'anulado'),
      )
      .execute();
  },
  async anularPendientes(citaId) {
    await db
      .updateTable('avisos')
      .set({ estado: 'anulado' })
      .where('cita_id', '=', citaId)
      .where('estado', '=', 'pendiente')
      .execute();
  },
  async tomarPendientes(ahora, limite) {
    const filas = await db
      .selectFrom('avisos')
      .selectAll()
      .where('estado', '=', 'pendiente')
      .where('programado_para', '<=', ahora)
      .orderBy('programado_para')
      .limit(limite)
      .forUpdate()
      .skipLocked()
      .execute();
    return filas.map((a) => ({
      id: a.id,
      empresaId: a.empresa_id,
      citaId: a.cita_id,
      canal: a.canal,
      plantilla: a.plantilla,
    }));
  },
  async marcar(id, estado) {
    await db.updateTable('avisos').set({ estado }).where('id', '=', id).execute();
  },
});

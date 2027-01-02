import type { Pago } from '@nacar/contratos';
import type { RepoPagos } from '../../aplicacion/puertos/pagos.ts';
import type { Db } from './conexion.ts';
import type { Fila } from './esquema.ts';

const aPago = (p: Fila<'pagos'>): Pago => ({
  id: p.id,
  citaId: p.cita_id,
  montoCop: p.monto_cop,
  medio: p.medio,
  nota: p.nota,
  anulado: p.anulado,
  motivoAnulacion: p.motivo_anulacion,
  creadoEn: p.creado_en.toISOString(),
});

export const crearRepoPagos = (db: Db): RepoPagos => ({
  async listar(empresaId, citaId) {
    const filas = await db
      .selectFrom('pagos')
      .selectAll()
      .where('empresa_id', '=', empresaId)
      .where('cita_id', '=', citaId)
      .orderBy('creado_en')
      .orderBy('id')
      .execute();
    return filas.map(aPago);
  },

  async porId(empresaId, id) {
    const p = await db
      .selectFrom('pagos')
      .selectAll()
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .executeTakeFirst();
    return p ? aPago(p) : null;
  },

  async insertar(n) {
    const p = await db
      .insertInto('pagos')
      .values({
        empresa_id: n.empresaId,
        cita_id: n.citaId,
        monto_cop: n.montoCop,
        medio: n.medio,
        nota: n.nota,
        creado_por: n.creadoPor,
        creado_en: n.creadoEn,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return aPago(p);
  },

  async anular(empresaId, id, motivo) {
    const p = await db
      .updateTable('pagos')
      .set({ anulado: true, motivo_anulacion: motivo })
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .where('anulado', '=', false)
      .returningAll()
      .executeTakeFirst();
    return p ? aPago(p) : null;
  },
});

import type { Cliente } from '@nacar/contratos';
import { sql } from 'kysely';
import type { DatosCliente, RepoClientes } from '../../aplicacion/puertos/clientes.ts';
import type { Db } from './conexion.ts';
import type { Fila } from './esquema.ts';

const aCliente = (c: Fila<'clientes'>): Cliente => ({
  id: c.id,
  nombre: c.nombre,
  apellido: c.apellido,
  celular: c.celular,
  correo: c.correo,
  notas: c.notas,
  aceptaWhatsapp: c.acepta_whatsapp,
  aceptaCorreo: c.acepta_correo,
  activo: c.activo,
  version: c.version,
});
const aFila = (d: Partial<DatosCliente>) => ({
  apellido: d.apellido,
  celular: d.celular,
  correo: d.correo,
  notas: d.notas,
  acepta_whatsapp: d.aceptaWhatsapp,
  acepta_correo: d.aceptaCorreo,
});
const TILDES = ['áéíóúüñ', 'aeiouun'] as const;
const simple = (s: string) => [...s.toLowerCase()].map((c) => TILDES[1][TILDES[0].indexOf(c)] ?? c).join('');

export const crearRepoClientes = (db: Db): RepoClientes => ({
  async buscar({ empresaId, q, limite, desplazamiento, profesionalId }) {
    let consulta = db.selectFrom('clientes as c').where('c.empresa_id', '=', empresaId);
    // Cada palabra debe aparecer. `%` y `_` se buscan como texto.
    for (const palabra of simple(q).split(/\s+/).filter(Boolean)) {
      const patron = `%${palabra.replace(/[\\%_]/g, '\\$&')}%`;
      consulta = consulta.where(
        sql<boolean>`translate(lower(concat_ws(' ', c.nombre, c.apellido, c.celular, c.correo)), ${TILDES[0]}, ${TILDES[1]}) like ${patron}`,
      );
    }
    if (profesionalId)
      consulta = consulta.where((eb) =>
        eb.exists(
          eb
            .selectFrom('citas as ci')
            .innerJoin('cita_servicios as cs', 'cs.cita_id', 'ci.id')
            .select('ci.id')
            .whereRef('ci.cliente_id', '=', 'c.id')
            .where('cs.profesional_id', '=', profesionalId),
        ),
      );
    const { total } = await consulta.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow();
    const filas = await consulta
      .selectAll('c')
      .orderBy('c.activo', 'desc')
      .orderBy('c.nombre')
      .orderBy('c.apellido')
      .orderBy('c.id')
      .limit(limite)
      .offset(desplazamiento)
      .execute();
    return { clientes: filas.map(aCliente), total: Number(total) };
  },
  async porId(empresaId, id) {
    const c = await db
      .selectFrom('clientes')
      .selectAll()
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .executeTakeFirst();
    return c ? aCliente(c) : null;
  },
  async porCelular(empresaId, celular) {
    const c = await db
      .selectFrom('clientes')
      .selectAll()
      .where('empresa_id', '=', empresaId)
      .where('celular', '=', celular)
      .executeTakeFirst();
    return c ? aCliente(c) : null;
  },
  async esDeProfesional(empresaId, id, profesionalId) {
    const cita = await db
      .selectFrom('citas as ci')
      .innerJoin('cita_servicios as cs', 'cs.cita_id', 'ci.id')
      .select('ci.id')
      .where('ci.empresa_id', '=', empresaId)
      .where('ci.cliente_id', '=', id)
      .where('cs.profesional_id', '=', profesionalId)
      .executeTakeFirst();
    return cita !== undefined;
  },
  async insertar(empresaId, d) {
    const { id } = await db
      .insertInto('clientes')
      .values({ ...aFila(d), empresa_id: empresaId, nombre: d.nombre })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  },
  async actualizar(empresaId, id, version, { activo, nombre, ...cambios }) {
    const r = await db
      .updateTable('clientes')
      .set({ ...aFila(cambios), nombre, activo, version: sql`version + 1` })
      .where('empresa_id', '=', empresaId)
      .where('id', '=', id)
      .where('version', '=', version)
      .executeTakeFirst();
    return r.numUpdatedRows === 1n;
  },
  async registrarConsentimiento(c) {
    const { id } = await db
      .insertInto('consentimientos')
      .values({
        cliente_id: c.clienteId,
        tipo: c.tipo,
        version_texto: c.versionTexto,
        canal: c.canal,
        aceptado_en: c.aceptadoEn,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  },
  async consentimientos(clienteId) {
    const filas = await db
      .selectFrom('consentimientos')
      .selectAll()
      .where('cliente_id', '=', clienteId)
      .orderBy('aceptado_en', 'desc')
      .orderBy('id')
      .execute();
    return filas.map((f) => ({
      id: f.id,
      tipo: f.tipo,
      versionTexto: f.version_texto,
      canal: f.canal,
      aceptadoEn: f.aceptado_en,
    }));
  },
});

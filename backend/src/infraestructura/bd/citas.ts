import { ESTADOS_LIBRES } from '@nacar/contratos';
import { sql } from 'kysely';
import type {
  CambiosCita,
  CitaGuardada,
  FiltroCitas,
  RepoCitas,
  ServicioAsignado,
} from '../../aplicacion/puertos/citas.ts';
import { ocupacionesDe } from '../../dominio/disponibilidad.ts';
import { cambiosPendientes, noEncontrado } from '../../dominio/errores.ts';
import type { Db } from './conexion.ts';

const LIBRES = [...ESTADOS_LIBRES];

export const crearRepoCitas = (db: Db): RepoCitas => {
  const leer = async (f: FiltroCitas & { id?: string }): Promise<CitaGuardada[]> => {
    const filas = await db
      .selectFrom('citas as c')
      .innerJoin('clientes as k', 'k.id', 'c.cliente_id')
      .selectAll('c')
      .select(['k.nombre', 'k.apellido', 'k.celular', 'k.correo', 'k.acepta_whatsapp', 'k.acepta_correo'])
      .select((eb) =>
        eb
          .selectFrom('pagos as p')
          .select(sql<number>`coalesce(sum(p.monto_cop), 0)::int`.as('n'))
          .whereRef('p.cita_id', '=', 'c.id')
          .where('p.anulado', '=', false)
          .as('pagado'),
      )
      .where('c.empresa_id', '=', f.empresaId)
      .$if(f.id !== undefined, (q) => q.where('c.id', '=', f.id!))
      .$if(f.sedeId !== undefined, (q) => q.where('c.sede_id', '=', f.sedeId!))
      .$if(f.clienteId !== undefined, (q) => q.where('c.cliente_id', '=', f.clienteId!))
      .$if(f.serieId !== undefined, (q) => q.where('c.serie_id', '=', f.serieId!))
      .$if(f.desde !== undefined, (q) => q.where('c.hasta', '>', f.desde!))
      .$if(f.hasta !== undefined, (q) => q.where('c.desde', '<', f.hasta!))
      .$if(f.profesionalId !== undefined, (q) =>
        q.where((eb) =>
          eb.exists(
            eb
              .selectFrom('cita_servicios as x')
              .select('x.id')
              .whereRef('x.cita_id', '=', 'c.id')
              .where('x.profesional_id', '=', f.profesionalId!),
          ),
        ),
      )
      .$if(!f.incluirLibres, (q) => q.where('c.estado', 'not in', LIBRES))
      .orderBy('c.desde')
      .orderBy('c.id')
      .execute();
    if (filas.length === 0) return [];
    const servicios = Map.groupBy(
      await db
        .selectFrom('cita_servicios as x')
        .innerJoin('servicios as s', 's.id', 'x.servicio_id')
        .selectAll('x')
        .select(['s.nombre', 's.nicho'])
        .where(
          'x.cita_id',
          'in',
          filas.map((c) => c.id),
        )
        .orderBy('x.orden')
        .execute(),
      (x) => x.cita_id,
    );
    return filas.map((c) => ({
      id: c.id,
      empresaId: c.empresa_id,
      sedeId: c.sede_id,
      serieId: c.serie_id,
      cliente: {
        id: c.cliente_id,
        nombre: c.nombre,
        apellido: c.apellido,
        celular: c.celular,
        correo: c.correo,
        aceptaWhatsapp: c.acepta_whatsapp,
        aceptaCorreo: c.acepta_correo,
      },
      estado: c.estado,
      tipoCancelacion: c.tipo_cancelacion,
      motivoCancelacion: c.motivo_cancelacion,
      origen: c.origen,
      desde: c.desde,
      hasta: c.hasta,
      servicios: (servicios.get(c.id) ?? []).map((x) => ({
        id: x.id,
        servicioId: x.servicio_id,
        nombre: x.nombre,
        nicho: x.nicho,
        profesionalId: x.profesional_id,
        profesionalFija: x.profesional_fija,
        desde: x.desde,
        hasta: x.hasta,
        precioCop: x.precio_cop,
        ocupaciones: x.ocupaciones.map((o) => ({
          recursoId: o.recursoId,
          desde: new Date(o.desde),
          hasta: new Date(o.hasta),
        })),
      })),
      precioTotalCop: c.precio_total_cop,
      anticipoCop: c.anticipo_cop,
      anticipoVenceEn: c.anticipo_vence_en,
      pagadoCop: c.pagado ?? 0,
      notas: c.notas,
      cambiosCliente: c.cambios_cliente,
      version: c.version,
      creadaEn: c.creada_en,
    }));
  };
  const porId = async (empresaId: string, id: string) =>
    (await leer({ empresaId, id, incluirLibres: true }))[0] ?? null;

  const guardarServicios = async (citaId: string, servicios: ServicioAsignado[]) => {
    await db
      .insertInto('cita_servicios')
      .values(
        servicios.map((s, orden) => ({
          cita_id: citaId,
          orden,
          servicio_id: s.servicioId,
          profesional_id: s.profesionalId,
          profesional_fija: s.profesionalFija,
          desde: s.desde,
          hasta: s.hasta,
          precio_cop: s.precioCop,
          ocupaciones: JSON.stringify(s.ocupaciones),
        })),
      )
      .execute();
  };
  // `ocupacionesDe` ordena por recurso: dos reservas simultáneas piden los candados en el mismo orden.
  const ocupar = async (citaId: string, servicios: ServicioAsignado[]) => {
    await db
      .insertInto('ocupaciones')
      .values(
        ocupacionesDe(servicios).map((o) => ({
          recurso_id: o.recursoId,
          cita_id: citaId,
          desde: o.desde,
          hasta: o.hasta,
        })),
      )
      .execute();
  };
  const liberar = async (citaId: string) => {
    await db.deleteFrom('ocupaciones').where('cita_id', '=', citaId).execute();
  };

  return {
    porId,
    listar: leer,
    async tomar(empresaId, id, version) {
      const tomada = await db
        .updateTable('citas')
        .set({ version: sql`version + 1` })
        .where('id', '=', id)
        .where('empresa_id', '=', empresaId)
        .where('version', '=', version)
        .returning('id')
        .executeTakeFirst();
      const cita = await porId(empresaId, id);
      if (!cita) throw noEncontrado('la cita');
      if (!tomada) throw cambiosPendientes();
      return cita;
    },
    async insertar(n) {
      const { id } = await db
        .insertInto('citas')
        .values({
          empresa_id: n.empresaId,
          sede_id: n.sedeId,
          cliente_id: n.clienteId,
          serie_id: n.serieId,
          estado: n.estado,
          origen: n.origen,
          desde: n.desde,
          hasta: n.hasta,
          precio_total_cop: n.precioTotalCop,
          anticipo_cop: n.anticipoCop,
          anticipo_vence_en: n.anticipoVenceEn,
          notas: n.notas,
          creada_por: n.creadaPor,
          creada_en: n.creadaEn,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await guardarServicios(id, n.servicios);
      await ocupar(id, n.servicios);
      return id;
    },
    async actualizar(id, c: CambiosCita) {
      const cambios = {
        estado: c.estado,
        tipo_cancelacion: c.tipoCancelacion,
        motivo_cancelacion: c.motivoCancelacion,
        precio_total_cop: c.precioTotalCop,
        anticipo_cop: c.anticipoCop,
        anticipo_vence_en: c.anticipoVenceEn,
        notas: c.notas,
        cambios_cliente: c.cambiosCliente,
      };
      if (Object.values(cambios).every((v) => v === undefined)) return;
      await db.updateTable('citas').set(cambios).where('id', '=', id).execute();
    },
    async mover(id, plan) {
      await liberar(id);
      await db.deleteFrom('cita_servicios').where('cita_id', '=', id).execute();
      await db.updateTable('citas').set({ desde: plan.desde, hasta: plan.hasta }).where('id', '=', id).execute();
      await guardarServicios(id, plan.servicios);
      await ocupar(id, plan.servicios);
    },
    liberar,
    ocupar: (cita) => ocupar(cita.id, cita.servicios),
    async cruceDeCliente(empresaId, clienteId, x, excluirCitaId, ahora) {
      const otra = await db
        .selectFrom('citas')
        .select('id')
        .where('empresa_id', '=', empresaId)
        .where('cliente_id', '=', clienteId)
        .where('estado', 'not in', LIBRES)
        .where('desde', '<', x.hasta)
        .where('hasta', '>', x.desde)
        .where((eb) =>
          eb.or([
            eb('estado', '<>', 'pendiente_anticipo'),
            eb('anticipo_vence_en', 'is', null),
            eb('anticipo_vence_en', '>', ahora),
          ]),
        )
        .$if(excluirCitaId !== null, (q) => q.where('id', '<>', excluirCitaId!))
        .executeTakeFirst();
      return otra?.id ?? null;
    },
    async clienteExiste(empresaId, clienteId) {
      const c = await db
        .selectFrom('clientes')
        .select('id')
        .where('empresa_id', '=', empresaId)
        .where('id', '=', clienteId)
        .where('activo', '=', true)
        .executeTakeFirst();
      return c !== undefined;
    },
    async anotar(m) {
      await db
        .insertInto('historial_citas')
        .values({
          cita_id: m.citaId,
          usuario_id: m.usuarioId,
          accion: m.accion,
          de_estado: m.deEstado,
          a_estado: m.aEstado,
          motivo: m.motivo ?? null,
          detalle: JSON.stringify(m.detalle ?? {}),
          ocurrido_en: m.ocurridoEn,
        })
        .execute();
    },
    async historial(citaId) {
      const filas = await db
        .selectFrom('historial_citas as h')
        .leftJoin('usuarios as u', 'u.id', 'h.usuario_id')
        .selectAll('h')
        .select('u.nombre as usuario')
        .where('h.cita_id', '=', citaId)
        .orderBy('h.orden')
        .execute();
      return filas.map((h) => ({
        id: h.id,
        citaId: h.cita_id,
        usuario: h.usuario,
        accion: h.accion,
        deEstado: h.de_estado,
        aEstado: h.a_estado,
        motivo: h.motivo,
        detalle: h.detalle,
        ocurridoEn: h.ocurrido_en,
      }));
    },
    async vencerAnticipos(ahora, empresaId) {
      const vencidas = await db
        .updateTable('citas')
        .set({ estado: 'anticipo_vencido', version: sql`version + 1` })
        .where('estado', '=', 'pendiente_anticipo')
        .where('anticipo_vence_en', '<=', ahora)
        .$if(empresaId !== undefined, (q) => q.where('empresa_id', '=', empresaId!))
        .returning(['id', 'empresa_id'])
        .execute();
      if (vencidas.length === 0) return [];
      await db
        .deleteFrom('ocupaciones')
        .where(
          'cita_id',
          'in',
          vencidas.map((c) => c.id),
        )
        .execute();
      await db
        .insertInto('historial_citas')
        .values(
          vencidas.map((c) => ({
            cita_id: c.id,
            accion: 'anticipo_vencido',
            de_estado: 'pendiente_anticipo' as const,
            a_estado: 'anticipo_vencido' as const,
            ocurrido_en: ahora,
          })),
        )
        .execute();
      return vencidas.map((c) => ({ id: c.id, empresaId: c.empresa_id }));
    },
  };
};

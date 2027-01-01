import type { Anticipo, Fase, Nicho } from '@nacar/contratos';
import type { Kysely } from 'kysely';
import type { Seguridad } from '../../aplicacion/puertos/index.ts';
import type { BaseDatos } from './esquema.ts';

export const CLAVE_DEMO = 'nacar-demo-2027';
const fase = (
  nombre: string,
  minutos: number,
  ocupaProfesional = true,
  tipoRecurso: Fase['tipoRecurso'] = null,
): Fase => ({
  nombre,
  minutos,
  ocupaProfesional,
  tipoRecurso,
});

/** Negocio ficticio para desarrollo y pruebas. Ningún dato es de una persona real. */
export const sembrar = async (db: Kysely<BaseDatos>, seguridad: Seguridad) => {
  const clave_hash = await seguridad.cifrarClave(CLAVE_DEMO);
  return db.transaction().execute(async (tx) => {
    const uno = async <T extends { id: string }>(consulta: { executeTakeFirstOrThrow(): Promise<T> }) =>
      (await consulta.executeTakeFirstOrThrow()).id;

    const empresaId = await uno(
      tx.insertInto('empresas').values({ nombre: 'Estudio Demo', slug: 'estudio-demo' }).returning('id'),
    );
    const sedeId = await uno(
      tx
        .insertInto('sedes')
        .values({
          empresa_id: empresaId,
          nombre: 'Sede Centro',
          slug: 'estudio-demo',
          direccion: 'Calle 10 # 20-30, Bogotá',
          telefono: '+573000000000',
          reserva_en_linea: true,
          texto_politica: 'Puedes cambiar o cancelar tu cita hasta 24 horas antes.',
        })
        .returning('id'),
    );
    const recurso = (tipo: 'profesional' | 'cabina' | 'equipo', nombre: string, color: string) =>
      uno(
        tx
          .insertInto('recursos')
          .values({ empresa_id: empresaId, sede_id: sedeId, tipo, nombre, color })
          .returning('id'),
      );
    const ana = await recurso('profesional', 'Ana', '#9d174d');
    const luz = await recurso('profesional', 'Luz', '#1d4ed8');
    const cabina = await recurso('cabina', 'Cabina 1', '#475569');
    const lampara = await recurso('equipo', 'Lámpara', '#475569');

    const turnos = (recurso_id: string | null, dias: number[], tramos: [string, string][]) =>
      dias.flatMap((dia_semana) =>
        tramos.map(([desde, hasta]) => ({ sede_id: sedeId, recurso_id, dia_semana, desde, hasta })),
      );
    await tx
      .insertInto('horarios')
      .values([
        ...turnos(null, [1, 2, 3, 4, 5, 6], [['09:00', '19:00']]),
        ...turnos(
          ana,
          [1, 2, 3, 4, 5],
          [
            ['09:00', '13:00'],
            ['14:00', '18:00'],
          ],
        ),
        ...turnos(luz, [1, 2, 3, 4, 5, 6], [['10:00', '19:00']]),
      ])
      .execute();

    const servicio = (
      nicho: Nicho,
      nombre: string,
      precio_cop: number,
      fases: Fase[],
      extra: { anticipo?: Anticipo; margen?: number; descripcion?: string } = {},
    ) =>
      uno(
        tx
          .insertInto('servicios')
          .values({
            empresa_id: empresaId,
            nicho,
            nombre,
            precio_cop,
            descripcion: extra.descripcion ?? '',
            fases: JSON.stringify(fases),
            anticipo: JSON.stringify(extra.anticipo ?? { tipo: 'ninguno' }),
            margen_despues_min: extra.margen ?? 0,
          })
          .returning('id'),
      );
    const cejas = await servicio('cejas', 'Diseño de cejas', 45_000, [fase('Diseño', 30)], {
      descripcion: 'Forma y depilación según tu rostro.',
    });
    const unas = await servicio('unas', 'Semipermanente', 60_000, [fase('Aplicación', 60)]);
    const pestanas = await servicio(
      'pestanas',
      'Lifting de pestañas',
      90_000,
      [fase('Aplicación', 20, true, 'cabina'), fase('Pose', 15, false, 'cabina'), fase('Retiro', 10, true, 'cabina')],
      { descripcion: 'Curva natural que dura de 6 a 8 semanas.' },
    );
    const labios = await servicio(
      'labios',
      'Micropigmentación de labios',
      420_000,
      [fase('Procedimiento', 120, true, 'cabina')],
      {
        anticipo: { tipo: 'porcentaje', porcentaje: 30 },
        margen: 15,
        descripcion: 'Requiere anticipo para apartar tu hora.',
      },
    );
    const presta = (recurso_id: string, ids: string[]) => ids.map((servicio_id) => ({ recurso_id, servicio_id }));
    await tx
      .insertInto('recurso_servicios')
      .values([...presta(ana, [cejas, pestanas, labios]), ...presta(luz, [cejas, unas, pestanas])])
      .execute();

    const cliente = (nombre: string, apellido: string, celular: string | null, correo: string | null, acepta = false) =>
      uno(
        tx
          .insertInto('clientes')
          .values({
            empresa_id: empresaId,
            nombre,
            apellido,
            celular,
            correo,
            acepta_whatsapp: acepta && !!celular,
            acepta_correo: acepta && !!correo,
          })
          .returning('id'),
      );
    const clientes = {
      sofia: await cliente('Sofía', 'Prueba', '+573000000001', 'sofia@example.com', true),
      valentina: await cliente('Valentina', 'Ejemplo', '+573000000002', null, true),
      camila: await cliente('Camila', 'Ficticia', '+573000000003', 'camila@example.com'),
      sinContacto: await cliente('Laura', 'Sin Contacto', null, null, true),
    };
    const usuario = (
      nombre: string,
      rol: 'duena' | 'recepcion' | 'profesional',
      profesional_id: string | null = null,
    ) =>
      uno(
        tx
          .insertInto('usuarios')
          .values({ empresa_id: empresaId, nombre, rol, profesional_id, clave_hash, correo: `${rol}@example.com` })
          .returning('id'),
      );
    const usuarios = {
      duena: await usuario('Dueña Demo', 'duena'),
      recepcion: await usuario('Recepción Demo', 'recepcion'),
      profesional: await usuario('Ana', 'profesional', ana),
    };
    return {
      empresaId,
      sedeId,
      recursos: { ana, luz, cabina, lampara },
      servicios: { cejas, unas, pestanas, labios },
      clientes,
      usuarios,
    };
  });
};
export type Semilla = Awaited<ReturnType<typeof sembrar>>;

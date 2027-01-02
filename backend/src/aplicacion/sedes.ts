import type {
  CargarFestivos,
  ConsultaExcepciones,
  CrearExcepcion,
  CrearSede,
  EditarSede,
  Excepcion,
  HorarioSemanal,
  Sede,
  Tramo,
} from '@nacar/contratos';
import type { z } from 'zod';
import { ErrorNegocio, cambiosPendientes, noEncontrado } from '../dominio/errores.ts';
import { festivosColombia } from '../dominio/festivos.ts';
import { rangoFechas } from '../dominio/tiempo.ts';
import { exigir } from './permisos.ts';
import type { Contexto, Deps, Repositorios } from './puertos/index.ts';
import type { SedeGuardada } from './puertos/sedes.ts';

const aSede = ({ empresaId: _, negocio: __, ...sede }: SedeGuardada): Sede => sede;

const buscar = async (repos: Repositorios, empresaId: string, id: string): Promise<SedeGuardada> => {
  const sede = await repos.sedes.porId(empresaId, id);
  if (!sede) throw noEncontrado('la sede');
  return sede;
};

const validarTramos = (tramos: Tramo[]): Tramo[] => {
  const ordenados = [...tramos].sort((a, b) => a.desde.localeCompare(b.desde));
  for (let i = 0; i < ordenados.length; i++) {
    const actual = ordenados[i]!;
    if (actual.desde >= actual.hasta)
      throw new ErrorNegocio('REGLA_NEGOCIO', 'La hora final del tramo debe ser posterior a la inicial.');
    const siguiente = ordenados[i + 1];
    if (siguiente && actual.hasta > siguiente.desde)
      throw new ErrorNegocio('REGLA_NEGOCIO', 'Los tramos de la excepción se cruzan.');
  }
  return ordenados;
};

export const crearCasosSedes = ({ bd, reloj }: Deps) => ({
  async listar(ctx: Contexto): Promise<Sede[]> {
    return (await bd.repos.sedes.listar(ctx.empresaId)).map(aSede);
  },

  async obtener(ctx: Contexto, id: string): Promise<Sede> {
    return aSede(await buscar(bd.repos, ctx.empresaId, id));
  },

  async crear(ctx: Contexto, datos: z.output<typeof CrearSede>): Promise<Sede> {
    exigir(ctx, 'configurar');
    return bd.transaccion(async (repos) =>
      aSede(await buscar(repos, ctx.empresaId, await repos.sedes.insertar(ctx.empresaId, datos))),
    );
  },

  async editar(ctx: Contexto, id: string, { version, ...cambios }: z.output<typeof EditarSede>): Promise<Sede> {
    exigir(ctx, 'configurar');
    return bd.transaccion(async (repos) => {
      const actual = await buscar(repos, ctx.empresaId, id);
      if (
        cambios.textoPolitica !== undefined &&
        cambios.textoPolitica !== actual.textoPolitica &&
        (cambios.versionPolitica === undefined || cambios.versionPolitica === actual.versionPolitica)
      ) {
        throw new ErrorNegocio('REGLA_NEGOCIO', 'Cada texto de política necesita su propia versión.');
      }
      if (cambios.activa === false && actual.activa) {
        const citas = await repos.sedes.citasFuturas(id, reloj.ahora());
        if (citas > 0)
          throw new ErrorNegocio('REGLA_NEGOCIO', 'La sede tiene citas futuras activas.', { detalle: { citas } });
      }
      if (!(await repos.sedes.actualizar(ctx.empresaId, id, version, cambios))) throw cambiosPendientes();
      return aSede(await buscar(repos, ctx.empresaId, id));
    });
  },

  async leerHorario(ctx: Contexto, id: string): Promise<HorarioSemanal> {
    await buscar(bd.repos, ctx.empresaId, id);
    return { turnos: await bd.repos.sedes.leerHorario(id) };
  },

  async guardarHorario(
    ctx: Contexto,
    id: string,
    { turnos }: z.output<typeof HorarioSemanal>,
  ): Promise<HorarioSemanal> {
    exigir(ctx, 'configurar');
    return bd.transaccion(async (repos) => {
      await buscar(repos, ctx.empresaId, id);
      await repos.sedes.guardarHorario(id, turnos);
      return { turnos: await repos.sedes.leerHorario(id) };
    });
  },

  async listarExcepciones(ctx: Contexto, id: string, q: z.output<typeof ConsultaExcepciones>): Promise<Excepcion[]> {
    rangoFechas(q.desde, q.hasta, 366);
    await buscar(bd.repos, ctx.empresaId, id);
    return bd.repos.sedes.listarExcepciones(id, q.desde, q.hasta);
  },

  async crearExcepcion(ctx: Contexto, id: string, datos: z.output<typeof CrearExcepcion>): Promise<Excepcion> {
    exigir(ctx, 'configurar');
    const tramos = validarTramos(datos.tramos);
    return bd.transaccion(async (repos) => {
      await buscar(repos, ctx.empresaId, id);
      if (datos.recursoId !== null) {
        const recurso = await repos.recursos.porId(ctx.empresaId, datos.recursoId);
        if (!recurso || recurso.sedeId !== id)
          throw new ErrorNegocio('REFERENCIA_INVALIDA', 'El recurso no pertenece a esta sede.');
      }
      return repos.sedes.insertarExcepcion(id, { ...datos, tramos });
    });
  },

  async eliminarExcepcion(ctx: Contexto, id: string, excepcionId: string): Promise<void> {
    exigir(ctx, 'configurar');
    await bd.transaccion(async (repos) => {
      await buscar(repos, ctx.empresaId, id);
      if (!(await repos.sedes.eliminarExcepcion(id, excepcionId))) throw noEncontrado('la excepción');
    });
  },

  async cargarFestivos(ctx: Contexto, id: string, { anio }: z.output<typeof CargarFestivos>): Promise<Excepcion[]> {
    exigir(ctx, 'configurar');
    return bd.transaccion(async (repos) => {
      await buscar(repos, ctx.empresaId, id);
      return repos.sedes.insertarFestivos(id, festivosColombia(anio));
    });
  },
});

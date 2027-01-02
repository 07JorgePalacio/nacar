import {
  puede,
  type BuscarClientes,
  type Cliente,
  type Consentimiento,
  type CrearCliente,
  type EditarCliente,
  type RegistrarConsentimiento,
} from '@nacar/contratos';
import type { z } from 'zod';
import { cambiosPendientes, noEncontrado } from '../dominio/errores.ts';
import { exigir } from './permisos.ts';
import type { Contexto, Deps, Repositorios } from './puertos/index.ts';

type ConsentimientoSalida = z.output<typeof Consentimiento>;

const buscarPorId = async (repos: Repositorios, empresaId: string, id: string): Promise<Cliente> => {
  const cliente = await repos.clientes.porId(empresaId, id);
  if (!cliente) throw noEncontrado('la clienta');
  return cliente;
};

const buscarVisible = async (repos: Repositorios, ctx: Contexto, id: string): Promise<Cliente> => {
  const cliente = await buscarPorId(repos, ctx.empresaId, id);
  if (!puede(ctx.rol, 'ver_toda_la_agenda')) {
    if (!ctx.profesionalId || !(await repos.clientes.esDeProfesional(ctx.empresaId, id, ctx.profesionalId)))
      throw noEncontrado('la clienta');
  }
  return cliente;
};

export const crearCasosClientes = ({ bd, reloj }: Deps) => ({
  async listar(
    ctx: Contexto,
    filtro: z.output<typeof BuscarClientes>,
  ): Promise<{ clientes: Cliente[]; total: number }> {
    exigir(ctx, 'gestionar_clientes');
    if (!puede(ctx.rol, 'ver_toda_la_agenda')) {
      if (!ctx.profesionalId) return { clientes: [], total: 0 };
      return bd.repos.clientes.buscar({ ...filtro, empresaId: ctx.empresaId, profesionalId: ctx.profesionalId });
    }
    return bd.repos.clientes.buscar({ ...filtro, empresaId: ctx.empresaId });
  },

  async obtener(ctx: Contexto, id: string): Promise<Cliente> {
    exigir(ctx, 'gestionar_clientes');
    return buscarVisible(bd.repos, ctx, id);
  },

  async crear(ctx: Contexto, datos: z.output<typeof CrearCliente>): Promise<Cliente> {
    exigir(ctx, 'gestionar_clientes');
    return bd.transaccion(async (repos) =>
      buscarPorId(repos, ctx.empresaId, await repos.clientes.insertar(ctx.empresaId, datos)),
    );
  },

  async editar(ctx: Contexto, id: string, { version, ...cambios }: z.output<typeof EditarCliente>): Promise<Cliente> {
    exigir(ctx, 'gestionar_clientes');
    return bd.transaccion(async (repos) => {
      await buscarVisible(repos, ctx, id);
      if (!(await repos.clientes.actualizar(ctx.empresaId, id, version, cambios))) throw cambiosPendientes();
      return buscarPorId(repos, ctx.empresaId, id);
    });
  },

  async consentimientos(ctx: Contexto, clienteId: string): Promise<ConsentimientoSalida[]> {
    exigir(ctx, 'gestionar_clientes');
    await buscarVisible(bd.repos, ctx, clienteId);
    const lista = await bd.repos.clientes.consentimientos(clienteId);
    return lista.map((c) => ({ ...c, aceptadoEn: c.aceptadoEn.toISOString() }));
  },

  async registrarConsentimiento(
    ctx: Contexto,
    clienteId: string,
    datos: z.output<typeof RegistrarConsentimiento>,
  ): Promise<ConsentimientoSalida> {
    exigir(ctx, 'gestionar_clientes');
    const aceptadoEn = reloj.ahora();
    return bd.transaccion(async (repos) => {
      await buscarVisible(repos, ctx, clienteId);
      const id = await repos.clientes.registrarConsentimiento({
        clienteId,
        tipo: datos.tipo,
        versionTexto: datos.versionTexto,
        canal: 'presencial',
        aceptadoEn,
      });
      return {
        id,
        tipo: datos.tipo,
        versionTexto: datos.versionTexto,
        canal: 'presencial',
        aceptadoEn: aceptadoEn.toISOString(),
      };
    });
  },
});

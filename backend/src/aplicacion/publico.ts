import type {
  CancelarReserva,
  Conflicto,
  ConsultaHuecosGestion,
  MoverReserva,
  NegocioPublico,
  PedirEnlace,
  PedirHuecosPublicos,
  ReservaPublica,
  ReservarEnLinea,
  RespuestaHuecos,
} from '@nacar/contratos';
import { MAX_DIAS_CONSULTA } from '@nacar/contratos';
import type { z } from 'zod';
import { calcularAnticipo } from '../dominio/disponibilidad.ts';
import { ErrorNegocio, noEncontrado } from '../dominio/errores.ts';
import { permisosDeCliente } from '../dominio/gestion.ts';
import { rangoFechas, sumarMinutos } from '../dominio/tiempo.ts';
import type { Pedido } from '../dominio/tipos.ts';
import {
  asignados,
  avisarCambio,
  cargarMotor,
  conflictoDeCliente,
  exigirSinConflictos,
  guardarCita,
  limpiarVencidas,
} from './agendar.ts';
import { sincronizarAvisos } from './avisos.ts';
import { cancelarCita, conservar, pedidosDe } from './citas.ts';
import { huecosPorDia } from './disponibilidad.ts';
import type { CitaGuardada } from './puertos/citas.ts';
import type { EnlaceResuelto } from './puertos/enlaces.ts';
import type { Deps, Repositorios } from './puertos/index.ts';
import type { SedeGuardada } from './puertos/sedes.ts';

type Entrada<T extends z.ZodType> = z.output<T>;

const ENLACE_MIN = 24 * 60;
const SESION_MIN = 30;
const OPERACION_RESERVAR = 'publico.reservar';

const enlaceInvalido = () => new ErrorNegocio('ENLACE_INVALIDO', 'Este enlace ya no es válido.');
const conflictosPublicos = (conflictos: Conflicto[]): Conflicto[] =>
  conflictos.map((c) => ({ ...c, recursoId: null, citaId: null }));
const aPedidos = (servicios: { servicioId: string; profesionalId: string | null }[]): Pedido[] =>
  servicios.map((s) => ({ servicioId: s.servicioId, profesionalId: s.profesionalId, recursoIds: [] }));

const buscarSedePublica = async (repos: Repositorios, slug: string): Promise<SedeGuardada> => {
  const sede = await repos.sedes.porSlug(slug);
  if (!sede || !sede.activa || !sede.reservaEnLinea) throw noEncontrado('la sede');
  return sede;
};

const aReservaPublica = async (
  repos: Repositorios,
  cita: CitaGuardada,
  ahora: Date,
  sedeConocida?: SedeGuardada,
): Promise<ReservaPublica> => {
  const sede = sedeConocida ?? (await repos.sedes.porId(cita.empresaId, cita.sedeId));
  if (!sede) throw noEncontrado('la sede');
  const recursos = await repos.recursos.listar(cita.empresaId, cita.sedeId);
  const nombres = new Map(recursos.map((r) => [r.id, r.nombre]));
  return {
    estado: cita.estado,
    negocio: sede.negocio,
    sede: sede.nombre,
    slug: sede.slug,
    direccion: sede.direccion,
    zonaHoraria: sede.zonaHoraria,
    desde: cita.desde.toISOString(),
    hasta: cita.hasta.toISOString(),
    servicios: cita.servicios.map((s) => ({
      servicioId: s.servicioId,
      nombre: s.nombre,
      profesionalId: s.profesionalId,
      profesional: nombres.get(s.profesionalId) ?? '',
    })),
    precioTotalCop: cita.precioTotalCop,
    anticipoCop: cita.anticipoCop,
    anticipoVenceEn: cita.anticipoVenceEn?.toISOString() ?? null,
    ...permisosDeCliente(cita, sede, ahora),
    version: cita.version,
  };
};

export const crearCasosPublico = (deps: Deps) => {
  const { bd, reloj, seguridad, notificador, ajustes } = deps;

  const crearEnlace = async (repos: Repositorios, citaId: string, slug: string, ahora: Date): Promise<string> => {
    const { token, hash } = seguridad.crearToken();
    await repos.enlaces.crear({ tokenHash: hash, citaId, tipo: 'enlace', expiraEn: sumarMinutos(ahora, ENLACE_MIN) });
    // El slug permite pedir otro enlace si este ya venció; el token va en el fragmento y no llega al servidor.
    return `/gestion?negocio=${encodeURIComponent(slug)}#${token}`;
  };

  const crearSesionGestion = async (
    repos: Repositorios,
    citaId: string,
    ahora: Date,
  ): Promise<{ token: string; expiraEn: Date }> => {
    const { token, hash } = seguridad.crearToken();
    const expiraEn = sumarMinutos(ahora, SESION_MIN);
    await repos.enlaces.crear({ tokenHash: hash, citaId, tipo: 'sesion', expiraEn });
    return { token, expiraEn };
  };

  const resolverCliente = async (
    repos: Repositorios,
    empresaId: string,
    d: Entrada<typeof ReservarEnLinea>,
  ): Promise<string> => {
    const existente = await repos.clientes.porCelular(empresaId, d.cliente.celular);
    if (existente) {
      if (!existente.activo) throw new ErrorNegocio('REGLA_NEGOCIO', 'Comunícate con el negocio para reservar.');
      // ! Nunca pisamos nombre, apellido, correo ni notas: cualquiera puede escribir un celular ajeno.
      if (d.aceptaWhatsapp && !existente.aceptaWhatsapp) {
        await repos.clientes.actualizar(empresaId, existente.id, existente.version, { aceptaWhatsapp: true });
      }
      return existente.id;
    }
    return repos.clientes.insertar(empresaId, {
      nombre: d.cliente.nombre,
      apellido: d.cliente.apellido,
      celular: d.cliente.celular,
      correo: d.cliente.correo,
      notas: '',
      aceptaWhatsapp: d.aceptaWhatsapp,
      aceptaCorreo: d.aceptaCorreo && d.cliente.correo !== null,
    });
  };

  const ejecutarReserva = async (slug: string, clave: string, huella: string, d: Entrada<typeof ReservarEnLinea>) =>
    bd.transaccion(async (repos) => {
      const ahora = reloj.ahora();
      const sede = await buscarSedePublica(repos, slug);
      const op = { empresaId: sede.empresaId, operacion: OPERACION_RESERVAR, clave };
      const previa = await repos.idempotencia.reservar({ ...op, huella, ahora });
      if (previa) {
        const respuesta = previa.respuesta as { citaId?: string } | null;
        if (!respuesta?.citaId) throw new ErrorNegocio('SOLICITUD_EN_CURSO', 'Tu reserva se está procesando.');
        const cita = await repos.citas.porId(sede.empresaId, respuesta.citaId);
        if (!cita) throw noEncontrado('la cita');
        const enlaceGestion = await crearEnlace(repos, cita.id, sede.slug, ahora);
        const sesion = await crearSesionGestion(repos, cita.id, ahora);
        const reserva = await aReservaPublica(repos, cita, ahora, sede);
        return { cita, reserva, enlaceGestion, sesion, creada: false };
      }

      if (d.versionPolitica !== sede.versionPolitica)
        throw new ErrorNegocio('CAMBIOS_PENDIENTES', 'La política cambió. Léela otra vez.');

      const pedidos = aPedidos(d.servicios);
      const { motor, agenda } = await cargarMotor(repos, {
        empresaId: sede.empresaId,
        sedeId: sede.id,
        desde: d.fecha,
        hasta: d.fecha,
        pedidos,
        enLinea: true,
        ahora,
      });
      const plan = motor.planear(pedidos, d.fecha, d.hora, { ahora, enLinea: true });
      exigirSinConflictos(null, conflictosPublicos(plan.conflictos), false);

      const clienteId = await resolverCliente(repos, sede.empresaId, d);
      await repos.clientes.registrarConsentimiento({
        clienteId,
        tipo: 'politica_reserva',
        versionTexto: d.versionPolitica,
        canal: 'en_linea',
        aceptadoEn: ahora,
      });
      await repos.clientes.registrarConsentimiento({
        clienteId,
        tipo: 'datos_personales',
        versionTexto: d.versionPolitica,
        canal: 'en_linea',
        aceptadoEn: ahora,
      });

      const cita = await guardarCita(repos, {
        empresaId: sede.empresaId,
        sedeId: sede.id,
        clienteId,
        usuarioId: null,
        origen: 'en_linea',
        notas: '',
        plan,
        minutosVenceAnticipo: agenda.reglas.minutosVenceAnticipo,
        ahora,
      });
      const enlaceGestion = await crearEnlace(repos, cita.id, sede.slug, ahora);
      const sesion = await crearSesionGestion(repos, cita.id, ahora);
      // ! Nunca guardamos el token en idempotencia: al repetir se emite uno nuevo.
      await repos.idempotencia.completar(op, { citaId: cita.id });
      const reserva = await aReservaPublica(repos, cita, ahora, sede);
      return { cita, reserva, enlaceGestion, sesion, creada: true };
    });

  return {
    async ficha(slug: string): Promise<NegocioPublico> {
      const sede = await buscarSedePublica(bd.repos, slug);
      const [recursos, todosServicios] = await Promise.all([
        bd.repos.recursos.listar(sede.empresaId, sede.id),
        bd.repos.servicios.listar(sede.empresaId),
      ]);
      const activas = recursos.filter((r) => r.tipo === 'profesional' && r.activo && r.enLinea);
      const servicios = todosServicios
        .filter((s) => s.activo && s.enLinea)
        .map((s) => ({
          id: s.id,
          nicho: s.nicho,
          nombre: s.nombre,
          descripcion: s.descripcion,
          precioCop: s.precioCop,
          anticipoCop: calcularAnticipo(s),
          duracionMin: s.duracionMin,
          profesionalIds: activas.filter((p) => p.servicios.some((ps) => ps.servicioId === s.id)).map((p) => p.id),
        }))
        .filter((s) => s.profesionalIds.length > 0);
      const conServicio = new Set(servicios.flatMap((s) => s.profesionalIds));
      const profesionales = activas.filter((p) => conServicio.has(p.id)).map((p) => ({ id: p.id, nombre: p.nombre }));
      return {
        nombre: sede.negocio,
        sede: {
          nombre: sede.nombre,
          slug: sede.slug,
          direccion: sede.direccion,
          telefono: sede.telefono,
          zonaHoraria: sede.zonaHoraria,
          anticipacionMaximaDias: sede.anticipacionMaximaDias,
          textoPolitica: sede.textoPolitica,
          versionPolitica: sede.versionPolitica,
          cancelableEnLinea: sede.cancelableEnLinea,
          modificableEnLinea: sede.modificableEnLinea,
          horasLimiteCambio: sede.horasLimiteCambio,
        },
        servicios,
        profesionales,
        modoPrueba: ajustes.modoPrueba,
      };
    },

    async huecos(slug: string, d: Entrada<typeof PedirHuecosPublicos>): Promise<RespuestaHuecos> {
      const ahora = reloj.ahora();
      const sede = await buscarSedePublica(bd.repos, slug);
      const fechas = rangoFechas(d.desde, d.hasta, MAX_DIAS_CONSULTA);
      const pedidos = aPedidos(d.servicios);
      const { motor } = await cargarMotor(bd.repos, {
        empresaId: sede.empresaId,
        sedeId: sede.id,
        desde: d.desde,
        hasta: d.hasta,
        pedidos,
        enLinea: true,
        ahora,
      });
      return huecosPorDia(motor, pedidos, fechas, { ahora, enLinea: true });
    },

    async reservar(slug: string, clave: string, d: Entrada<typeof ReservarEnLinea>) {
      const sedeInicial = await buscarSedePublica(bd.repos, slug);
      await limpiarVencidas(deps, sedeInicial.empresaId);
      const huella = seguridad.huella({ slug, cuerpo: d });
      let resultado: Awaited<ReturnType<typeof ejecutarReserva>>;
      try {
        resultado = await ejecutarReserva(slug, clave, huella, d);
      } catch (error) {
        if (error instanceof ErrorNegocio && error.codigo === 'YA_EXISTE')
          resultado = await ejecutarReserva(slug, clave, huella, d);
        else throw error;
      }
      if (resultado.creada) avisarCambio(deps, 'cita.creada', resultado.cita);
      return {
        reserva: resultado.reserva,
        enlaceGestion: resultado.enlaceGestion,
        tokenSesion: resultado.sesion.token,
        expiraEn: resultado.sesion.expiraEn,
      };
    },

    async pedirEnlace(slug: string, d: Entrada<typeof PedirEnlace>): Promise<void> {
      const sede = await buscarSedePublica(bd.repos, slug);
      const ahora = reloj.ahora();
      const cliente = await bd.repos.clientes.porCelular(sede.empresaId, d.celular);
      if (!cliente || !cliente.activo || !cliente.aceptaWhatsapp || !cliente.celular) return;
      const citas = await bd.repos.citas.listar({
        empresaId: sede.empresaId,
        sedeId: sede.id,
        clienteId: cliente.id,
        desde: ahora,
        incluirLibres: false,
      });
      const proxima = citas.find(
        (c) =>
          c.desde >= ahora &&
          c.estado !== 'finalizada' &&
          !(c.estado === 'pendiente_anticipo' && c.anticipoVenceEn !== null && c.anticipoVenceEn <= ahora),
      );
      if (!proxima) return;
      const enlace = await bd.transaccion((repos) => crearEnlace(repos, proxima.id, sede.slug, ahora));
      try {
        await notificador.enviar({
          canal: 'whatsapp',
          destino: cliente.celular,
          plantilla: 'enlace',
          datos: { nombre: cliente.nombre, enlace },
        });
      } catch (error) {
        console.error('Falló el envío del enlace de gestión', error);
      }
    },

    async canjearEnlace(token: string) {
      const ahora = reloj.ahora();
      const { reserva, sesion } = await bd.transaccion(async (repos) => {
        const resuelto = await repos.enlaces.usar(seguridad.hashToken(token), ahora);
        if (!resuelto) throw enlaceInvalido();
        const cita = await repos.citas.porId(resuelto.empresaId, resuelto.citaId);
        if (!cita) throw enlaceInvalido();
        const nuevaSesion = await crearSesionGestion(repos, cita.id, ahora);
        const reservaPublica = await aReservaPublica(repos, cita, ahora);
        return { reserva: reservaPublica, sesion: nuevaSesion };
      });
      return { reserva, tokenSesion: sesion.token, expiraEn: sesion.expiraEn };
    },

    async resolverSesion(token: string | undefined): Promise<EnlaceResuelto> {
      if (!token) throw enlaceInvalido();
      const resuelto = await bd.repos.enlaces.sesion(seguridad.hashToken(token), reloj.ahora());
      if (!resuelto) throw enlaceInvalido();
      return resuelto;
    },

    async obtenerReserva(sesion: EnlaceResuelto): Promise<ReservaPublica> {
      const ahora = reloj.ahora();
      const cita = await bd.repos.citas.porId(sesion.empresaId, sesion.citaId);
      if (!cita) throw enlaceInvalido();
      return aReservaPublica(bd.repos, cita, ahora);
    },

    async huecosGestion(sesion: EnlaceResuelto, q: Entrada<typeof ConsultaHuecosGestion>): Promise<RespuestaHuecos> {
      const ahora = reloj.ahora();
      const fechas = rangoFechas(q.desde, q.hasta, MAX_DIAS_CONSULTA);
      const cita = await bd.repos.citas.porId(sesion.empresaId, sesion.citaId);
      if (!cita) throw enlaceInvalido();
      const sede = await bd.repos.sedes.porId(sesion.empresaId, cita.sedeId);
      if (!sede) throw noEncontrado('la sede');
      if (!permisosDeCliente(cita, sede, ahora).modificable)
        throw new ErrorNegocio('NO_MODIFICABLE', 'Esta cita ya no se puede modificar en línea.');
      const pedidos = pedidosDe(cita);
      const { motor } = await cargarMotor(bd.repos, {
        empresaId: sesion.empresaId,
        sedeId: cita.sedeId,
        desde: q.desde,
        hasta: q.hasta,
        pedidos,
        excluirCitaId: cita.id,
        enLinea: true,
        ahora,
      });
      return huecosPorDia(motor, pedidos, fechas, { ahora, enLinea: true });
    },

    async mover(sesion: EnlaceResuelto, d: Entrada<typeof MoverReserva>): Promise<ReservaPublica> {
      await limpiarVencidas(deps, sesion.empresaId);
      const ahora = reloj.ahora();
      const { antes, despues, reserva } = await bd.transaccion(async (repos) => {
        const tomada = await repos.citas.tomar(sesion.empresaId, sesion.citaId, d.version);
        const sede = await repos.sedes.porId(sesion.empresaId, tomada.sedeId);
        if (!sede) throw noEncontrado('la sede');
        if (!permisosDeCliente(tomada, sede, ahora).modificable)
          throw new ErrorNegocio('NO_MODIFICABLE', 'Esta cita ya no se puede modificar en línea.');
        const pedidos = pedidosDe(tomada);
        const { motor } = await cargarMotor(repos, {
          empresaId: sesion.empresaId,
          sedeId: tomada.sedeId,
          desde: d.fecha,
          hasta: d.fecha,
          pedidos,
          excluirCitaId: tomada.id,
          enLinea: true,
          ahora,
        });
        const plan = conservar(motor.planear(pedidos, d.fecha, d.hora, { ahora, enLinea: true }), tomada);
        const conflictos = conflictosPublicos([
          ...plan.conflictos,
          ...(await conflictoDeCliente(repos, sesion.empresaId, tomada.cliente.id, plan, ahora, tomada.id)),
        ]);
        exigirSinConflictos(null, conflictos, false);
        await repos.citas.mover(tomada.id, { ...plan, servicios: asignados(plan) });
        await repos.citas.actualizar(tomada.id, { cambiosCliente: tomada.cambiosCliente + 1 });
        const actualizada = (await repos.citas.porId(sesion.empresaId, tomada.id))!;
        await repos.citas.anotar({
          citaId: tomada.id,
          usuarioId: null,
          accion: 'movida',
          deEstado: tomada.estado,
          aEstado: actualizada.estado,
          detalle: { desdeAnterior: tomada.desde.toISOString() },
          ocurridoEn: ahora,
        });
        await sincronizarAvisos(repos, actualizada, ahora, 'editada');
        const reservaPublica = await aReservaPublica(repos, actualizada, ahora, sede);
        return { antes: tomada, despues: actualizada, reserva: reservaPublica };
      });
      avisarCambio(deps, 'cita.actualizada', despues, { anterior: antes });
      return reserva;
    },

    async cancelar(sesion: EnlaceResuelto, d: Entrada<typeof CancelarReserva>): Promise<ReservaPublica> {
      const ahora = reloj.ahora();
      const { antes, despues, reserva } = await bd.transaccion(async (repos) => {
        const tomada = await repos.citas.tomar(sesion.empresaId, sesion.citaId, d.version);
        const sede = await repos.sedes.porId(sesion.empresaId, tomada.sedeId);
        if (!sede) throw noEncontrado('la sede');
        if (!permisosDeCliente(tomada, sede, ahora).cancelable)
          throw new ErrorNegocio('NO_CANCELABLE', 'Esta cita ya no se puede cancelar en línea.');
        const motivo = d.motivo || 'Cancelada por la clienta';
        await cancelarCita(repos, tomada, { motivo, por: 'cliente', ahora, horasLimite: sede.horasLimiteCambio });
        const cancelada = (await repos.citas.porId(sesion.empresaId, tomada.id))!;
        await repos.citas.anotar({
          citaId: tomada.id,
          usuarioId: null,
          accion: 'cancelada',
          deEstado: tomada.estado,
          aEstado: cancelada.estado,
          motivo,
          ocurridoEn: ahora,
        });
        await sincronizarAvisos(repos, cancelada, ahora, 'cancelada');
        const reservaPublica = await aReservaPublica(repos, cancelada, ahora, sede);
        return { antes: tomada, despues: cancelada, reserva: reservaPublica };
      });
      avisarCambio(deps, 'cita.cancelada', despues, { anterior: antes });
      return reserva;
    },
  };
};

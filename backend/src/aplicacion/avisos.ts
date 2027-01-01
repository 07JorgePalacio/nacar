import type { Canal } from '@nacar/contratos';
import { ESTADOS_LIBRES } from '@nacar/contratos';
import { sumarMinutos } from '../dominio/tiempo.ts';
import type { CitaGuardada } from './puertos/citas.ts';
import type { Deps, Repositorios } from './puertos/index.ts';

const RECORDATORIO_ANTES_MIN = 24 * 60;
const LOTE = 50;

/** Canales que la clienta aceptó y para los que dejó contacto. Sin permiso o sin contacto no hay aviso. */
const canalesDe = ({ cliente }: CitaGuardada): { canal: Canal; destino: string }[] => [
  ...(cliente.aceptaWhatsapp && cliente.celular ? [{ canal: 'whatsapp' as const, destino: cliente.celular }] : []),
  ...(cliente.aceptaCorreo && cliente.correo ? [{ canal: 'correo' as const, destino: cliente.correo }] : []),
];

/** Rehace los avisos pendientes según el estado actual de la cita. Se llama dentro de la transacción del cambio. */
export const sincronizarAvisos = async (
  repos: Repositorios,
  cita: CitaGuardada,
  ahora: Date,
  cambio: 'creada' | 'editada' | 'cancelada',
): Promise<void> => {
  await repos.avisos.anularPendientes(cita.id);
  const activa = !ESTADOS_LIBRES.includes(cita.estado) && cita.estado !== 'pendiente_anticipo';
  const recordar = sumarMinutos(cita.desde, -RECORDATORIO_ANTES_MIN);
  const base = { empresaId: cita.empresaId, citaId: cita.id };
  await repos.avisos.programar(
    canalesDe(cita).flatMap(({ canal }) => [
      ...(activa && cambio === 'creada'
        ? [{ ...base, canal, plantilla: 'confirmacion' as const, programadoPara: ahora }]
        : []),
      ...(activa && recordar > ahora
        ? [{ ...base, canal, plantilla: 'recordatorio' as const, programadoPara: recordar }]
        : []),
      ...(cambio === 'cancelada' ? [{ ...base, canal, plantilla: 'cancelacion' as const, programadoPara: ahora }] : []),
    ]),
  );
};

export const crearCasosAvisos = ({ bd, reloj, notificador }: Deps) => ({
  /** Envía los avisos vencidos. El permiso se comprueba otra vez al enviar: la clienta pudo retirarlo. */
  async enviarPendientes(): Promise<number> {
    return bd.transaccion(async (repos) => {
      let enviados = 0;
      for (const aviso of await repos.avisos.tomarPendientes(reloj.ahora(), LOTE)) {
        const cita = await repos.citas.porId(aviso.empresaId, aviso.citaId);
        const destino = cita && canalesDe(cita).find((c) => c.canal === aviso.canal)?.destino;
        if (!cita || !destino) {
          await repos.avisos.marcar(aviso.id, 'anulado');
          continue;
        }
        try {
          await notificador.enviar({
            canal: aviso.canal,
            destino,
            plantilla: aviso.plantilla,
            datos: { nombre: cita.cliente.nombre, desde: cita.desde.toISOString() },
          });
          await repos.avisos.marcar(aviso.id, 'enviado');
          enviados++;
        } catch {
          await repos.avisos.marcar(aviso.id, 'fallido');
        }
      }
      return enviados;
    });
  },
});

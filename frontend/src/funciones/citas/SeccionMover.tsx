import type { Cita } from '@nacar/contratos';
import { Clock } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ErrorApi, errorDeCampo } from '../../compartido/api.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo, Casilla } from '../../compartido/componentes/Campo.tsx';
import { Cargando, Fallo, ListaConflictos } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { SelectorHora } from '../../compartido/componentes/SelectorHora.tsx';
import { aLocal, sumarDias, textoDuracion, textoHora } from '../../compartido/fechas.ts';
import { useEditarCita, useHuecos, useVistaPreviaCita } from './hooks.ts';

type Props = {
  cita: Cita;
  zona: string;
  puedeForzar: boolean;
  alTerminar: () => void;
  alCancelar: () => void;
  alConflictoVersion: () => void;
};

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Mueve fecha y hora de una cita consultando huecos y vista previa excluyendo la cita actual. */
export const SeccionMover = ({ cita, zona, puedeForzar, alTerminar, alCancelar, alConflictoVersion }: Props) => {
  const notificar = useNotas();
  const inicial = aLocal(cita.desde, zona);
  const [fecha, setFecha] = useState(inicial.fecha);
  const [hora, setHora] = useState(inicial.hora);
  const [verHuecos, setVerHuecos] = useState(false);
  const [forzar, setForzar] = useState(false);

  const mutEditar = useEditarCita(cita.id);
  const fechaValida = FECHA_RE.test(fecha);
  const horaValida = HORA_RE.test(hora);

  const servicios = useMemo(
    () =>
      cita.servicios.map((s) => ({
        servicioId: s.servicioId,
        profesionalId: s.profesionalFija ? s.profesionalId : null,
      })),
    [cita.servicios],
  );

  const pedidoHuecos = useMemo(
    () =>
      verHuecos && fechaValida
        ? {
            sedeId: cita.sedeId,
            desde: fecha,
            hasta: sumarDias(fecha, 6),
            servicios,
            excluirCitaId: cita.id,
          }
        : null,
    [verHuecos, fechaValida, cita.sedeId, cita.id, fecha, servicios],
  );
  const consultaHuecos = useHuecos(pedidoHuecos);

  const pedidoVistaPrevia = useMemo(
    () =>
      fechaValida && horaValida
        ? {
            sedeId: cita.sedeId,
            fecha,
            hora,
            clienteId: cita.cliente.id,
            servicios,
            excluirCitaId: cita.id,
          }
        : null,
    [fechaValida, horaValida, cita.sedeId, cita.cliente.id, cita.id, fecha, hora, servicios],
  );
  const consultaVistaPrevia = useVistaPreviaCita(pedidoVistaPrevia);

  const vp = consultaVistaPrevia.data;
  const puedeGuardar = (() => {
    if (!fechaValida || !horaValida || !vp) return false;
    if (vp.disponible) return true;
    return vp.forzable && puedeForzar && forzar;
  })();

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!puedeGuardar) return;
    mutEditar.mutate(
      {
        version: cita.version,
        fecha,
        hora,
        ...(forzar ? { forzar: true } : {}),
      },
      {
        onSuccess: () => {
          notificar('Cita movida');
          alTerminar();
        },
        onError: (err) => {
          if (err instanceof ErrorApi && err.codigo === 'CAMBIOS_PENDIENTES') alConflictoVersion();
        },
      },
    );
  };

  const conflictosError =
    mutEditar.error instanceof ErrorApi && mutEditar.error.cuerpo.conflictos?.length
      ? mutEditar.error.cuerpo.conflictos
      : null;

  return (
    <form onSubmit={enviar} className="border-linea bg-fondo rounded-pieza grid gap-4 border p-4">
      <h3 className="font-bold">Mover cita</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Campo
          etiqueta="Nueva fecha"
          type="date"
          value={fecha}
          onChange={(e) => {
            setFecha(e.target.value);
            setForzar(false);
            mutEditar.reset();
          }}
          error={errorDeCampo(mutEditar.error, 'fecha')}
        />
        <Campo
          etiqueta="Nueva hora"
          type="time"
          value={hora}
          onChange={(e) => {
            setHora(e.target.value);
            setForzar(false);
            mutEditar.reset();
          }}
          error={errorDeCampo(mutEditar.error, 'hora')}
        />
      </div>

      <div>
        <Boton tipo="secundario" disabled={!fechaValida} onClick={() => setVerHuecos((v) => !v)}>
          <Clock aria-hidden size={18} />
          {verHuecos ? 'Ocultar horas libres' : 'Ver horas libres'}
        </Boton>
      </div>

      {verHuecos && (
        <div className="border-linea bg-papel rounded-pieza border p-3">
          {consultaHuecos.error ? (
            <Fallo error={consultaHuecos.error} reintentar={() => void consultaHuecos.refetch()} />
          ) : consultaHuecos.isPending || !consultaHuecos.data ? (
            <Cargando texto="Buscando horas libres…" />
          ) : (
            <SelectorHora
              dias={consultaHuecos.data.dias}
              elegido={null}
              alElegir={(h) => {
                setFecha(h.fecha);
                setHora(h.hora);
                setVerHuecos(false);
                setForzar(false);
                mutEditar.reset();
              }}
            />
          )}
        </div>
      )}

      {consultaVistaPrevia.error ? (
        <Fallo error={consultaVistaPrevia.error} reintentar={() => void consultaVistaPrevia.refetch()} />
      ) : consultaVistaPrevia.isPending && pedidoVistaPrevia ? (
        <p role="status" className="text-tenue text-sm">
          Revisando disponibilidad…
        </p>
      ) : vp ? (
        <div className="grid gap-2">
          <p className="text-sm font-medium">
            Nuevo horario hasta las {textoHora(aLocal(vp.hasta, zona).hora)} ({textoDuracion(vp.duracionMin)})
          </p>
          {vp.conflictos.length > 0 && <ListaConflictos conflictos={vp.conflictos} />}
          {vp.conflictos.length > 0 && vp.forzable && puedeForzar && (
            <Casilla
              etiqueta="Agendar aunque haya avisos"
              checked={forzar}
              onChange={(e) => setForzar(e.target.checked)}
            />
          )}
        </div>
      ) : null}

      {mutEditar.error && !(mutEditar.error instanceof ErrorApi && mutEditar.error.codigo === 'CAMBIOS_PENDIENTES') && (
        <div className="grid gap-2">
          <Fallo error={mutEditar.error} />
          {conflictosError && <ListaConflictos conflictos={conflictosError} />}
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Boton tipo="secundario" onClick={alCancelar}>
          Volver
        </Boton>
        <Boton type="submit" ocupado={mutEditar.isPending} disabled={!puedeGuardar}>
          Guardar nuevo horario
        </Boton>
      </div>
    </form>
  );
};

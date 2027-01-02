import { useState } from 'react';
import { ConDatos } from '../../compartido/componentes/Estados.tsx';
import { textoInstante } from '../../compartido/fechas.ts';
import { ESTADOS } from '../../compartido/textos.ts';
import { useHistorialCita } from './hooks.ts';

const ACCIONES: Record<string, string> = {
  creada: 'Cita agendada',
  anticipo_vencido: 'Venció el plazo del anticipo',
  crear: 'Cita agendada',
  editada: 'Cita editada',
  editar: 'Cita editada',
  movida: 'Horario movido',
  estado: 'Cambio de estado',
  cambiar_estado: 'Cambio de estado',
  cancelada: 'Cita cancelada',
  cancelar: 'Cita cancelada',
  restaurada: 'Cita restaurada',
  restaurar: 'Cita restaurada',
  reabierta: 'Cita reabierta',
  reabrir: 'Cita reabierta',
  pago: 'Pago registrado',
  pago_anulado: 'Pago anulado',
};

type Props = {
  citaId: string;
  zona: string;
};

/** Historial plegado de cambios de la cita en lenguaje claro. */
export const SeccionHistorial = ({ citaId, zona }: Props) => {
  const [abierto, setAbierto] = useState(false);
  const consulta = useHistorialCita(citaId, abierto);

  return (
    <details className="border-linea rounded-pieza border p-3" onToggle={(e) => setAbierto(e.currentTarget.open)}>
      <summary className="min-h-11 flex items-center font-semibold">Historial de cambios</summary>
      {abierto && (
        <div className="mt-3">
          <ConDatos consulta={consulta}>
            {(movimientos) =>
              movimientos.length === 0 ? (
                <p className="text-tenue text-sm">No hay movimientos registrados.</p>
              ) : (
                <ol className="grid gap-3">
                  {movimientos.map((m) => {
                    const titulo = ACCIONES[m.accion] ?? m.accion;
                    const cambioEstado =
                      m.deEstado && m.aEstado
                        ? `${ESTADOS[m.deEstado]} → ${ESTADOS[m.aEstado]}`
                        : m.aEstado
                          ? ESTADOS[m.aEstado]
                          : null;
                    return (
                      <li key={m.id} className="border-linea border-l-2 pl-3 text-sm">
                        <p className="font-medium">
                          {titulo}
                          {cambioEstado && <span className="text-tenue font-normal"> · {cambioEstado}</span>}
                        </p>
                        <p className="text-tenue text-xs">
                          {m.usuario ?? 'Sistema'} · {textoInstante(m.ocurridoEn, zona)}
                        </p>
                        {m.motivo && <p className="mt-1">Motivo: {m.motivo}</p>}
                      </li>
                    );
                  })}
                </ol>
              )
            }
          </ConDatos>
        </div>
      )}
    </details>
  );
};

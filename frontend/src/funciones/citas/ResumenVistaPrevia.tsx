import type { Recurso, Servicio, VistaPrevia } from '@nacar/contratos';
import { Casilla } from '../../compartido/componentes/Campo.tsx';
import { Fallo, ListaConflictos } from '../../compartido/componentes/Estados.tsx';
import { aLocal, textoDuracion, textoHora } from '../../compartido/fechas.ts';
import { cop } from '../../compartido/textos.ts';

type Props = {
  vistaPrevia: VistaPrevia | undefined;
  cargando: boolean;
  error: unknown;
  reintentar: () => void;
  zona: string;
  servicios: Servicio[];
  recursos: Recurso[];
  puedeForzar: boolean;
  forzar: boolean;
  alCambiarForzar: (valor: boolean) => void;
};

/** Muestra la vista previa calculada por la API: hora fin, profesionales, precio, anticipo y conflictos. */
export const ResumenVistaPrevia = ({
  vistaPrevia,
  cargando,
  error,
  reintentar,
  zona,
  servicios,
  recursos,
  puedeForzar,
  forzar,
  alCambiarForzar,
}: Props) => {
  if (error) return <Fallo error={error} reintentar={reintentar} />;
  if (cargando)
    return (
      <p role="status" className="text-tenue text-sm">
        Revisando disponibilidad y precio…
      </p>
    );
  if (!vistaPrevia) return null;

  const horaFin = textoHora(aLocal(vistaPrevia.hasta, zona).hora);
  const nombreServicio = (id: string) => servicios.find((s) => s.id === id)?.nombre ?? 'Servicio';
  const nombreProfesional = (id: string | null) =>
    id ? (recursos.find((r) => r.id === id)?.nombre ?? 'Por asignar') : 'Por asignar';

  return (
    <section aria-label="Resumen de la cita" className="bg-fondo border-linea rounded-pieza grid gap-3 border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">
          Termina a las {horaFin}{' '}
          <span className="text-tenue font-normal">({textoDuracion(vistaPrevia.duracionMin)})</span>
        </p>
        <p className="text-lg font-bold">{cop(vistaPrevia.precioTotalCop)}</p>
      </div>
      <ul className="grid gap-1 text-sm">
        {vistaPrevia.servicios.map((s) => (
          <li key={s.servicioId} className="flex flex-wrap justify-between gap-2">
            <span>
              {nombreServicio(s.servicioId)} · <span className="text-tenue">{nombreProfesional(s.profesionalId)}</span>
            </span>
            <span className="font-medium">{cop(s.precioCop)}</span>
          </li>
        ))}
      </ul>
      <p className="text-tenue text-sm">
        Anticipo:{' '}
        <strong className="text-tinta">
          {vistaPrevia.anticipoCop > 0 ? cop(vistaPrevia.anticipoCop) : 'Sin anticipo'}
        </strong>
      </p>
      {vistaPrevia.conflictos.length > 0 && <ListaConflictos conflictos={vistaPrevia.conflictos} />}
      {vistaPrevia.conflictos.length > 0 && vistaPrevia.forzable && puedeForzar && (
        <Casilla
          etiqueta="Agendar aunque haya avisos"
          checked={forzar}
          onChange={(e) => alCambiarForzar(e.target.checked)}
        />
      )}
    </section>
  );
};

import type { Hueco, NegocioPublico } from '@nacar/contratos';
import { textoDuracion, textoFecha, textoHora } from '../../compartido/fechas.ts';
import { cop } from '../../compartido/textos.ts';
import { totalesDeServicios } from './estadoReserva.ts';

type Props = {
  negocio: NegocioPublico;
  servicioIds: string[];
  profesionalId: string | null;
  hueco: Hueco | null;
};

export const ResumenReserva = ({ negocio, servicioIds, profesionalId, hueco }: Props) => {
  const { servicios, duracionMin, precioTotalCop, anticipoCop } = totalesDeServicios(negocio, servicioIds);
  const profesional = profesionalId
    ? (negocio.profesionales.find((p) => p.id === profesionalId)?.nombre ?? 'Cualquiera disponible')
    : 'Cualquiera disponible';

  return (
    <aside aria-label="Resumen de tu reserva" className="border-linea bg-papel rounded-pieza grid gap-3 border p-4">
      <h2 className="text-base font-bold">Tu reserva</h2>

      <dl className="grid gap-2 text-sm">
        <div className="grid gap-1">
          <dt className="text-tenue font-medium">Servicios</dt>
          <dd>
            {servicios.length > 0 ? (
              <ul className="grid gap-1">
                {servicios.map((s) => (
                  <li key={s.id} className="flex justify-between gap-2">
                    <span>{s.nombre}</span>
                    <span className="shrink-0 font-medium">{cop(s.precioCop)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-tenue">Por elegir</span>
            )}
          </dd>
        </div>

        <div className="flex justify-between gap-2">
          <dt className="text-tenue font-medium">Profesional</dt>
          <dd className="text-right font-medium">{profesional}</dd>
        </div>

        <div className="flex justify-between gap-2">
          <dt className="text-tenue font-medium">Fecha y hora</dt>
          <dd className="text-right font-medium">
            {hueco ? `${textoFecha(hueco.fecha)}, ${textoHora(hueco.hora)}` : 'Por elegir'}
          </dd>
        </div>

        {duracionMin > 0 && (
          <div className="flex justify-between gap-2">
            <dt className="text-tenue font-medium">Duración</dt>
            <dd className="text-right">{textoDuracion(duracionMin)}</dd>
          </div>
        )}
      </dl>

      <div className="border-linea grid gap-1 border-t pt-3 text-sm">
        <div className="flex justify-between gap-2 text-base font-bold">
          <span>Total</span>
          <span>{cop(precioTotalCop)}</span>
        </div>
        <div className="text-tenue flex justify-between gap-2">
          <span>Anticipo</span>
          <span className="font-semibold">{anticipoCop > 0 ? cop(anticipoCop) : 'No requiere'}</span>
        </div>
      </div>
    </aside>
  );
};

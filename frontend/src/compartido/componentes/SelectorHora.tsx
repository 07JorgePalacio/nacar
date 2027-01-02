import type { Hueco, RespuestaHuecos } from '@nacar/contratos';
import { useId, useState } from 'react';
import { textoFecha, textoHora } from '../fechas.ts';

const PARTES = [
  { nombre: 'Mañana', incluye: (hora: string) => hora < '12:00' },
  { nombre: 'Tarde', incluye: (hora: string) => hora >= '12:00' && hora < '18:00' },
  { nombre: 'Noche', incluye: (hora: string) => hora >= '18:00' },
];
const OPCION =
  'rounded-pieza border-linea relative has-checked:border-mar has-checked:bg-mar cursor-pointer border text-center has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2';

type Props = {
  dias: RespuestaHuecos['dias'];
  /** Hueco elegido. Se compara por su instante. */
  elegido: Pick<Hueco, 'desde'> | null;
  alElegir: (hueco: Hueco) => void;
};
/** Elige día y hora entre las horas libres que envió la API. Lo usan el panel y el portal. */
export const SelectorHora = ({ dias, elegido, alElegir }: Props) => {
  const id = useId();
  const [visto, setVisto] = useState<string | null>(null);
  const dia =
    dias.find((d) => d.fecha === visto) ??
    dias.find((d) => d.huecos.some((h) => h.desde === elegido?.desde)) ??
    dias.find((d) => d.disponible);
  if (!dia) return <p role="status">No hay horas libres en estas fechas.</p>;
  return (
    // `contain-inline-size`: la fila de días se desplaza sola y no ensancha la página en celulares.
    <div className="grid grid-cols-1 gap-4 contain-inline-size">
      <fieldset className="min-w-0">
        <legend className="mb-2 font-semibold">Día</legend>
        <div className="flex gap-2 overflow-x-auto p-1">
          {dias.map((d) => (
            <label key={d.fecha} className={`${OPCION} min-w-16 shrink-0 p-2 ${d.disponible ? '' : 'opacity-50'}`}>
              <input
                type="radio"
                name={`${id}-dia`}
                className="sr-only"
                disabled={!d.disponible}
                checked={d.fecha === dia.fecha}
                onChange={() => setVisto(d.fecha)}
                aria-label={`${textoFecha(d.fecha)}${d.disponible ? '' : ', sin horas libres'}`}
              />
              <span aria-hidden className="block text-sm">
                {textoFecha(d.fecha, { weekday: 'short' })}
              </span>
              <span aria-hidden className="block text-lg font-bold">
                {textoFecha(d.fecha, { day: 'numeric' })}
              </span>
              <span aria-hidden className="block text-xs">
                {d.disponible ? textoFecha(d.fecha, { month: 'short' }) : 'Lleno'}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {PARTES.map(({ nombre, incluye }) => {
        const huecos = dia.huecos.filter((h) => incluye(h.hora));
        if (huecos.length === 0) return null;
        return (
          <fieldset key={nombre} className="min-w-0">
            <legend className="mb-2 font-semibold">{nombre}</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {huecos.map((h) => (
                <label key={h.desde} className={`${OPCION} grid min-h-11 place-items-center px-2`}>
                  <input
                    type="radio"
                    name={`${id}-hora`}
                    className="sr-only"
                    checked={h.desde === elegido?.desde}
                    onChange={() => alElegir(h)}
                  />
                  {textoHora(h.hora)}
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
};

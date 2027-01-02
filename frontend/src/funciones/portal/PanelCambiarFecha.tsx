import type { Hueco, ReservaPublica } from '@nacar/contratos';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Cargando, Fallo } from '../../compartido/componentes/Estados.tsx';
import { SelectorHora } from '../../compartido/componentes/SelectorHora.tsx';
import { hoy, sumarDias, textoFecha, textoHora, textoInstante } from '../../compartido/fechas.ts';
import { useHuecosGestion } from './hooks.ts';

type Props = {
  reserva: ReservaPublica;
  enviando: boolean;
  errorApi: unknown;
  alConfirmar: (hueco: Hueco) => void;
  alCancelar: () => void;
};

export const PanelCambiarFecha = ({ reserva, enviando, errorApi, alConfirmar, alCancelar }: Props) => {
  const [semanaOffset, setSemanaOffset] = useState(0);
  const [hueco, setHueco] = useState<Hueco | null>(null);

  const fechaHoy = hoy(reserva.zonaHoraria);
  const desde = sumarDias(fechaHoy, semanaOffset * 7);
  const hasta = sumarDias(desde, 6);
  const huecos = useHuecosGestion(desde, hasta, true);
  const semanaLlena = huecos.data !== undefined && huecos.data.dias.every((d) => !d.disponible);

  const textoCambios =
    reserva.cambiosRestantes === 1
      ? 'Te queda 1 cambio disponible.'
      : `Te quedan ${reserva.cambiosRestantes} cambios disponibles.`;

  return (
    <section aria-label="Cambiar fecha" className="border-linea bg-papel rounded-pieza grid gap-4 border p-5">
      <div className="grid gap-1">
        <h2 className="text-xl font-bold">Elige nueva fecha y hora</h2>
        <p className="text-tenue text-sm">{textoCambios}</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Boton
          tipo="secundario"
          disabled={semanaOffset === 0}
          onClick={() => {
            setSemanaOffset((n) => Math.max(0, n - 1));
            setHueco(null);
          }}
        >
          <ChevronLeft aria-hidden size={18} />
          Semana anterior
        </Boton>
        <p className="text-sm font-semibold">
          {textoFecha(desde, { day: 'numeric', month: 'short' })} –{' '}
          {textoFecha(hasta, { day: 'numeric', month: 'short' })}
        </p>
        <Boton
          tipo="secundario"
          onClick={() => {
            setSemanaOffset((n) => n + 1);
            setHueco(null);
          }}
        >
          Semana siguiente
          <ChevronRight aria-hidden size={18} />
        </Boton>
      </div>

      {huecos.isPending && <Cargando texto="Buscando horas libres…" />}
      {huecos.error && !huecos.data && <Fallo error={huecos.error} reintentar={() => void huecos.refetch()} />}

      {huecos.data && semanaLlena && (
        <div role="status" className="border-linea bg-fondo rounded-pieza grid gap-3 border p-4 text-center">
          <p className="font-semibold">No hay horas libres esta semana.</p>
          <div>
            <Boton
              tipo="secundario"
              onClick={() => {
                setSemanaOffset((n) => n + 1);
                setHueco(null);
              }}
            >
              Ver semana siguiente
            </Boton>
          </div>
        </div>
      )}

      {huecos.data && !semanaLlena && (
        <SelectorHora key={desde} dias={huecos.data.dias} elegido={hueco} alElegir={setHueco} />
      )}

      {hueco && (
        <div className="bg-mar-claro/60 border-mar/30 rounded-pieza grid gap-2 border p-4 text-sm">
          <p className="font-bold">Revisa el cambio</p>
          <div className="grid gap-1 sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-3">
            <div>
              <span className="text-tenue block text-xs font-semibold uppercase">Antes</span>
              <span className="font-medium">{textoInstante(reserva.desde, reserva.zonaHoraria)}</span>
            </div>
            <ArrowRight aria-hidden size={16} className="text-mar hidden sm:block" />
            <div>
              <span className="text-tenue block text-xs font-semibold uppercase">Después</span>
              <span className="font-semibold">
                {textoFecha(hueco.fecha)}, {textoHora(hueco.hora)}
              </span>
            </div>
          </div>
        </div>
      )}

      {errorApi !== null && errorApi !== undefined && <Fallo error={errorApi} />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Boton tipo="secundario" onClick={alCancelar}>
          Volver
        </Boton>
        <Boton disabled={!hueco} ocupado={enviando} onClick={() => hueco && alConfirmar(hueco)}>
          Confirmar cambio
        </Boton>
      </div>
    </section>
  );
};

import type { Hueco, NegocioPublico } from '@nacar/contratos';
import { ChevronLeft, ChevronRight, CircleAlert } from 'lucide-react';
import type { RefObject } from 'react';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Cargando, Fallo } from '../../compartido/componentes/Estados.tsx';
import { SelectorHora } from '../../compartido/componentes/SelectorHora.tsx';
import { hoy, textoFecha } from '../../compartido/fechas.ts';
import { rangoSemana } from './estadoReserva.ts';
import { useHuecosPublicos } from './hooks.ts';

type Props = {
  slug: string;
  negocio: NegocioPublico;
  servicioIds: string[];
  profesionalId: string | null;
  semanaOffset: number;
  hueco: Hueco | null;
  avisoHora: string | null;
  tituloRef: RefObject<HTMLHeadingElement | null>;
  alCambiarSemana: (offset: number) => void;
  alElegirHueco: (hueco: Hueco) => void;
  alVolver: () => void;
  alContinuar: () => void;
};

export const PasoFechaHora = ({
  slug,
  negocio,
  servicioIds,
  profesionalId,
  semanaOffset,
  hueco,
  avisoHora,
  tituloRef,
  alCambiarSemana,
  alElegirHueco,
  alVolver,
  alContinuar,
}: Props) => {
  const fechaHoy = hoy(negocio.sede.zonaHoraria);
  const { desde, hasta, puedeAnterior, puedeSiguiente } = rangoSemana(
    fechaHoy,
    semanaOffset,
    negocio.sede.anticipacionMaximaDias,
  );
  const serviciosConsulta = servicioIds.map((servicioId) => ({ servicioId, profesionalId }));
  const huecos = useHuecosPublicos(slug, desde, hasta, serviciosConsulta, true);

  const semanaLlena = huecos.data !== undefined && huecos.data.dias.every((d) => !d.disponible);

  return (
    <section className="grid gap-5">
      <h2 ref={tituloRef} tabIndex={-1} className="text-xl font-bold outline-none">
        Cuándo
      </h2>

      {avisoHora && (
        <div role="alert" className="bg-ambar-claro text-ambar rounded-pieza flex items-start gap-2.5 p-3 font-medium">
          <CircleAlert aria-hidden size={20} className="mt-0.5 shrink-0" />
          <span>{avisoHora}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Boton tipo="secundario" disabled={!puedeAnterior} onClick={() => alCambiarSemana(semanaOffset - 1)}>
          <ChevronLeft aria-hidden size={18} />
          Semana anterior
        </Boton>
        <p className="text-sm font-semibold">
          {textoFecha(desde, { day: 'numeric', month: 'short' })} –{' '}
          {textoFecha(hasta, { day: 'numeric', month: 'short' })}
        </p>
        <Boton tipo="secundario" disabled={!puedeSiguiente} onClick={() => alCambiarSemana(semanaOffset + 1)}>
          Semana siguiente
          <ChevronRight aria-hidden size={18} />
        </Boton>
      </div>

      {huecos.isPending && <Cargando texto="Buscando horas libres…" />}
      {huecos.error && !huecos.data && <Fallo error={huecos.error} reintentar={() => void huecos.refetch()} />}

      {huecos.data && semanaLlena && (
        <div role="status" className="border-linea bg-papel rounded-pieza grid gap-3 border p-5 text-center">
          <p className="font-semibold">No hay horas libres esta semana.</p>
          {puedeSiguiente ? (
            <div>
              <Boton tipo="secundario" onClick={() => alCambiarSemana(semanaOffset + 1)}>
                Ver semana siguiente
              </Boton>
            </div>
          ) : (
            <p className="text-tenue text-sm">
              Llegaste al límite de anticipación de {negocio.sede.anticipacionMaximaDias} días.
            </p>
          )}
        </div>
      )}

      {huecos.data && !semanaLlena && (
        <SelectorHora key={desde} dias={huecos.data.dias} elegido={hueco} alElegir={alElegirHueco} />
      )}

      <div className="flex items-center justify-between gap-3">
        <Boton tipo="secundario" onClick={alVolver}>
          Volver
        </Boton>
        <Boton onClick={alContinuar} disabled={!hueco}>
          Continuar
        </Boton>
      </div>
    </section>
  );
};

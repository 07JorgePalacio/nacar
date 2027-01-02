import type { NegocioPublico } from '@nacar/contratos';
import { Check } from 'lucide-react';
import { useId, type RefObject } from 'react';
import { Boton } from '../../compartido/componentes/Boton.tsx';

type Props = {
  profesionales: NegocioPublico['profesionales'];
  profesionalId: string | null;
  tituloRef: RefObject<HTMLHeadingElement | null>;
  alElegir: (profesionalId: string | null) => void;
  alVolver: () => void;
  alContinuar: () => void;
};

export const PasoProfesional = ({
  profesionales,
  profesionalId,
  tituloRef,
  alElegir,
  alVolver,
  alContinuar,
}: Props) => {
  const grupoId = useId();
  const opciones: { id: string | null; nombre: string; detalle?: string }[] = [
    { id: null, nombre: 'Cualquiera disponible', detalle: 'Más opciones de horario' },
    ...profesionales.map((p) => ({ id: p.id, nombre: p.nombre })),
  ];

  return (
    <section className="grid gap-5">
      <h2 ref={tituloRef} tabIndex={-1} className="text-xl font-bold outline-none">
        Con quién
      </h2>

      <fieldset className="grid gap-2.5">
        <legend className="sr-only">Elige profesional</legend>
        {opciones.map((opcion) => {
          const marcada = profesionalId === opcion.id;
          return (
            <label
              key={opcion.id ?? 'cualquiera'}
              className={`rounded-pieza relative flex min-h-14 cursor-pointer items-center justify-between gap-3 border p-4 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${
                marcada ? 'border-mar bg-mar-claro/60 ring-mar ring-1' : 'border-linea bg-papel hover:border-mar/50'
              }`}
            >
              <input
                type="radio"
                name={grupoId}
                className="sr-only"
                checked={marcada}
                onChange={() => alElegir(opcion.id)}
              />
              <span className="grid">
                <span className="font-semibold">{opcion.nombre}</span>
                {opcion.detalle && <span className="text-tenue text-sm">{opcion.detalle}</span>}
              </span>
              {marcada && <Check aria-hidden size={18} className="text-mar shrink-0" />}
            </label>
          );
        })}
      </fieldset>

      <div className="flex items-center justify-between gap-3">
        <Boton tipo="secundario" onClick={alVolver}>
          Volver
        </Boton>
        <Boton onClick={alContinuar}>Continuar</Boton>
      </div>
    </section>
  );
};

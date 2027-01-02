import type { AlcanceSerie, Cita } from '@nacar/contratos';
import { useId, useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { ErrorApi, errorDeCampo } from '../../compartido/api.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { AreaTexto } from '../../compartido/componentes/Campo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';
import { useCancelarCita, useCancelarSerie } from './hooks.ts';

type Alcance = z.infer<typeof AlcanceSerie>;

type Props = {
  cita: Cita;
  alTerminar: (mensaje: string) => void;
  alCancelar: () => void;
  alConflictoVersion: () => void;
};

const ALCANCES: { valor: Alcance; etiqueta: string }[] = [
  { valor: 'una', etiqueta: 'Solo esta' },
  { valor: 'esta_y_siguientes', etiqueta: 'Esta y las siguientes' },
  { valor: 'todas', etiqueta: 'Todas' },
];

/** Cancela una cita única o una serie eligiendo motivo, quién cancela y alcance si aplica. */
export const SeccionCancelar = ({ cita, alTerminar, alCancelar, alConflictoVersion }: Props) => {
  const id = useId();
  const [motivo, setMotivo] = useState('');
  const [por, setPor] = useState<'cliente' | 'negocio' | null>(null);
  const [alcance, setAlcance] = useState<Alcance | null>(null);

  const mutCancelar = useCancelarCita(cita.id);
  const mutCancelarSerie = useCancelarSerie();
  const esSerie = cita.serieId !== null;
  const error = esSerie ? mutCancelarSerie.error : mutCancelar.error;
  const ocupado = mutCancelar.isPending || mutCancelarSerie.isPending;

  const puedeEnviar = motivo.trim().length > 0 && por !== null && (!esSerie || alcance !== null);

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!puedeEnviar || por === null) return;

    if (esSerie && cita.serieId && alcance) {
      mutCancelarSerie.mutate(
        {
          serieId: cita.serieId,
          datos: { citaId: cita.id, alcance, motivo: motivo.trim(), por },
        },
        {
          onSuccess: (res) => {
            alTerminar(res.canceladas.length === 1 ? 'Cita cancelada' : `Se cancelaron ${res.canceladas.length} citas`);
          },
          onError: (err) => {
            if (err instanceof ErrorApi && err.codigo === 'CAMBIOS_PENDIENTES') alConflictoVersion();
          },
        },
      );
      return;
    }

    mutCancelar.mutate(
      { version: cita.version, motivo: motivo.trim(), por },
      {
        onSuccess: () => alTerminar('Cita cancelada'),
        onError: (err) => {
          if (err instanceof ErrorApi && err.codigo === 'CAMBIOS_PENDIENTES') alConflictoVersion();
        },
      },
    );
  };

  return (
    <form onSubmit={enviar} className="border-coral/40 bg-coral-claro/30 rounded-pieza grid gap-4 border p-4">
      <h3 className="font-bold">Cancelar cita</h3>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold">Quién cancela</legend>
        <div className="flex flex-wrap gap-3">
          {(
            [
              { valor: 'cliente', etiqueta: 'Clienta' },
              { valor: 'negocio', etiqueta: 'Negocio' },
            ] as const
          ).map((op) => (
            <label
              key={op.valor}
              className={`rounded-pieza border-linea flex min-h-11 cursor-pointer items-center gap-2 border px-3 ${por === op.valor ? 'border-mar bg-mar text-white' : 'bg-papel'}`}
            >
              <input
                type="radio"
                name={`${id}-por`}
                checked={por === op.valor}
                onChange={() => setPor(op.valor)}
                className="accent-mar"
              />
              <span>{op.etiqueta}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {esSerie && (
        <fieldset className="grid gap-2">
          <legend className="text-sm font-semibold">Qué citas cancelar</legend>
          <div className="grid gap-2">
            {ALCANCES.map((op) => (
              <label
                key={op.valor}
                className={`rounded-pieza border-linea flex min-h-11 cursor-pointer items-center gap-2 border px-3 ${alcance === op.valor ? 'border-mar bg-mar-claro font-semibold' : 'bg-papel'}`}
              >
                <input
                  type="radio"
                  name={`${id}-alcance`}
                  checked={alcance === op.valor}
                  onChange={() => setAlcance(op.valor)}
                  className="accent-mar"
                />
                <span>{op.etiqueta}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <AreaTexto
        etiqueta="Motivo de cancelación"
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        error={errorDeCampo(error, 'motivo')}
      />

      {error && !(error instanceof ErrorApi && error.codigo === 'CAMBIOS_PENDIENTES') && <Fallo error={error} />}

      <div className="flex flex-wrap justify-end gap-2">
        <Boton tipo="secundario" onClick={alCancelar}>
          Volver
        </Boton>
        <Boton type="submit" tipo="peligro" ocupado={ocupado} disabled={!puedeEnviar}>
          Confirmar cancelación
        </Boton>
      </div>
    </form>
  );
};

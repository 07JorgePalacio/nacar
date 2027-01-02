import { useState } from 'react';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { AreaTexto } from '../../compartido/componentes/Campo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';

type Props = {
  enviando: boolean;
  errorApi: unknown;
  alConfirmar: (motivo: string) => void;
  alVolver: () => void;
};

export const PanelCancelar = ({ enviando, errorApi, alConfirmar, alVolver }: Props) => {
  const [motivo, setMotivo] = useState('');

  return (
    <section aria-label="Cancelar reserva" className="border-linea bg-papel rounded-pieza grid gap-4 border p-5">
      <div className="grid gap-1">
        <h2 className="text-xl font-bold">¿Seguro que quieres cancelar?</h2>
        <p className="text-tenue text-sm">Liberaremos tu espacio en la agenda.</p>
      </div>

      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          alConfirmar(motivo.trim());
        }}
      >
        <AreaTexto
          etiqueta="Motivo (opcional)"
          name="motivo"
          maxLength={300}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
        />

        {errorApi !== null && errorApi !== undefined && <Fallo error={errorApi} />}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Boton tipo="secundario" onClick={alVolver}>
            Volver
          </Boton>
          <Boton type="submit" tipo="peligro" ocupado={enviando}>
            Confirmar cancelación
          </Boton>
        </div>
      </form>
    </section>
  );
};

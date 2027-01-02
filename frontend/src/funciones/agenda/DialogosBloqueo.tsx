import type { Bloqueo, Recurso } from '@nacar/contratos';
import { useState, type FormEvent } from 'react';
import { errorDeCampo } from '../../compartido/api.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo, Seleccion } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { aLocal, textoFecha, textoHora } from '../../compartido/fechas.ts';
import { useCrearBloqueo, useEliminarBloqueo } from './hooks.ts';

const TIPO_RECURSO: Record<Recurso['tipo'], string> = {
  profesional: 'Profesional',
  cabina: 'Cabina',
  equipo: 'Equipo',
};

type PropsCrear = {
  recursos: Recurso[];
  fechaInicial: string;
  profesionalFijoId?: string | null;
  alCerrar: () => void;
};

export const DialogoBloquear = ({ recursos, fechaInicial, profesionalFijoId, alCerrar }: PropsCrear) => {
  const notificar = useNotas();
  const crear = useCrearBloqueo();
  const recursoFijo = profesionalFijoId ? recursos.find((r) => r.id === profesionalFijoId) : undefined;

  const [recursoId, setRecursoId] = useState(profesionalFijoId ?? recursos[0]?.id ?? '');
  const [fecha, setFecha] = useState(fechaInicial);
  const [desde, setDesde] = useState('09:00');
  const [hasta, setHasta] = useState('10:00');
  const [motivo, setMotivo] = useState('');
  const [errorHoras, setErrorHoras] = useState<string | undefined>();

  const alEnviar = (e: FormEvent) => {
    e.preventDefault();
    if (!recursoId) return;
    if (desde >= hasta) {
      setErrorHoras('La hora final debe ser posterior a la inicial.');
      return;
    }
    setErrorHoras(undefined);
    crear.mutate(
      { recursoId, fecha, desde, hasta, motivo: motivo.trim() },
      {
        onSuccess: () => {
          notificar('Horario bloqueado');
          alCerrar();
        },
      },
    );
  };

  return (
    <Dialogo titulo="Bloquear horario" alCerrar={alCerrar}>
      <form onSubmit={alEnviar} className="grid gap-4">
        {profesionalFijoId ? (
          <div className="grid gap-1">
            <span className="text-sm font-semibold">Profesional</span>
            <p className="bg-fondo rounded-pieza px-3 py-2.5 text-base font-medium">
              {recursoFijo?.nombre ?? 'Tu agenda'}
            </p>
          </div>
        ) : (
          <Seleccion
            etiqueta="Profesional o recurso"
            value={recursoId}
            onChange={(e) => setRecursoId(e.target.value)}
            error={errorDeCampo(crear.error, 'recursoId')}
            required
          >
            {recursos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre} ({TIPO_RECURSO[r.tipo]})
              </option>
            ))}
          </Seleccion>
        )}

        <Campo
          etiqueta="Fecha"
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          error={errorDeCampo(crear.error, 'fecha')}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <Campo
            etiqueta="Desde"
            type="time"
            value={desde}
            onChange={(e) => {
              setDesde(e.target.value);
              setErrorHoras(undefined);
            }}
            error={errorDeCampo(crear.error, 'desde')}
            required
          />
          <Campo
            etiqueta="Hasta"
            type="time"
            value={hasta}
            onChange={(e) => {
              setHasta(e.target.value);
              setErrorHoras(undefined);
            }}
            error={errorHoras ?? errorDeCampo(crear.error, 'hasta')}
            required
          />
        </div>

        <Campo
          etiqueta="Motivo"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Ej. Almuerzo o mantenimiento"
          maxLength={200}
          error={errorDeCampo(crear.error, 'motivo')}
        />

        {crear.error && <Fallo error={crear.error} />}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Boton tipo="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" ocupado={crear.isPending} disabled={!recursoId}>
            Guardar bloqueo
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
};

type PropsDetalle = {
  bloqueo: Bloqueo;
  nombreRecurso: string;
  zona: string;
  puedeQuitar: boolean;
  alCerrar: () => void;
};

export const DialogoDetalleBloqueo = ({ bloqueo, nombreRecurso, zona, puedeQuitar, alCerrar }: PropsDetalle) => {
  const notificar = useNotas();
  const eliminar = useEliminarBloqueo();
  const [confirmando, setConfirmando] = useState(false);

  const inicio = aLocal(bloqueo.desde, zona);
  const fin = aLocal(bloqueo.hasta, zona);
  const textoHorario =
    inicio.fecha === fin.fecha
      ? `${textoFecha(inicio.fecha)}, ${textoHora(inicio.hora)} a ${textoHora(fin.hora)}`
      : `${textoFecha(inicio.fecha)} ${textoHora(inicio.hora)} a ${textoFecha(fin.fecha)} ${textoHora(fin.hora)}`;

  const quitar = () => {
    eliminar.mutate(bloqueo.id, {
      onSuccess: () => {
        notificar('Bloqueo eliminado');
        alCerrar();
      },
    });
  };

  return (
    <Dialogo titulo="Bloqueo de horario" alCerrar={alCerrar}>
      <div className="grid gap-4">
        <dl className="grid gap-2 text-sm">
          <div>
            <dt className="text-tenue font-medium">Recurso</dt>
            <dd className="text-base font-semibold">{nombreRecurso}</dd>
          </div>
          <div>
            <dt className="text-tenue font-medium">Horario</dt>
            <dd className="text-base">{textoHorario}</dd>
          </div>
          <div>
            <dt className="text-tenue font-medium">Motivo</dt>
            <dd className="text-base">{bloqueo.motivo || 'Sin motivo'}</dd>
          </div>
        </dl>

        {eliminar.error && <Fallo error={eliminar.error} />}

        {puedeQuitar && (
          <div className="border-linea border-t pt-4">
            {confirmando ? (
              <div className="grid gap-3">
                <p className="text-coral font-medium">¿Seguro que quieres quitar este bloqueo?</p>
                <div className="flex flex-wrap justify-end gap-2">
                  <Boton tipo="secundario" onClick={() => setConfirmando(false)} disabled={eliminar.isPending}>
                    Volver
                  </Boton>
                  <Boton tipo="peligro" onClick={quitar} ocupado={eliminar.isPending}>
                    Sí, quitar bloqueo
                  </Boton>
                </div>
              </div>
            ) : (
              <div className="flex justify-end">
                <Boton tipo="peligro" onClick={() => setConfirmando(true)}>
                  Quitar bloqueo
                </Boton>
              </div>
            )}
          </div>
        )}
      </div>
    </Dialogo>
  );
};

import type { Nicho, Recurso, Servicio } from '@nacar/contratos';
import { useState, type FormEvent } from 'react';
import { useServicios } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Casilla } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { ConDatos, Fallo, Vacio } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { textoDuracion } from '../../compartido/fechas.ts';
import { EditorHorario, PanelExcepciones } from '../../compartido/horario/index.ts';
import { NICHOS } from '../../compartido/textos.ts';
import { useAsignarServicios, useGuardarHorarioRecurso, useHorarioRecurso } from './hooks.ts';

type Pestana = 'servicios' | 'horario' | 'excepciones';

type Props = {
  recurso: Recurso;
  zonaHoraria: string;
  puedeConfigurar: boolean;
  alCerrar: () => void;
};

/** Configuración de una profesional: servicios con minutos extra, horario semanal y fechas especiales. */
export const DialogoProfesional = ({ recurso, zonaHoraria, puedeConfigurar, alCerrar }: Props) => {
  const [pestana, setPestana] = useState<Pestana>('servicios');
  const notificar = useNotas();

  const servicios = useServicios();
  const asignar = useAsignarServicios();
  const horario = useHorarioRecurso(recurso.id);
  const guardarHorario = useGuardarHorarioRecurso(recurso.id);

  return (
    <Dialogo titulo={`Configurar a ${recurso.nombre}`} alCerrar={alCerrar}>
      <div className="grid gap-4">
        <div role="tablist" aria-label="Configuración de profesional" className="border-linea flex gap-1 border-b">
          {(
            [
              ['servicios', 'Servicios'],
              ['horario', 'Horario semanal'],
              ['excepciones', 'Fechas especiales'],
            ] as const
          ).map(([id, etiqueta]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={pestana === id}
              onClick={() => setPestana(id)}
              className={`min-h-11 border-b-2 px-3 text-sm font-semibold transition-colors ${
                pestana === id ? 'border-mar text-mar' : 'text-tenue hover:text-tinta border-transparent'
              }`}
            >
              {etiqueta}
            </button>
          ))}
        </div>

        {pestana === 'servicios' && (
          <ConDatos consulta={servicios}>
            {(lista) => (
              <FormularioServicios
                key={recurso.id}
                recurso={recurso}
                servicios={lista}
                puedeConfigurar={puedeConfigurar}
                guardando={asignar.isPending}
                error={asignar.error}
                alGuardar={async (items) => {
                  await asignar.mutateAsync({ id: recurso.id, datos: { servicios: items } });
                  notificar('Servicios guardados.');
                }}
              />
            )}
          </ConDatos>
        )}

        {pestana === 'horario' && (
          <ConDatos consulta={horario}>
            {(datos) => (
              <EditorHorario
                key={`${recurso.id}-${JSON.stringify(datos.turnos)}`}
                turnosIniciales={datos.turnos}
                guardando={guardarHorario.isPending}
                error={guardarHorario.error}
                soloLectura={!puedeConfigurar}
                alGuardar={async (nuevo) => {
                  await guardarHorario.mutateAsync(nuevo);
                  notificar('Horario guardado.');
                }}
              />
            )}
          </ConDatos>
        )}

        {pestana === 'excepciones' && (
          <PanelExcepciones
            sedeId={recurso.sedeId}
            zonaHoraria={zonaHoraria}
            recursoId={recurso.id}
            mostrarFestivos={false}
            soloLectura={!puedeConfigurar}
          />
        )}
      </div>
    </Dialogo>
  );
};

const ORDEN_NICHOS: Nicho[] = ['cejas', 'pestanas', 'unas', 'labios', 'otro'];

const FormularioServicios = ({
  recurso,
  servicios,
  puedeConfigurar,
  guardando,
  error,
  alGuardar,
}: {
  recurso: Recurso;
  servicios: Servicio[];
  puedeConfigurar: boolean;
  guardando: boolean;
  error: unknown;
  alGuardar: (items: { servicioId: string; minutosExtra: number }[]) => Promise<void>;
}) => {
  // Texto y no número: así se puede escribir el signo menos sin que el campo vuelva a 0.
  const [elegidos, setElegidos] = useState<Record<string, string>>(() => {
    const mapa: Record<string, string> = {};
    for (const s of recurso.servicios) mapa[s.servicioId] = String(s.minutosExtra);
    return mapa;
  });

  if (servicios.length === 0) {
    return (
      <Vacio titulo="No hay servicios creados">
        <p>Crea servicios primero para asignarlos a esta profesional.</p>
      </Vacio>
    );
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const lista = Object.entries(elegidos).map(([servicioId, minutos]) => ({
      servicioId,
      minutosExtra: Math.trunc(Number(minutos)) || 0,
    }));
    await alGuardar(lista);
  };

  return (
    <form onSubmit={(e) => void enviar(e)} className="grid gap-4">
      {ORDEN_NICHOS.map((nicho) => {
        const delNicho = servicios.filter((s) => s.nicho === nicho);
        if (delNicho.length === 0) return null;
        const info = NICHOS[nicho];

        return (
          <fieldset key={nicho} className="border-linea grid gap-2 rounded-2xl border p-3">
            <legend className="px-1 text-sm font-bold" style={{ color: info.color }}>
              {info.nombre}
            </legend>
            {delNicho.map((s) => {
              const marcado = s.id in elegidos;
              const extra = elegidos[s.id] ?? '0';

              return (
                <div
                  key={s.id}
                  className="border-linea/60 flex flex-wrap items-center justify-between gap-2 border-b pb-2 last:border-b-0 last:pb-0"
                >
                  <Casilla
                    etiqueta={
                      <span>
                        <span className="font-medium">{s.nombre}</span>{' '}
                        <span className="text-tenue text-sm">({textoDuracion(s.duracionMin)})</span>
                      </span>
                    }
                    checked={marcado}
                    disabled={!puedeConfigurar}
                    onChange={(e) => {
                      setElegidos((prev) => {
                        const copia = { ...prev };
                        if (e.target.checked) {
                          copia[s.id] = '0';
                        } else {
                          delete copia[s.id];
                        }
                        return copia;
                      });
                    }}
                  />
                  {marcado && (
                    <div className="flex items-center gap-2">
                      <label htmlFor={`extra-${s.id}`} className="text-tenue text-xs font-semibold">
                        Minutos extra
                      </label>
                      <input
                        id={`extra-${s.id}`}
                        type="number"
                        min={-120}
                        max={240}
                        step={1}
                        value={extra}
                        disabled={!puedeConfigurar}
                        aria-label={`Minutos extra para ${s.nombre}`}
                        onChange={(e) => setElegidos((prev) => ({ ...prev, [s.id]: e.target.value }))}
                        className="rounded-pieza bg-papel text-tinta min-h-11 w-24 border border-[#8a938f] px-3 py-1 text-base disabled:opacity-60"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </fieldset>
        );
      })}

      {error ? <Fallo error={error} /> : null}

      {puedeConfigurar && (
        <div className="flex justify-end">
          <Boton type="submit" ocupado={guardando}>
            Guardar servicios
          </Boton>
        </div>
      )}
    </form>
  );
};

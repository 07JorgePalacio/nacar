import type { HorarioSemanal, Tramo, TurnoSemanal } from '@nacar/contratos';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Boton } from '../componentes/Boton.tsx';
import { Casilla } from '../componentes/Campo.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';
import { Fallo } from '../componentes/Estados.tsx';
import { DIAS } from '../textos.ts';
import { agruparPorDia, aplanarSemana, validarTramos, type ErrorTramos } from './validacion.ts';

const TURNO_INICIAL: Tramo = { desde: '09:00', hasta: '18:00' };

type Props = {
  turnosIniciales: TurnoSemanal[];
  alGuardar: (horario: HorarioSemanal) => Promise<void> | void;
  guardando?: boolean;
  error?: unknown;
  soloLectura?: boolean;
  alCambiarSucio?: (sucio: boolean) => void;
};

/** Editor de horario semanal por día, con varios turnos y copia rápida a otros días. */
export const EditorHorario = ({
  turnosIniciales,
  alGuardar,
  guardando = false,
  error,
  soloLectura = false,
  alCambiarSucio,
}: Props) => {
  const [porDia, setPorDia] = useState<Record<number, Tramo[]>>(() => agruparPorDia(turnosIniciales));
  const [errores, setErrores] = useState<Record<number, ErrorTramos>>({});
  const [diaCopiar, setDiaCopiar] = useState<number | null>(null);
  const [destinos, setDestinos] = useState<number[]>([]);

  const firmaInicial = useMemo(() => JSON.stringify(aplanarSemana(agruparPorDia(turnosIniciales))), [turnosIniciales]);
  const firmaActual = useMemo(() => JSON.stringify(aplanarSemana(porDia)), [porDia]);
  const sucio = firmaActual !== firmaInicial;

  useEffect(() => {
    alCambiarSucio?.(sucio);
  }, [sucio, alCambiarSucio]);

  const actualizarDia = (dia: number, tramos: Tramo[]) => {
    setPorDia((prev) => ({ ...prev, [dia]: tramos }));
    setErrores((prev) => {
      if (!(dia in prev)) return prev;
      const copia = { ...prev };
      delete copia[dia];
      return copia;
    });
  };

  const alternarDia = (dia: number, abierto: boolean) => {
    actualizarDia(dia, abierto ? [{ ...TURNO_INICIAL }] : []);
  };

  const cambiarHora = (dia: number, indice: number, campo: 'desde' | 'hasta', valor: string) => {
    const actuales = porDia[dia] ?? [];
    actualizarDia(
      dia,
      actuales.map((t, i) => (i === indice ? { ...t, [campo]: valor } : t)),
    );
  };

  const agregarTurno = (dia: number) => {
    const actuales = porDia[dia] ?? [];
    const ultimo = actuales.at(-1);
    const nuevo: Tramo =
      ultimo && ultimo.hasta < '22:00' ? { desde: ultimo.hasta, hasta: '20:00' } : { ...TURNO_INICIAL };
    if (nuevo.desde >= nuevo.hasta) {
      nuevo.desde = '14:00';
      nuevo.hasta = '18:00';
    }
    actualizarDia(dia, [...actuales, nuevo]);
  };

  const quitarTurno = (dia: number, indice: number) => {
    const actuales = porDia[dia] ?? [];
    actualizarDia(
      dia,
      actuales.filter((_, i) => i !== indice),
    );
  };

  const abrirCopiar = (dia: number) => {
    setDiaCopiar(dia);
    setDestinos([]);
  };

  const aplicarCopia = () => {
    if (diaCopiar === null) return;
    const origen = (porDia[diaCopiar] ?? []).map((t) => ({ ...t }));
    setPorDia((prev) => {
      const siguiente = { ...prev };
      for (const d of destinos) {
        siguiente[d] = origen.map((t) => ({ ...t }));
      }
      return siguiente;
    });
    setErrores((prev) => {
      const copia = { ...prev };
      for (const d of destinos) delete copia[d];
      return copia;
    });
    setDiaCopiar(null);
    setDestinos([]);
  };

  const guardar = (e: FormEvent) => {
    e.preventDefault();
    const nuevosErrores: Record<number, ErrorTramos> = {};
    for (let d = 1; d <= 7; d++) {
      const err = validarTramos(porDia[d] ?? []);
      if (err) nuevosErrores[d] = err;
    }
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) return;
    void alGuardar({ turnos: aplanarSemana(porDia) });
  };

  return (
    <form onSubmit={guardar} className="grid gap-4" noValidate>
      <div className="grid gap-3">
        {DIAS.map((nombreDia, idx) => {
          const dia = idx + 1;
          const tramos = porDia[dia] ?? [];
          const abierto = tramos.length > 0;
          const errDia = errores[dia];

          return (
            <fieldset key={dia} aria-label={nombreDia} className="border-linea bg-papel rounded-2xl border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-base font-bold">{nombreDia}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      className="accent-mar size-5"
                      checked={abierto}
                      disabled={soloLectura}
                      aria-label={`${nombreDia} abierto`}
                      onChange={(e) => alternarDia(dia, e.target.checked)}
                    />
                    <span>{abierto ? 'Abierto' : 'Cerrado'}</span>
                  </label>
                  {!soloLectura && (
                    <Boton
                      tipo="discreto"
                      onClick={() => abrirCopiar(dia)}
                      className="px-3 text-sm"
                      aria-label={`Copiar horario de ${nombreDia} a otros días`}
                    >
                      <Copy aria-hidden size={16} />
                      <span>Copiar a otros días</span>
                    </Boton>
                  )}
                </div>
              </div>

              {abierto ? (
                <div className="mt-3 grid gap-3">
                  {tramos.map((tramo, i) => {
                    const errTramo = errDia?.porTramo[i];
                    return (
                      <div key={i} className="grid gap-1.5">
                        <div className="flex flex-wrap items-end gap-2">
                          <div className="grid min-w-[7.5rem] flex-1 gap-1">
                            <label htmlFor={`desde-${dia}-${i}`} className="text-tenue text-xs font-semibold">
                              Desde
                            </label>
                            <input
                              id={`desde-${dia}-${i}`}
                              type="time"
                              value={tramo.desde}
                              disabled={soloLectura}
                              aria-label={`Desde, ${nombreDia}, turno ${i + 1}`}
                              aria-invalid={errTramo ? true : undefined}
                              onChange={(e) => cambiarHora(dia, i, 'desde', e.target.value)}
                              className="rounded-pieza bg-papel text-tinta aria-invalid:border-coral min-h-11 w-full border border-[#8a938f] px-3 py-2 text-base disabled:opacity-60"
                            />
                          </div>
                          <div className="grid min-w-[7.5rem] flex-1 gap-1">
                            <label htmlFor={`hasta-${dia}-${i}`} className="text-tenue text-xs font-semibold">
                              Hasta
                            </label>
                            <input
                              id={`hasta-${dia}-${i}`}
                              type="time"
                              value={tramo.hasta}
                              disabled={soloLectura}
                              aria-label={`Hasta, ${nombreDia}, turno ${i + 1}`}
                              aria-invalid={errTramo ? true : undefined}
                              onChange={(e) => cambiarHora(dia, i, 'hasta', e.target.value)}
                              className="rounded-pieza bg-papel text-tinta aria-invalid:border-coral min-h-11 w-full border border-[#8a938f] px-3 py-2 text-base disabled:opacity-60"
                            />
                          </div>
                          {!soloLectura && (
                            <Boton
                              tipo="discreto"
                              onClick={() => quitarTurno(dia, i)}
                              aria-label={`Quitar turno ${i + 1} de ${nombreDia}`}
                              className="text-coral hover:bg-coral-claro px-3"
                            >
                              <Trash2 aria-hidden size={18} />
                            </Boton>
                          )}
                        </div>
                        {errTramo && (
                          <p role="alert" className="text-coral text-sm font-medium">
                            {errTramo}
                          </p>
                        )}
                      </div>
                    );
                  })}

                  {errDia?.general && (
                    <p role="alert" className="text-coral text-sm font-medium">
                      {errDia.general}
                    </p>
                  )}

                  {!soloLectura && (
                    <div>
                      <Boton tipo="secundario" onClick={() => agregarTurno(dia)} className="text-sm">
                        <Plus aria-hidden size={16} />
                        Agregar turno
                      </Boton>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-tenue mt-2 text-sm">Cerrado todo el día.</p>
              )}
            </fieldset>
          );
        })}
      </div>

      {error ? <Fallo error={error} /> : null}

      {!soloLectura && (
        <div className="flex flex-wrap justify-end gap-2">
          <Boton type="submit" ocupado={guardando}>
            Guardar horario
          </Boton>
        </div>
      )}

      {diaCopiar !== null && (
        <Dialogo titulo={`Copiar horario de ${DIAS[diaCopiar - 1]}`} alCerrar={() => setDiaCopiar(null)}>
          <div className="grid gap-4">
            <p className="text-tenue text-sm">Elige los días que tendrán el mismo horario:</p>
            <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
              {DIAS.map((nombre, idx) => {
                const d = idx + 1;
                if (d === diaCopiar) return null;
                const marcado = destinos.includes(d);
                return (
                  <Casilla
                    key={d}
                    etiqueta={nombre}
                    checked={marcado}
                    onChange={(e) =>
                      setDestinos((prev) => (e.target.checked ? [...prev, d] : prev.filter((x) => x !== d)))
                    }
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Boton tipo="secundario" onClick={() => setDiaCopiar(null)}>
                Cancelar
              </Boton>
              <Boton disabled={destinos.length === 0} onClick={aplicarCopia}>
                Aplicar copia
              </Boton>
            </div>
          </div>
        </Dialogo>
      )}
    </form>
  );
};

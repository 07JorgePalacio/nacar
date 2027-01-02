import type { Excepcion, Tramo } from '@nacar/contratos';
import { CalendarPlus, ChevronLeft, ChevronRight, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { errorDeCampo } from '../api.ts';
import { Boton } from '../componentes/Boton.tsx';
import { Campo } from '../componentes/Campo.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';
import { ConDatos, Fallo, Vacio } from '../componentes/Estados.tsx';
import { useNotas } from '../componentes/Notas.tsx';
import { hoy, textoFecha, textoHora } from '../fechas.ts';
import { useBorrarExcepcion, useCargarFestivos, useCrearExcepcion, useExcepciones } from './hooks.ts';
import { validarTramos, type ErrorTramos } from './validacion.ts';

type Props = {
  sedeId: string;
  zonaHoraria: string;
  /** Si se pasa, filtra y crea excepciones de esa profesional. Si es null, son de la sede. */
  recursoId: string | null;
  mostrarFestivos?: boolean;
  soloLectura?: boolean;
};

/** Fechas especiales (cierres o jornadas distintas) de una sede o de una profesional. */
export const PanelExcepciones = ({
  sedeId,
  zonaHoraria,
  recursoId,
  mostrarFestivos = false,
  soloLectura = false,
}: Props) => {
  const anioActual = Number(hoy(zonaHoraria).slice(0, 4));
  const [anio, setAnio] = useState(anioActual);
  const [abiertoAgregar, setAbiertoAgregar] = useState(false);
  const [porBorrar, setPorBorrar] = useState<Excepcion | null>(null);

  const notificar = useNotas();
  const consulta = useExcepciones(sedeId, anio);
  const crear = useCrearExcepcion(sedeId);
  const borrar = useBorrarExcepcion(sedeId);
  const festivos = useCargarFestivos(sedeId);

  const cargarFestivosAnio = async () => {
    try {
      const creadas = await festivos.mutateAsync(anio);
      notificar(
        creadas.length > 0
          ? `Se cargaron ${creadas.length} festivos de ${anio}.`
          : `Los festivos de ${anio} ya estaban cargados.`,
      );
    } catch {
      // El error se muestra con `festivos.error`.
    }
  };

  const confirmarBorrado = async () => {
    if (!porBorrar) return;
    try {
      await borrar.mutateAsync(porBorrar.id);
      setPorBorrar(null);
      notificar('Fecha especial eliminada.');
    } catch {
      // El error se muestra dentro del diálogo.
    }
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Boton
            tipo="secundario"
            onClick={() => setAnio((a) => Math.max(2020, a - 1))}
            aria-label="Año anterior"
            className="px-3"
          >
            <ChevronLeft aria-hidden size={18} />
          </Boton>
          <span className="min-w-16 text-center text-lg font-bold" aria-live="polite">
            {anio}
          </span>
          <Boton
            tipo="secundario"
            onClick={() => setAnio((a) => Math.min(2100, a + 1))}
            aria-label="Año siguiente"
            className="px-3"
          >
            <ChevronRight aria-hidden size={18} />
          </Boton>
        </div>

        {!soloLectura && (
          <div className="flex flex-wrap gap-2">
            {mostrarFestivos && (
              <Boton tipo="secundario" ocupado={festivos.isPending} onClick={() => void cargarFestivosAnio()}>
                <Sparkles aria-hidden size={17} />
                Cargar festivos de Colombia
              </Boton>
            )}
            <Boton onClick={() => setAbiertoAgregar(true)}>
              <CalendarPlus aria-hidden size={17} />
              Agregar fecha especial
            </Boton>
          </div>
        )}
      </div>

      {festivos.error ? <Fallo error={festivos.error} /> : null}

      <ConDatos consulta={consulta}>
        {(todas) => {
          const lista = todas.filter((e) => e.recursoId === recursoId).sort((a, b) => a.fecha.localeCompare(b.fecha));

          if (lista.length === 0) {
            return (
              <Vacio titulo={`Sin fechas especiales en ${anio}`}>
                <p>Agrega cierres o jornadas distintas para este año.</p>
              </Vacio>
            );
          }

          return (
            <ul className="grid gap-2">
              {lista.map((exc) => {
                const cerrado = exc.tramos.length === 0;
                const fechaTexto = textoFecha(exc.fecha, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                });
                return (
                  <li
                    key={exc.id}
                    className="border-linea bg-papel rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="grid gap-1">
                      <p className="font-semibold first-letter:uppercase">{fechaTexto}</p>
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-medium ${
                            cerrado ? 'bg-coral-claro text-coral' : 'bg-ambar-claro text-ambar'
                          }`}
                        >
                          {cerrado
                            ? 'Cerrado todo el día'
                            : exc.tramos.map((t) => `${textoHora(t.desde)} – ${textoHora(t.hasta)}`).join(', ')}
                        </span>
                        {exc.motivo && <span className="text-tenue">{exc.motivo}</span>}
                      </div>
                    </div>
                    {!soloLectura && (
                      <Boton
                        tipo="discreto"
                        onClick={() => {
                          borrar.reset();
                          setPorBorrar(exc);
                        }}
                        aria-label={`Eliminar fecha especial del ${fechaTexto}`}
                        className="text-coral hover:bg-coral-claro"
                      >
                        <Trash2 aria-hidden size={18} />
                        <span>Eliminar</span>
                      </Boton>
                    )}
                  </li>
                );
              })}
            </ul>
          );
        }}
      </ConDatos>

      {abiertoAgregar && (
        <DialogoAgregarExcepcion
          anio={anio}
          recursoId={recursoId}
          guardando={crear.isPending}
          error={crear.error}
          alCerrar={() => {
            crear.reset();
            setAbiertoAgregar(false);
          }}
          alGuardar={async (datos) => {
            await crear.mutateAsync(datos);
            setAbiertoAgregar(false);
            notificar('Fecha especial guardada.');
          }}
        />
      )}

      {porBorrar && (
        <Dialogo titulo="Eliminar fecha especial" alCerrar={() => setPorBorrar(null)}>
          <div className="grid gap-4">
            <p>
              ¿Seguro que quieres eliminar la fecha del{' '}
              <strong>{textoFecha(porBorrar.fecha, { day: 'numeric', month: 'long', year: 'numeric' })}</strong>
              {porBorrar.motivo ? ` (${porBorrar.motivo})` : ''}?
            </p>
            {borrar.error ? <Fallo error={borrar.error} /> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Boton tipo="secundario" onClick={() => setPorBorrar(null)}>
                Cancelar
              </Boton>
              <Boton tipo="peligro" ocupado={borrar.isPending} onClick={() => void confirmarBorrado()}>
                Sí, eliminar
              </Boton>
            </div>
          </div>
        </Dialogo>
      )}
    </div>
  );
};

const DialogoAgregarExcepcion = ({
  anio,
  recursoId,
  guardando,
  error,
  alCerrar,
  alGuardar,
}: {
  anio: number;
  recursoId: string | null;
  guardando: boolean;
  error: unknown;
  alCerrar: () => void;
  alGuardar: (datos: { fecha: string; recursoId: string | null; tramos: Tramo[]; motivo: string }) => Promise<void>;
}) => {
  const [fecha, setFecha] = useState(`${anio}-01-01`);
  const [tipo, setTipo] = useState<'cerrado' | 'jornada'>('cerrado');
  const [tramos, setTramos] = useState<Tramo[]>([{ desde: '09:00', hasta: '14:00' }]);
  const [motivo, setMotivo] = useState('');
  const [errorLocal, setErrorLocal] = useState<ErrorTramos | null>(null);
  const [errorFecha, setErrorFecha] = useState<string | undefined>();

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!fecha) {
      setErrorFecha('Elige una fecha.');
      return;
    }
    setErrorFecha(undefined);
    if (tipo === 'jornada') {
      const err = validarTramos(tramos);
      setErrorLocal(err);
      if (err) return;
    } else {
      setErrorLocal(null);
    }
    try {
      await alGuardar({
        fecha,
        recursoId,
        tramos: tipo === 'cerrado' ? [] : tramos,
        motivo: motivo.trim(),
      });
    } catch {
      // El error de la API se muestra en el diálogo.
    }
  };

  return (
    <Dialogo titulo="Agregar fecha especial" alCerrar={alCerrar}>
      <form onSubmit={(e) => void enviar(e)} className="grid gap-4" noValidate>
        <Campo
          etiqueta="Fecha"
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          error={errorFecha ?? errorDeCampo(error, 'fecha')}
          required
        />

        <fieldset className="grid gap-2">
          <legend className="text-sm font-semibold">Tipo de excepción</legend>
          <div className="flex flex-wrap gap-3">
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="tipo-excepcion"
                className="accent-mar size-5"
                checked={tipo === 'cerrado'}
                onChange={() => {
                  setTipo('cerrado');
                  setErrorLocal(null);
                }}
              />
              <span>Cerrado todo el día</span>
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="tipo-excepcion"
                className="accent-mar size-5"
                checked={tipo === 'jornada'}
                onChange={() => setTipo('jornada')}
              />
              <span>Jornada distinta</span>
            </label>
          </div>
        </fieldset>

        {tipo === 'jornada' && (
          <div className="grid gap-3">
            {tramos.map((t, i) => (
              <div key={i} className="grid gap-1">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="grid min-w-[7.5rem] flex-1 gap-1">
                    <label htmlFor={`exc-desde-${i}`} className="text-tenue text-xs font-semibold">
                      Desde
                    </label>
                    <input
                      id={`exc-desde-${i}`}
                      type="time"
                      value={t.desde}
                      aria-label={`Desde, turno ${i + 1}`}
                      onChange={(e) =>
                        setTramos((prev) => prev.map((x, idx) => (idx === i ? { ...x, desde: e.target.value } : x)))
                      }
                      className="rounded-pieza bg-papel text-tinta min-h-11 w-full border border-[#8a938f] px-3 py-2 text-base"
                    />
                  </div>
                  <div className="grid min-w-[7.5rem] flex-1 gap-1">
                    <label htmlFor={`exc-hasta-${i}`} className="text-tenue text-xs font-semibold">
                      Hasta
                    </label>
                    <input
                      id={`exc-hasta-${i}`}
                      type="time"
                      value={t.hasta}
                      aria-label={`Hasta, turno ${i + 1}`}
                      onChange={(e) =>
                        setTramos((prev) => prev.map((x, idx) => (idx === i ? { ...x, hasta: e.target.value } : x)))
                      }
                      className="rounded-pieza bg-papel text-tinta min-h-11 w-full border border-[#8a938f] px-3 py-2 text-base"
                    />
                  </div>
                  {tramos.length > 1 && (
                    <Boton
                      tipo="discreto"
                      aria-label={`Quitar turno ${i + 1}`}
                      onClick={() => setTramos((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-coral hover:bg-coral-claro px-3"
                    >
                      <Trash2 aria-hidden size={18} />
                    </Boton>
                  )}
                </div>
                {errorLocal?.porTramo[i] && (
                  <p role="alert" className="text-coral text-sm font-medium">
                    {errorLocal.porTramo[i]}
                  </p>
                )}
              </div>
            ))}
            {errorLocal?.general && (
              <p role="alert" className="text-coral text-sm font-medium">
                {errorLocal.general}
              </p>
            )}
            <div>
              <Boton
                tipo="secundario"
                onClick={() => setTramos((prev) => [...prev, { desde: '14:00', hasta: '18:00' }])}
                className="text-sm"
              >
                <Plus aria-hidden size={16} />
                Agregar turno
              </Boton>
            </div>
          </div>
        )}

        <Campo
          etiqueta="Motivo"
          placeholder="Ejemplo: Festivo, capacitación, inventario"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          error={errorDeCampo(error, 'motivo')}
        />

        {error ? <Fallo error={error} /> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Boton tipo="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" ocupado={guardando}>
            Guardar fecha
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
};

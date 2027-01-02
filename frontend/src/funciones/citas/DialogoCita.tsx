import type { Cita, Conflicto, Recurso } from '@nacar/contratos';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CircleAlert, Phone, RotateCcw } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ErrorApi, errorDeCampo } from '../../compartido/api.ts';
import { useRecursos, useSedes } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { AreaTexto, Campo, Casilla } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { ConDatos, Fallo, ListaConflictos } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { aLocal, textoHora, textoInstante } from '../../compartido/fechas.ts';
import { ESTADOS, cop, nombreCompleto } from '../../compartido/textos.ts';
import { usePuede } from '../sesion/index.ts';
import { claveCita, useCambiarEstadoCita, useCita, useEditarCita, useReabrirCita, useRestaurarCita } from './hooks.ts';
import { esCancelable, esMovible, esRestaurable, transicionesDe, type EstadoDestino } from './reglasEstado.ts';
import { SeccionCancelar } from './SeccionCancelar.tsx';
import { SeccionHistorial } from './SeccionHistorial.tsx';
import { SeccionMover } from './SeccionMover.tsx';
import { SeccionPagos } from './SeccionPagos.tsx';

export type PropsDialogoCita = { citaId: string; alCerrar: () => void };

type PanelActivo = null | 'mover' | 'cancelar' | 'no_asistio' | 'reabrir' | 'restaurar';

const ContenidoCita = ({ cita, zona, recursos }: { cita: Cita; zona: string; recursos: Recurso[] }) => {
  const notificar = useNotas();
  const cache = useQueryClient();
  const puedeGestionar = usePuede('gestionar_citas');
  const puedeForzar = usePuede('forzar_avisos');
  const puedeReabrir = usePuede('reabrir_cita');

  const [panel, setPanel] = useState<PanelActivo>(null);
  const [avisoVersion, setAvisoVersion] = useState(false);

  // Borradores de notas y precio: conservan lo escrito si la cita se recarga por CAMBIOS_PENDIENTES.
  const [borradorNotas, setBorradorNotas] = useState<string | null>(null);
  const [borradorPrecio, setBorradorPrecio] = useState<string | null>(null);

  const [motivoReabrir, setMotivoReabrir] = useState('');
  const [conflictosRestaurar, setConflictosRestaurar] = useState<{ lista: Conflicto[]; forzable: boolean } | null>(
    null,
  );
  const [forzarRestaurar, setForzarRestaurar] = useState(false);

  const mutEstado = useCambiarEstadoCita(cita.id);
  const mutEditar = useEditarCita(cita.id);
  const mutRestaurar = useRestaurarCita(cita.id);
  const mutReabrir = useReabrirCita(cita.id);

  const notas = borradorNotas ?? cita.notas;
  const precioTexto = borradorPrecio ?? String(cita.precioTotalCop);
  const precioNum = Math.round(Number(precioTexto));
  const cambioNotas = notas !== cita.notas;
  const cambioPrecio =
    precioTexto.trim() !== '' && Number.isFinite(precioNum) && precioNum >= 0 && precioNum !== cita.precioTotalCop;
  const hayCambiosEdicion = cambioNotas || cambioPrecio;

  const manejarConflictoVersion = () => {
    setAvisoVersion(true);
    void cache.invalidateQueries({ queryKey: claveCita(cita.id) });
  };

  const cambiarEstado = (estado: EstadoDestino, etiqueta: string) => {
    setAvisoVersion(false);
    mutEstado.mutate(
      { version: cita.version, estado },
      {
        onSuccess: () => {
          notificar(`Estado actualizado: ${etiqueta}`);
          setPanel(null);
        },
        onError: (err) => {
          if (err instanceof ErrorApi && err.codigo === 'CAMBIOS_PENDIENTES') manejarConflictoVersion();
        },
      },
    );
  };

  const guardarNotasYPrecio = (e: FormEvent) => {
    e.preventDefault();
    if (!hayCambiosEdicion) return;
    setAvisoVersion(false);
    mutEditar.mutate(
      {
        version: cita.version,
        ...(cambioNotas ? { notas } : {}),
        ...(cambioPrecio ? { precioTotalCop: precioNum } : {}),
      },
      {
        onSuccess: () => {
          notificar('Cambios guardados');
          setBorradorNotas(null);
          setBorradorPrecio(null);
        },
        onError: (err) => {
          if (err instanceof ErrorApi && err.codigo === 'CAMBIOS_PENDIENTES') manejarConflictoVersion();
        },
      },
    );
  };

  const intentarRestaurar = (forzar: boolean) => {
    setAvisoVersion(false);
    mutRestaurar.mutate(
      { version: cita.version, forzar },
      {
        onSuccess: () => {
          notificar('Cita restaurada');
          setConflictosRestaurar(null);
          setForzarRestaurar(false);
          setPanel(null);
        },
        onError: (err) => {
          if (err instanceof ErrorApi && err.codigo === 'CAMBIOS_PENDIENTES') {
            manejarConflictoVersion();
            return;
          }
          if (err instanceof ErrorApi && err.codigo === 'CONFLICTOS') {
            setConflictosRestaurar({
              lista: err.cuerpo.conflictos ?? [],
              forzable: Boolean(err.cuerpo.forzable),
            });
            setForzarRestaurar(false);
            setPanel('restaurar');
          }
        },
      },
    );
  };

  const enviarReapertura = (e: FormEvent) => {
    e.preventDefault();
    if (!motivoReabrir.trim()) return;
    setAvisoVersion(false);
    mutReabrir.mutate(
      { version: cita.version, motivo: motivoReabrir.trim() },
      {
        onSuccess: () => {
          notificar('Cita reabierta');
          setMotivoReabrir('');
          setPanel(null);
        },
        onError: (err) => {
          if (err instanceof ErrorApi && err.codigo === 'CAMBIOS_PENDIENTES') manejarConflictoVersion();
        },
      },
    );
  };

  const horaFin = textoHora(aLocal(cita.hasta, zona).hora);
  const saldo = Math.max(0, cita.precioTotalCop - cita.pagadoCop);
  const transiciones = puedeGestionar ? transicionesDe(cita.estado) : [];
  const nombreProfesional = (id: string) => recursos.find((r) => r.id === id)?.nombre ?? 'Profesional';

  return (
    <div className="grid gap-5">
      {avisoVersion && (
        <div role="alert" className="bg-ambar-claro text-ambar rounded-pieza flex gap-2 p-3 text-sm font-medium">
          <CircleAlert aria-hidden size={18} className="mt-0.5 shrink-0" />
          <span>Otra persona cambió esta cita. Recargamos los datos actuales y conservamos lo que escribiste.</span>
        </div>
      )}

      <section aria-label="Datos de la cita" className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-lg font-bold">{nombreCompleto(cita.cliente)}</p>
            {cita.cliente.celular && (
              <a
                href={`tel:${cita.cliente.celular}`}
                className="text-mar inline-flex min-h-11 items-center gap-1.5 font-medium underline"
              >
                <Phone aria-hidden size={16} />
                {cita.cliente.celular}
              </a>
            )}
          </div>
          <span className="bg-mar-claro text-mar rounded-full px-3 py-1 text-sm font-semibold">
            {ESTADOS[cita.estado]}
          </span>
        </div>

        <dl className="bg-fondo border-linea rounded-pieza grid gap-2 border p-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-tenue">Fecha y hora</dt>
            <dd className="font-medium">
              {textoInstante(cita.desde, zona)} – {horaFin}
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-tenue">Origen</dt>
            <dd>{cita.origen === 'en_linea' ? 'En línea' : 'Panel'}</dd>
          </div>
          {cita.anticipoVenceEn && (
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-tenue">Vencimiento del anticipo</dt>
              <dd>{textoInstante(cita.anticipoVenceEn, zona)}</dd>
            </div>
          )}
          {cita.motivoCancelacion && (
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-tenue">Motivo de cancelación</dt>
              <dd>{cita.motivoCancelacion}</dd>
            </div>
          )}
        </dl>

        <div className="grid gap-2">
          <h3 className="text-sm font-bold">Servicios</h3>
          <ul className="border-linea rounded-pieza divide-y divide-linea border text-sm">
            {cita.servicios.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span>
                  <strong className="font-medium">{s.nombre}</strong> ·{' '}
                  <span className="text-tenue">{nombreProfesional(s.profesionalId)}</span>
                </span>
                <span className="font-medium">{cop(s.precioCop)}</span>
              </li>
            ))}
          </ul>
        </div>

        <dl className="border-linea rounded-pieza grid grid-cols-2 gap-3 border p-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-tenue text-xs">Total</dt>
            <dd className="font-bold">{cop(cita.precioTotalCop)}</dd>
          </div>
          <div>
            <dt className="text-tenue text-xs">Anticipo</dt>
            <dd className="font-semibold">{cop(cita.anticipoCop)}</dd>
          </div>
          <div>
            <dt className="text-tenue text-xs">Pagado</dt>
            <dd className="text-bien font-semibold">{cop(cita.pagadoCop)}</dd>
          </div>
          <div>
            <dt className="text-tenue text-xs">Saldo</dt>
            <dd className="font-bold">{cop(saldo)}</dd>
          </div>
        </dl>
      </section>

      {puedeGestionar && (
        <section aria-label="Acciones" className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            {transiciones.map((t) => (
              <Boton
                key={t.estado}
                tipo={t.principal ? 'principal' : 'secundario'}
                ocupado={mutEstado.isPending}
                onClick={() => {
                  if (t.pideConfirmacion) {
                    setPanel('no_asistio');
                    return;
                  }
                  cambiarEstado(t.estado, t.etiqueta);
                }}
              >
                {t.etiqueta}
              </Boton>
            ))}

            {esMovible(cita.estado) && (
              <Boton tipo="secundario" onClick={() => setPanel(panel === 'mover' ? null : 'mover')}>
                <CalendarClock aria-hidden size={18} />
                Mover
              </Boton>
            )}

            {esCancelable(cita.estado) && (
              <Boton tipo="peligro" onClick={() => setPanel(panel === 'cancelar' ? null : 'cancelar')}>
                Cancelar cita
              </Boton>
            )}

            {esRestaurable(cita.estado) && (
              <Boton tipo="principal" ocupado={mutRestaurar.isPending} onClick={() => intentarRestaurar(false)}>
                <RotateCcw aria-hidden size={18} />
                Restaurar
              </Boton>
            )}

            {cita.estado === 'finalizada' && puedeReabrir && (
              <Boton tipo="secundario" onClick={() => setPanel(panel === 'reabrir' ? null : 'reabrir')}>
                Reabrir
              </Boton>
            )}
          </div>

          {mutEstado.error &&
            !(mutEstado.error instanceof ErrorApi && mutEstado.error.codigo === 'CAMBIOS_PENDIENTES') && (
              <Fallo error={mutEstado.error} />
            )}

          {panel === 'no_asistio' && (
            <div className="border-ambar/40 bg-ambar-claro/40 rounded-pieza grid gap-3 border p-4">
              <p className="font-semibold">¿Confirmas que la clienta no asistió a esta cita?</p>
              <div className="flex flex-wrap justify-end gap-2">
                <Boton tipo="secundario" onClick={() => setPanel(null)}>
                  Volver
                </Boton>
                <Boton
                  tipo="peligro"
                  ocupado={mutEstado.isPending}
                  onClick={() => cambiarEstado('no_asistio', 'No asistió')}
                >
                  Confirmar no asistió
                </Boton>
              </div>
            </div>
          )}

          {panel === 'mover' && (
            <SeccionMover
              cita={cita}
              zona={zona}
              puedeForzar={puedeForzar}
              alTerminar={() => setPanel(null)}
              alCancelar={() => setPanel(null)}
              alConflictoVersion={manejarConflictoVersion}
            />
          )}

          {panel === 'cancelar' && (
            <SeccionCancelar
              cita={cita}
              alTerminar={(msg) => {
                notificar(msg);
                setPanel(null);
              }}
              alCancelar={() => setPanel(null)}
              alConflictoVersion={manejarConflictoVersion}
            />
          )}

          {panel === 'restaurar' && conflictosRestaurar && (
            <div className="border-linea bg-fondo rounded-pieza grid gap-3 border p-4">
              <h3 className="font-bold">Conflictos al restaurar</h3>
              <ListaConflictos conflictos={conflictosRestaurar.lista} />
              {conflictosRestaurar.forzable && puedeForzar && (
                <Casilla
                  etiqueta="Restaurar aunque haya avisos"
                  checked={forzarRestaurar}
                  onChange={(e) => setForzarRestaurar(e.target.checked)}
                />
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Boton
                  tipo="secundario"
                  onClick={() => {
                    setPanel(null);
                    setConflictosRestaurar(null);
                  }}
                >
                  Volver
                </Boton>
                {conflictosRestaurar.forzable && puedeForzar && (
                  <Boton
                    ocupado={mutRestaurar.isPending}
                    disabled={!forzarRestaurar}
                    onClick={() => intentarRestaurar(true)}
                  >
                    Confirmar restauración
                  </Boton>
                )}
              </div>
            </div>
          )}

          {panel === 'reabrir' && (
            <form onSubmit={enviarReapertura} className="border-linea bg-fondo rounded-pieza grid gap-3 border p-4">
              <h3 className="font-bold">Reabrir cita</h3>
              <AreaTexto
                etiqueta="Motivo para reabrir"
                value={motivoReabrir}
                onChange={(e) => setMotivoReabrir(e.target.value)}
                error={errorDeCampo(mutReabrir.error, 'motivo')}
              />
              {mutReabrir.error &&
                !(mutReabrir.error instanceof ErrorApi && mutReabrir.error.codigo === 'CAMBIOS_PENDIENTES') && (
                  <Fallo error={mutReabrir.error} />
                )}
              <div className="flex flex-wrap justify-end gap-2">
                <Boton tipo="secundario" onClick={() => setPanel(null)}>
                  Volver
                </Boton>
                <Boton type="submit" ocupado={mutReabrir.isPending} disabled={!motivoReabrir.trim()}>
                  Confirmar reapertura
                </Boton>
              </div>
            </form>
          )}
        </section>
      )}

      {puedeGestionar ? (
        <form onSubmit={guardarNotasYPrecio} className="border-linea rounded-pieza grid gap-3 border p-4">
          <h3 className="text-sm font-bold">Notas y precio</h3>
          <AreaTexto
            etiqueta="Notas"
            value={notas}
            onChange={(e) => setBorradorNotas(e.target.value)}
            error={errorDeCampo(mutEditar.error, 'notas')}
          />
          <Campo
            etiqueta="Precio total (COP)"
            type="number"
            min={0}
            step={1}
            value={precioTexto}
            onChange={(e) => setBorradorPrecio(e.target.value)}
            error={errorDeCampo(mutEditar.error, 'precioTotalCop')}
          />
          {mutEditar.error &&
            !(mutEditar.error instanceof ErrorApi && mutEditar.error.codigo === 'CAMBIOS_PENDIENTES') && (
              <Fallo error={mutEditar.error} />
            )}
          <div className="flex justify-end">
            <Boton type="submit" tipo="secundario" ocupado={mutEditar.isPending} disabled={!hayCambiosEdicion}>
              Guardar cambios
            </Boton>
          </div>
        </form>
      ) : (
        cita.notas && (
          <section className="border-linea rounded-pieza grid gap-1 border p-3 text-sm">
            <h3 className="font-bold">Notas</h3>
            <p>{cita.notas}</p>
          </section>
        )
      )}

      <SeccionPagos cita={cita} zona={zona} />
      <SeccionHistorial citaId={cita.id} zona={zona} />
    </div>
  );
};

/** Detalle de una cita con todas sus acciones. */
export const DialogoCita = ({ citaId, alCerrar }: PropsDialogoCita) => {
  const consultaCita = useCita(citaId);
  const consultaSedes = useSedes();
  const consultaRecursos = useRecursos();

  return (
    <Dialogo titulo="Detalle de la cita" alCerrar={alCerrar}>
      <ConDatos consulta={consultaCita}>
        {(cita) => {
          const zona = consultaSedes.data?.find((s) => s.id === cita.sedeId)?.zonaHoraria ?? 'America/Bogota';
          return <ContenidoCita cita={cita} zona={zona} recursos={consultaRecursos.data ?? []} />;
        }}
      </ConDatos>
    </Dialogo>
  );
};

import type { Hueco } from '@nacar/contratos';
import { CalendarDays, CheckCircle2, CircleAlert, MapPin, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { ErrorApi } from '../../compartido/api.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo } from '../../compartido/componentes/Campo.tsx';
import { Cargando, Fallo } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { textoInstante } from '../../compartido/fechas.ts';
import { cop, ESTADOS } from '../../compartido/textos.ts';
import { normalizarCelular } from './estadoReserva.ts';
import {
  useCancelarReservaGestion,
  useCanjearEnlaceGestion,
  useMoverReservaGestion,
  usePedirEnlaceGestion,
  useReservaGestion,
} from './hooks.ts';
import { PanelCambiarFecha } from './PanelCambiarFecha.tsx';
import { PanelCancelar } from './PanelCancelar.tsx';

type ModoGestion = 'detalle' | 'cambiar' | 'cancelar';

const extraerToken = (hash: string): string | null => {
  const limpio = hash.replace(/^#/, '').trim();
  if (!limpio) return null;
  try {
    return decodeURIComponent(limpio);
  } catch {
    // Enlace cortado al copiarlo: se canjea tal cual y el servidor responde que no es válido.
    return limpio;
  }
};

const EnlaceInvalido = ({ slug }: { slug: string | null }) => {
  const pedir = usePedirEnlaceGestion(slug ?? '');
  const [celular, setCelular] = useState('');
  const [errorCelular, setErrorCelular] = useState<string | undefined>();
  const [enviado, setEnviado] = useState(false);

  const enviar = async () => {
    const e164 = normalizarCelular(celular);
    if (!e164) {
      setErrorCelular('Escribe un celular de Colombia (10 dígitos) o internacional con +.');
      return;
    }
    setErrorCelular(undefined);
    try {
      await pedir.mutateAsync(e164);
      setEnviado(true);
    } catch {
      // El error se muestra con <Fallo />.
    }
  };

  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-5 p-6">
      <div className="border-linea bg-papel rounded-pieza grid gap-4 border p-6">
        <div className="flex items-start gap-3">
          <CircleAlert aria-hidden size={24} className="text-coral mt-0.5 shrink-0" />
          <div className="grid gap-1">
            <h1 className="text-xl font-bold">Este enlace ya se usó o venció</h1>
            <p className="text-tenue text-sm">
              {slug
                ? 'Pide un enlace nuevo con el celular con el que hiciste tu reserva.'
                : 'Escríbele al negocio para pedir un enlace nuevo y gestionar tu reserva.'}
            </p>
          </div>
        </div>

        {slug && !enviado && (
          <form
            noValidate
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void enviar();
            }}
          >
            <Campo
              etiqueta="Celular"
              name="celular"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="300 123 4567"
              value={celular}
              onChange={(e) => setCelular(e.target.value)}
              error={errorCelular}
            />
            {pedir.error && <Fallo error={pedir.error} />}
            <Boton type="submit" ocupado={pedir.isPending}>
              Pedir nuevo enlace
            </Boton>
          </form>
        )}

        {slug && enviado && (
          <p role="status" className="bg-bien-claro text-bien rounded-pieza p-3 text-sm font-medium">
            Si hay una reserva con ese celular, te enviamos un enlace por WhatsApp.
          </p>
        )}
      </div>
    </main>
  );
};

export const PaginaGestion = () => {
  const location = useLocation();
  const [parametros] = useSearchParams();
  const slugNegocio = parametros.get('negocio')?.trim() || null;
  const notificar = useNotas();

  const [tokenInicial] = useState<string | null>(() => extraerToken(location.hash || window.location.hash));
  const canjeIniciadoRef = useRef(false);

  const canjear = useCanjearEnlaceGestion();
  const consulta = useReservaGestion(tokenInicial === null);
  const mover = useMoverReservaGestion();
  const cancelar = useCancelarReservaGestion();

  const [modo, setModo] = useState<ModoGestion>('detalle');
  const [avisoCambio, setAvisoCambio] = useState<string | null>(null);

  useEffect(() => {
    if (!tokenInicial || canjeIniciadoRef.current) return;
    canjeIniciadoRef.current = true;
    // Borra el fragmento antes de canjear para que el token no quede en la barra ni en el historial.
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    canjear.mutate(tokenInicial);
  }, [canjear, tokenInicial]);

  const errorCarga = tokenInicial ? canjear.error : consulta.error;
  const cargandoInicial = tokenInicial ? canjear.isPending || (canjear.isIdle && !consulta.data) : consulta.isPending;

  if (cargandoInicial && !consulta.data) return <Cargando texto="Cargando tu reserva…" />;

  if (errorCarga && !consulta.data) {
    const esEnlaceInvalido =
      errorCarga instanceof ErrorApi && (errorCarga.codigo === 'ENLACE_INVALIDO' || errorCarga.codigo === 'SIN_SESION');
    if (esEnlaceInvalido) return <EnlaceInvalido slug={slugNegocio} />;
    return (
      <main className="mx-auto max-w-md p-6">
        <Fallo error={errorCarga} reintentar={() => void consulta.refetch()} />
      </main>
    );
  }

  const reserva = consulta.data ?? canjear.data;
  if (!reserva) return <EnlaceInvalido slug={slugNegocio} />;

  const manejarCambiosPendientes = () => {
    setAvisoCambio('Tu reserva cambió hace un momento. Actualizamos los datos para que los revises.');
    setModo('detalle');
    void consulta.refetch();
  };

  const confirmarMovimiento = async (hueco: Hueco) => {
    setAvisoCambio(null);
    try {
      await mover.mutateAsync({ version: reserva.version, fecha: hueco.fecha, hora: hueco.hora });
      setModo('detalle');
      notificar('Fecha cambiada');
    } catch (error) {
      if (error instanceof ErrorApi && error.codigo === 'CAMBIOS_PENDIENTES') {
        manejarCambiosPendientes();
      }
    }
  };

  const confirmarCancelacion = async (motivo: string) => {
    setAvisoCambio(null);
    try {
      await cancelar.mutateAsync({ version: reserva.version, motivo });
      setModo('detalle');
    } catch (error) {
      if (error instanceof ErrorApi && error.codigo === 'CAMBIOS_PENDIENTES') {
        manejarCambiosPendientes();
      }
    }
  };

  const errorMoverVisible =
    mover.error instanceof ErrorApi && mover.error.codigo === 'CAMBIOS_PENDIENTES' ? null : mover.error;
  const errorCancelarVisible =
    cancelar.error instanceof ErrorApi && cancelar.error.codigo === 'CAMBIOS_PENDIENTES' ? null : cancelar.error;

  const esCancelada = reserva.estado === 'cancelada';

  return (
    <main className="mx-auto grid max-w-xl gap-5 p-4 pt-6 pb-12">
      <header className="grid gap-1">
        <h1 className="text-2xl font-bold">Tu reserva</h1>
        <p className="text-tenue text-sm">
          {reserva.negocio} · {reserva.sede}
        </p>
      </header>

      {avisoCambio && (
        <div role="alert" className="bg-ambar-claro text-ambar rounded-pieza flex items-start gap-2.5 p-3 font-medium">
          <CircleAlert aria-hidden size={20} className="mt-0.5 shrink-0" />
          <span>{avisoCambio}</span>
        </div>
      )}

      {esCancelada && (
        <div role="status" className="bg-coral-claro text-coral rounded-pieza flex items-start gap-2.5 p-4 font-medium">
          <XCircle aria-hidden size={20} className="mt-0.5 shrink-0" />
          <div className="grid gap-2">
            <p className="font-semibold">Tu reserva fue cancelada.</p>
            <Link
              to={`/r/${encodeURIComponent(reserva.slug)}`}
              className="bg-mar hover:bg-mar/90 rounded-pieza inline-flex min-h-11 w-fit items-center px-4 text-sm font-semibold text-white transition-colors"
            >
              Reservar de nuevo
            </Link>
          </div>
        </div>
      )}

      <section aria-label="Detalle de la reserva" className="border-linea bg-papel rounded-pieza grid gap-4 border p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${
              esCancelada ? 'bg-coral-claro text-coral' : 'bg-bien-claro text-bien'
            }`}
          >
            {esCancelada ? <XCircle aria-hidden size={16} /> : <CheckCircle2 aria-hidden size={16} />}
            {ESTADOS[reserva.estado]}
          </span>
          <span className="font-bold">{cop(reserva.precioTotalCop)}</span>
        </div>

        <dl className="grid gap-3 text-sm">
          <div className="flex items-start gap-2.5">
            <CalendarDays aria-hidden size={18} className="text-mar mt-0.5 shrink-0" />
            <div>
              <dt className="text-tenue font-medium">Fecha y hora</dt>
              <dd className="text-base font-semibold">{textoInstante(reserva.desde, reserva.zonaHoraria)}</dd>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <MapPin aria-hidden size={18} className="text-mar mt-0.5 shrink-0" />
            <div>
              <dt className="text-tenue font-medium">Dirección</dt>
              <dd className="font-medium">{reserva.direccion}</dd>
            </div>
          </div>

          <div className="border-linea grid gap-1.5 border-t pt-3">
            <dt className="text-tenue font-medium">Servicios</dt>
            <dd>
              <ul className="grid gap-1">
                {reserva.servicios.map((s) => (
                  <li key={`${s.servicioId}-${s.profesionalId}`} className="flex justify-between gap-2">
                    <span className="font-medium">{s.nombre}</span>
                    <span className="text-tenue">{s.profesional}</span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>

          {reserva.anticipoCop > 0 && (
            <div className="bg-ambar-claro text-ambar rounded-pieza grid gap-1 p-3">
              <p className="font-semibold">Anticipo: {cop(reserva.anticipoCop)}</p>
              {reserva.anticipoVenceEn && (
                <p className="text-sm">
                  Págalo antes del {textoInstante(reserva.anticipoVenceEn, reserva.zonaHoraria)}.
                </p>
              )}
            </div>
          )}
        </dl>

        {modo === 'detalle' && (reserva.modificable || reserva.cancelable) && (
          <div className="border-linea flex flex-wrap gap-3 border-t pt-4">
            {reserva.modificable && (
              <Boton tipo="secundario" onClick={() => setModo('cambiar')}>
                Cambiar fecha
              </Boton>
            )}
            {reserva.cancelable && (
              <Boton tipo="peligro" onClick={() => setModo('cancelar')}>
                Cancelar reserva
              </Boton>
            )}
          </div>
        )}
      </section>

      {modo === 'cambiar' && reserva.modificable && (
        <PanelCambiarFecha
          reserva={reserva}
          enviando={mover.isPending}
          errorApi={errorMoverVisible}
          alConfirmar={(hueco) => void confirmarMovimiento(hueco)}
          alCancelar={() => setModo('detalle')}
        />
      )}

      {modo === 'cancelar' && reserva.cancelable && (
        <PanelCancelar
          enviando={cancelar.isPending}
          errorApi={errorCancelarVisible}
          alConfirmar={(motivo) => void confirmarCancelacion(motivo)}
          alVolver={() => setModo('detalle')}
        />
      )}
    </main>
  );
};

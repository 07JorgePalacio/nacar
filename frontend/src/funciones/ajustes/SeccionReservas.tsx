import type { EditarSede, Sede } from '@nacar/contratos';
import { useQueryClient } from '@tanstack/react-query';
import { Check, CircleAlert, Copy } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { ErrorApi, errorDeCampo } from '../../compartido/api.ts';
import { CLAVES } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { AreaTexto, Campo, Casilla, Seleccion } from '../../compartido/componentes/Campo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { useEditarSede } from './hooks.ts';

const PASOS = [5, 10, 15, 30, 60] as const;
type Paso = (typeof PASOS)[number];

type Props = {
  sede: Sede;
  alCambiarSucio: (sucio: boolean) => void;
};

export const SeccionReservas = ({ sede, alCambiarSucio }: Props) => {
  const [reservaEnLinea, setReservaEnLinea] = useState(sede.reservaEnLinea);
  const [pasoGrillaMin, setPasoGrillaMin] = useState<Paso>(sede.pasoGrillaMin);
  const [anticipacionMinimaMin, setAnticipacionMinimaMin] = useState(String(sede.anticipacionMinimaMin));
  const [anticipacionMaximaDias, setAnticipacionMaximaDias] = useState(String(sede.anticipacionMaximaDias));
  const [cancelableEnLinea, setCancelableEnLinea] = useState(sede.cancelableEnLinea);
  const [modificableEnLinea, setModificableEnLinea] = useState(sede.modificableEnLinea);
  const [horasLimiteCambio, setHorasLimiteCambio] = useState(String(sede.horasLimiteCambio));
  const [maxCambiosCliente, setMaxCambiosCliente] = useState(String(sede.maxCambiosCliente));
  const [minutosVenceAnticipo, setMinutosVenceAnticipo] = useState(String(sede.minutosVenceAnticipo));
  const [textoPolitica, setTextoPolitica] = useState(sede.textoPolitica);
  const [versionPolitica, setVersionPolitica] = useState(sede.versionPolitica);

  const [copiado, setCopiado] = useState(false);
  const [avisoConflicto, setAvisoConflicto] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});

  const cache = useQueryClient();
  const editar = useEditarSede();
  const notificar = useNotas();

  const rutaPublica = `/r/${sede.slug}`;

  const construirCambios = (): z.input<typeof EditarSede> => {
    const cambios: z.input<typeof EditarSede> = { version: sede.version };
    if (reservaEnLinea !== sede.reservaEnLinea) cambios.reservaEnLinea = reservaEnLinea;
    if (pasoGrillaMin !== sede.pasoGrillaMin) cambios.pasoGrillaMin = pasoGrillaMin;
    if (Number(anticipacionMinimaMin) !== sede.anticipacionMinimaMin) {
      cambios.anticipacionMinimaMin = Number(anticipacionMinimaMin);
    }
    if (Number(anticipacionMaximaDias) !== sede.anticipacionMaximaDias) {
      cambios.anticipacionMaximaDias = Number(anticipacionMaximaDias);
    }
    if (cancelableEnLinea !== sede.cancelableEnLinea) cambios.cancelableEnLinea = cancelableEnLinea;
    if (modificableEnLinea !== sede.modificableEnLinea) cambios.modificableEnLinea = modificableEnLinea;
    if (Number(horasLimiteCambio) !== sede.horasLimiteCambio) {
      cambios.horasLimiteCambio = Number(horasLimiteCambio);
    }
    if (Number(maxCambiosCliente) !== sede.maxCambiosCliente) {
      cambios.maxCambiosCliente = Number(maxCambiosCliente);
    }
    if (Number(minutosVenceAnticipo) !== sede.minutosVenceAnticipo) {
      cambios.minutosVenceAnticipo = Number(minutosVenceAnticipo);
    }
    if (textoPolitica.trim() !== sede.textoPolitica) cambios.textoPolitica = textoPolitica.trim();
    if (versionPolitica.trim() !== sede.versionPolitica) cambios.versionPolitica = versionPolitica.trim();
    return cambios;
  };

  const hayCambios = Object.keys(construirCambios()).length > 1;

  useEffect(() => {
    alCambiarSucio(hayCambios);
  }, [hayCambios, alCambiarSucio]);

  const copiarEnlace = async () => {
    const urlCompleta = `${window.location.origin}${rutaPublica}`;
    try {
      await navigator.clipboard.writeText(urlCompleta);
      setCopiado(true);
      notificar('Enlace copiado.');
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      notificar('No se pudo copiar el enlace.');
    }
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const numeros = {
      anticipacionMinimaMin,
      anticipacionMaximaDias,
      horasLimiteCambio,
      maxCambiosCliente,
      minutosVenceAnticipo,
    };
    for (const [campo, valor] of Object.entries(numeros)) {
      if (!/^\d+$/.test(valor.trim())) errs[campo] = 'Escribe un número entero, sin signos ni decimales.';
    }
    const cambioTexto = textoPolitica.trim() !== sede.textoPolitica;
    if (cambioTexto && versionPolitica.trim() === sede.versionPolitica) {
      errs.versionPolitica = 'Escribe una versión nueva porque cambiaste el texto de la política.';
    }
    if (!versionPolitica.trim()) {
      errs.versionPolitica = 'Escribe la versión de la política.';
    }
    setErrores(errs);
    if (Object.keys(errs).length > 0) return;

    setAvisoConflicto(false);
    const cambios = construirCambios();
    if (Object.keys(cambios).length === 1) return;

    try {
      await editar.mutateAsync({ id: sede.id, datos: cambios });
      notificar('Reservas en línea guardadas.');
    } catch (err) {
      if (err instanceof ErrorApi && err.codigo === 'CAMBIOS_PENDIENTES') {
        setAvisoConflicto(true);
        void cache.invalidateQueries({ queryKey: CLAVES.sedes });
      }
    }
  };

  return (
    <div className="grid gap-4">
      <div className="border-linea bg-papel flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
        <div className="grid gap-0.5">
          <p className="text-sm font-semibold">Enlace público de reservas</p>
          <p className="text-mar font-mono text-sm break-all">{rutaPublica}</p>
        </div>
        <Boton tipo="secundario" onClick={() => void copiarEnlace()}>
          {copiado ? <Check aria-hidden size={17} /> : <Copy aria-hidden size={17} />}
          {copiado ? 'Enlace copiado' : 'Copiar enlace'}
        </Boton>
      </div>

      <form
        onSubmit={(e) => void enviar(e)}
        className="border-linea bg-papel grid gap-5 rounded-2xl border p-5"
        noValidate
      >
        <div className="grid gap-1">
          <Casilla
            etiqueta={
              <span>
                <span className="font-semibold">Encender reservas en línea</span>
                <span className="text-tenue block text-sm">
                  Permite que tus clientas agenden solas desde el enlace público.
                </span>
              </span>
            }
            checked={reservaEnLinea}
            onChange={(e) => setReservaEnLinea(e.target.checked)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Seleccion
            etiqueta="Paso de la agenda"
            ayuda="Cada cuántos minutos se ofrecen horas disponibles (en minutos)."
            value={pasoGrillaMin}
            onChange={(e) => setPasoGrillaMin(Number(e.target.value) as Paso)}
            error={errorDeCampo(editar.error, 'pasoGrillaMin')}
          >
            {PASOS.map((p) => (
              <option key={p} value={p}>
                {p} minutos
              </option>
            ))}
          </Seleccion>

          <Campo
            etiqueta="Anticipación mínima"
            ayuda="Tiempo mínimo antes de la cita para poder reservar (en minutos)."
            type="number"
            min={0}
            max={43200}
            value={anticipacionMinimaMin}
            onChange={(e) => setAnticipacionMinimaMin(e.target.value)}
            error={errores.anticipacionMinimaMin ?? errorDeCampo(editar.error, 'anticipacionMinimaMin')}
          />

          <Campo
            etiqueta="Anticipación máxima"
            ayuda="Hasta cuántos días hacia adelante se puede reservar (en días)."
            type="number"
            min={1}
            max={365}
            value={anticipacionMaximaDias}
            onChange={(e) => setAnticipacionMaximaDias(e.target.value)}
            error={errores.anticipacionMaximaDias ?? errorDeCampo(editar.error, 'anticipacionMaximaDias')}
          />

          <Campo
            etiqueta="Tiempo para pagar el anticipo"
            ayuda="Plazo para pagar el anticipo antes de liberar el cupo (en minutos)."
            type="number"
            min={5}
            max={10080}
            value={minutosVenceAnticipo}
            onChange={(e) => setMinutosVenceAnticipo(e.target.value)}
            error={errores.minutosVenceAnticipo ?? errorDeCampo(editar.error, 'minutosVenceAnticipo')}
          />
        </div>

        <div className="grid gap-2">
          <Casilla
            etiqueta={
              <span>
                <span className="font-semibold">Permitir cancelar en línea</span>
                <span className="text-tenue block text-sm">
                  La clienta puede cancelar su cita desde su enlace sin escribirte.
                </span>
              </span>
            }
            checked={cancelableEnLinea}
            onChange={(e) => setCancelableEnLinea(e.target.checked)}
          />
          <Casilla
            etiqueta={
              <span>
                <span className="font-semibold">Permitir mover en línea</span>
                <span className="text-tenue block text-sm">
                  La clienta puede reprogramar la fecha u hora de su cita desde su enlace.
                </span>
              </span>
            }
            checked={modificableEnLinea}
            onChange={(e) => setModificableEnLinea(e.target.checked)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="Horas límite para cambiar o cancelar"
            ayuda="Hasta cuántas horas antes de la cita se permiten cambios (en horas)."
            type="number"
            min={0}
            max={720}
            value={horasLimiteCambio}
            onChange={(e) => setHorasLimiteCambio(e.target.value)}
            error={errores.horasLimiteCambio ?? errorDeCampo(editar.error, 'horasLimiteCambio')}
          />

          <Campo
            etiqueta="Máximo de cambios por cita"
            ayuda="Cuántas veces puede mover una misma cita la clienta (en cambios)."
            type="number"
            min={0}
            max={20}
            value={maxCambiosCliente}
            onChange={(e) => setMaxCambiosCliente(e.target.value)}
            error={errores.maxCambiosCliente ?? errorDeCampo(editar.error, 'maxCambiosCliente')}
          />
        </div>

        <div className="grid gap-4">
          <AreaTexto
            etiqueta="Texto de la política"
            ayuda="Condiciones que la clienta debe aceptar antes de confirmar su reserva."
            value={textoPolitica}
            onChange={(e) => setTextoPolitica(e.target.value)}
            error={errorDeCampo(editar.error, 'textoPolitica')}
          />
          <Campo
            etiqueta="Versión de la política"
            ayuda="Etiqueta de esta versión (en texto, por ejemplo v2). Cambia cada vez que editas la política."
            value={versionPolitica}
            onChange={(e) => setVersionPolitica(e.target.value)}
            error={errores.versionPolitica ?? errorDeCampo(editar.error, 'versionPolitica')}
          />
        </div>

        {avisoConflicto && (
          <div role="alert" className="bg-ambar-claro text-ambar rounded-pieza flex gap-2 p-3 text-sm font-medium">
            <CircleAlert aria-hidden size={18} className="mt-0.5 shrink-0" />
            <span>
              Otra persona cambió las reservas en línea de esta sede. Recargamos la versión actual y conservamos lo que
              escribiste; vuelve a guardar si quieres aplicarlo.
            </span>
          </div>
        )}

        {editar.error && !avisoConflicto ? <Fallo error={editar.error} /> : null}

        <div className="flex justify-end">
          <Boton type="submit" disabled={!hayCambios} ocupado={editar.isPending}>
            Guardar reservas en línea
          </Boton>
        </div>
      </form>
    </div>
  );
};

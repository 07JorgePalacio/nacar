import type { Cliente, ReglaSerie } from '@nacar/contratos';
import { Clock } from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { ErrorApi, errorDeCampo } from '../../compartido/api.ts';
import { useRecursos, useSedes, useServicios } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { AreaTexto, Campo, Casilla } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { Cargando, Fallo, ListaConflictos } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { SelectorHora } from '../../compartido/componentes/SelectorHora.tsx';
import { diaSemana, sumarDias } from '../../compartido/fechas.ts';
import { usePuede, useSesion } from '../sesion/index.ts';
import { useCrearCita, useCrearSerie, useHuecos, useVistaPreviaCita, useVistaPreviaSerie } from './hooks.ts';
import { ResumenVistaPrevia } from './ResumenVistaPrevia.tsx';
import { SeccionRepeticion } from './SeccionRepeticion.tsx';
import { SelectorCliente } from './SelectorCliente.tsx';
import { SelectorServicios, type ServicioSeleccionado } from './SelectorServicios.tsx';

export type PropsDialogoNuevaCita = {
  sedeId: string;
  /** Fecha local `AAAA-MM-DD` en la zona de la sede. */
  fecha: string;
  /** Hora local `HH:MM`. Sin ella, la persona la elige entre las horas libres. */
  hora?: string;
  profesionalId?: string;
  alCerrar: () => void;
};

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Agenda una cita o una serie. */
export const DialogoNuevaCita = ({
  sedeId,
  fecha: fechaInicial,
  hora: horaInicial = '',
  profesionalId,
  alCerrar,
}: PropsDialogoNuevaCita) => {
  const notificar = useNotas();
  const sesion = useSesion();
  const puedeForzar = usePuede('forzar_avisos');
  const consultaSedes = useSedes();
  const consultaServicios = useServicios();
  const consultaRecursos = useRecursos();

  const esProfesional = sesion.data?.usuario.rol === 'profesional';
  const profesionalPropia = esProfesional ? (sesion.data?.usuario.profesionalId ?? profesionalId ?? null) : undefined;
  const zona = consultaSedes.data?.find((s) => s.id === sedeId)?.zonaHoraria ?? 'America/Bogota';

  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [servicios, setServicios] = useState<ServicioSeleccionado[]>([]);
  const [fecha, setFecha] = useState(fechaInicial);
  const [hora, setHora] = useState(horaInicial);
  const [notas, setNotas] = useState('');
  const [forzar, setForzar] = useState(false);
  const [verHuecos, setVerHuecos] = useState(false);
  const [repetir, setRepetir] = useState(false);
  const [regla, setRegla] = useState<ReglaSerie>(() => ({
    frecuencia: 'semana',
    intervalo: 1,
    diasSemana: FECHA_RE.test(fechaInicial) ? [diaSemana(fechaInicial)] : [1],
    fin: { tipo: 'veces', veces: 4 },
  }));
  const [omitirFechas, setOmitirFechas] = useState<string[]>([]);

  const claveSerieRef = useRef<{ firma: string; clave: string } | null>(null);

  const fechaValida = FECHA_RE.test(fecha);
  const horaValida = HORA_RE.test(hora);
  const serviciosConProfesional = useMemo(
    () =>
      servicios.map((s) => ({
        servicioId: s.servicioId,
        profesionalId: profesionalPropia !== undefined ? profesionalPropia : s.profesionalId,
      })),
    [servicios, profesionalPropia],
  );

  const pedidoHuecos = useMemo(
    () =>
      verHuecos && serviciosConProfesional.length > 0 && fechaValida
        ? {
            sedeId,
            desde: fecha,
            hasta: sumarDias(fecha, 6),
            servicios: serviciosConProfesional,
          }
        : null,
    [verHuecos, serviciosConProfesional, fechaValida, sedeId, fecha],
  );
  const consultaHuecos = useHuecos(pedidoHuecos);

  const pedidoVistaPrevia = useMemo(
    () =>
      !repetir && cliente && serviciosConProfesional.length > 0 && fechaValida && horaValida
        ? {
            sedeId,
            fecha,
            hora,
            clienteId: cliente.id,
            servicios: serviciosConProfesional,
          }
        : null,
    [repetir, cliente, serviciosConProfesional, fechaValida, horaValida, sedeId, fecha, hora],
  );
  const consultaVistaPrevia = useVistaPreviaCita(pedidoVistaPrevia);

  const reglaValida =
    regla.fin.tipo === 'veces' ? regla.fin.veces >= 1 : FECHA_RE.test(regla.fin.fecha) && regla.fin.fecha >= fecha;

  const pedidoVistaPreviaSerie = useMemo(
    () =>
      repetir && cliente && serviciosConProfesional.length > 0 && fechaValida && horaValida && reglaValida
        ? {
            sedeId,
            clienteId: cliente.id,
            fecha,
            hora,
            servicios: serviciosConProfesional,
            regla,
          }
        : null,
    [repetir, cliente, serviciosConProfesional, fechaValida, horaValida, reglaValida, sedeId, fecha, hora, regla],
  );
  const consultaVistaPreviaSerie = useVistaPreviaSerie(pedidoVistaPreviaSerie);

  const mutCrearCita = useCrearCita();
  const mutCrearSerie = useCrearSerie();
  const errorGuardar = repetir ? mutCrearSerie.error : mutCrearCita.error;
  const guardando = mutCrearCita.isPending || mutCrearSerie.isPending;

  const limpiarForzar = () => {
    setForzar(false);
    mutCrearCita.reset();
    mutCrearSerie.reset();
  };

  const puedeGuardarCita = (() => {
    if (!cliente || serviciosConProfesional.length === 0 || !fechaValida || !horaValida) return false;
    const vp = consultaVistaPrevia.data;
    if (!vp) return false;
    if (vp.disponible) return true;
    return vp.forzable && puedeForzar && forzar;
  })();

  const puedeGuardarSerie = (() => {
    if (!cliente || serviciosConProfesional.length === 0 || !fechaValida || !horaValida || !reglaValida) return false;
    const vps = consultaVistaPreviaSerie.data;
    if (!vps) return false;
    const activas = vps.ocurrencias.filter((o) => !omitirFechas.includes(o.fecha));
    if (activas.length === 0) return false;
    const conConflictos = activas.filter((o) => !o.disponible);
    if (conConflictos.length === 0) return true;
    if (conConflictos.some((o) => !o.forzable)) return false;
    return puedeForzar && forzar;
  })();

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!cliente || serviciosConProfesional.length === 0 || !fechaValida || !horaValida) return;

    if (!repetir) {
      mutCrearCita.mutate(
        {
          sedeId,
          clienteId: cliente.id,
          fecha,
          hora,
          servicios: serviciosConProfesional,
          notas,
          forzar,
        },
        {
          onSuccess: () => {
            notificar('Cita agendada');
            alCerrar();
          },
        },
      );
      return;
    }

    const cuerpoSerie = {
      sedeId,
      clienteId: cliente.id,
      fecha,
      hora,
      servicios: serviciosConProfesional,
      regla,
      notas,
      omitirFechas,
      forzar,
    };
    const firma = JSON.stringify(cuerpoSerie);
    if (!claveSerieRef.current || claveSerieRef.current.firma !== firma) {
      claveSerieRef.current = { firma, clave: crypto.randomUUID() };
    }
    mutCrearSerie.mutate(
      { datos: cuerpoSerie, claveIdempotencia: claveSerieRef.current.clave },
      {
        onSuccess: (res) => {
          notificar(`Se agendaron ${res.citas.length} citas`);
          alCerrar();
        },
      },
    );
  };

  const conflictosDeError =
    errorGuardar instanceof ErrorApi && errorGuardar.cuerpo.conflictos?.length ? errorGuardar.cuerpo.conflictos : null;

  return (
    <Dialogo titulo="Nueva cita" alCerrar={alCerrar}>
      <form onSubmit={enviar} className="grid gap-5">
        <SelectorCliente
          elegida={cliente}
          alElegir={(c) => {
            setCliente(c);
            limpiarForzar();
          }}
          error={errorDeCampo(errorGuardar, 'clienteId')}
        />

        <SelectorServicios
          sedeId={sedeId}
          elegidos={servicios}
          alCambiar={(lista) => {
            setServicios(lista);
            limpiarForzar();
          }}
          profesionalPropia={profesionalPropia}
          profesionalInicial={profesionalId}
          error={errorDeCampo(errorGuardar, 'servicios')}
        />

        <div className="grid gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Campo
              etiqueta="Fecha"
              type="date"
              value={fecha}
              onChange={(e) => {
                setFecha(e.target.value);
                setOmitirFechas([]);
                limpiarForzar();
              }}
              error={errorDeCampo(errorGuardar, 'fecha')}
            />
            <Campo
              etiqueta="Hora"
              type="time"
              value={hora}
              onChange={(e) => {
                setHora(e.target.value);
                limpiarForzar();
              }}
              error={errorDeCampo(errorGuardar, 'hora')}
            />
          </div>

          <div>
            <Boton
              tipo="secundario"
              disabled={serviciosConProfesional.length === 0 || !fechaValida}
              onClick={() => setVerHuecos((v) => !v)}
            >
              <Clock aria-hidden size={18} />
              {verHuecos ? 'Ocultar horas libres' : 'Ver horas libres'}
            </Boton>
          </div>

          {verHuecos && (
            <div className="border-linea rounded-pieza border p-3">
              {consultaHuecos.error ? (
                <Fallo error={consultaHuecos.error} reintentar={() => void consultaHuecos.refetch()} />
              ) : consultaHuecos.isPending || !consultaHuecos.data ? (
                <Cargando texto="Buscando horas libres…" />
              ) : (
                <SelectorHora
                  dias={consultaHuecos.data.dias}
                  elegido={null}
                  alElegir={(h) => {
                    setFecha(h.fecha);
                    setHora(h.hora);
                    setVerHuecos(false);
                    limpiarForzar();
                  }}
                />
              )}
            </div>
          )}
        </div>

        <AreaTexto
          etiqueta="Notas"
          value={notas}
          onChange={(e) => {
            setNotas(e.target.value);
            limpiarForzar();
          }}
          error={errorDeCampo(errorGuardar, 'notas')}
        />

        <Casilla
          etiqueta="Repetir esta cita"
          checked={repetir}
          onChange={(e) => {
            setRepetir(e.target.checked);
            setOmitirFechas([]);
            limpiarForzar();
          }}
        />

        {repetir ? (
          <SeccionRepeticion
            regla={regla}
            alCambiarRegla={(r) => {
              setRegla(r);
              setOmitirFechas([]);
              limpiarForzar();
            }}
            vistaPrevia={consultaVistaPreviaSerie.data}
            cargando={consultaVistaPreviaSerie.isPending && pedidoVistaPreviaSerie !== null}
            error={consultaVistaPreviaSerie.error}
            reintentar={() => void consultaVistaPreviaSerie.refetch()}
            omitirFechas={omitirFechas}
            alAlternarOmitir={(f) => {
              setOmitirFechas((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));
              limpiarForzar();
            }}
            puedeForzar={puedeForzar}
            forzar={forzar}
            alCambiarForzar={setForzar}
          />
        ) : (
          <ResumenVistaPrevia
            vistaPrevia={consultaVistaPrevia.data}
            cargando={consultaVistaPrevia.isPending && pedidoVistaPrevia !== null}
            error={consultaVistaPrevia.error}
            reintentar={() => void consultaVistaPrevia.refetch()}
            zona={zona}
            servicios={consultaServicios.data ?? []}
            recursos={consultaRecursos.data ?? []}
            puedeForzar={puedeForzar}
            forzar={forzar}
            alCambiarForzar={setForzar}
          />
        )}

        {errorGuardar && (
          <div className="grid gap-2">
            <Fallo error={errorGuardar} />
            {conflictosDeError && <ListaConflictos conflictos={conflictosDeError} />}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Boton tipo="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" ocupado={guardando} disabled={repetir ? !puedeGuardarSerie : !puedeGuardarCita}>
            {repetir ? 'Agendar serie' : 'Agendar cita'}
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
};

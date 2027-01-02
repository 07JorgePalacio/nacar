import type { Bloqueo } from '@nacar/contratos';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useHorarioSede, useRecursos, useSedes } from '../../compartido/catalogo/hooks.ts';
import { Cargando, Fallo, Vacio } from '../../compartido/componentes/Estados.tsx';
import { aLocal, diaSemana, hoy, lunesDe, minutosDe, sumarDias } from '../../compartido/fechas.ts';
import { DialogoCita, DialogoNuevaCita } from '../citas/index.ts';
import { usePuede, useSesion } from '../sesion/index.ts';
import { BarraAgenda } from './BarraAgenda.tsx';
import { leerEstadoUrl, type VistaAgenda } from './colocacion.ts';
import { DialogoBloquear, DialogoDetalleBloqueo } from './DialogosBloqueo.tsx';
import { useBloqueosAgenda, useCitasAgenda, useTiempoReal } from './hooks.ts';
import { VistaDia } from './VistaDia.tsx';
import { VistaSemana } from './VistaSemana.tsx';

type NuevaCitaEstado = { sedeId: string; fecha: string; hora?: string; profesionalId?: string };

export const PaginaAgenda = () => {
  const [params, setParams] = useSearchParams();
  const sesion = useSesion();
  const puedeGestionar = usePuede('gestionar_citas');
  const sedes = useSedes();
  const recursos = useRecursos();
  const { desconectado } = useTiempoReal();

  const [citaAbiertaId, setCitaAbiertaId] = useState<string | null>(null);
  const [nuevaCita, setNuevaCita] = useState<NuevaCitaEstado | null>(null);
  const [bloquearAbierto, setBloquearAbierto] = useState(false);
  const [bloqueoAbierto, setBloqueoAbierto] = useState<Bloqueo | null>(null);
  const [ahora, setAhora] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const usuario = sesion.data?.usuario;
  const esProfesional = usuario?.rol === 'profesional';
  const profesionalPropioId = esProfesional ? usuario.profesionalId : null;

  const sedesActivas = useMemo(() => (sedes.data ?? []).filter((s) => s.activa), [sedes.data]);
  const sedesActivasIds = useMemo(() => sedesActivas.map((s) => s.id), [sedesActivas]);

  const sedePreliminarId = useMemo(() => {
    const p = params.get('sede');
    return p && sedesActivasIds.includes(p) ? p : sedesActivasIds[0];
  }, [params, sedesActivasIds]);

  const recursosSede = useMemo(
    () => (recursos.data ?? []).filter((r) => r.activo && r.sedeId === sedePreliminarId),
    [recursos.data, sedePreliminarId],
  );
  const profesionalesSede = useMemo(() => recursosSede.filter((r) => r.tipo === 'profesional'), [recursosSede]);

  const estado = useMemo(
    () =>
      leerEstadoUrl(params, {
        sedesActivasIds,
        profesionalesIds: profesionalesSede.map((p) => p.id),
        zonaPorSede: (id) => sedesActivas.find((s) => s.id === id)?.zonaHoraria ?? 'America/Bogota',
        hoyEnZona: hoy,
        profesionalForzadoId: profesionalPropioId,
      }),
    [params, sedesActivasIds, profesionalesSede, sedesActivas, profesionalPropioId],
  );

  const sede = sedesActivas.find((s) => s.id === estado.sedeId);
  const zona = sede?.zonaHoraria ?? 'America/Bogota';
  const hoySede = hoy(zona);

  const rangoConsulta = useMemo(() => {
    if (estado.vista === 'dia') return { desde: estado.fecha, hasta: estado.fecha };
    const lunes = lunesDe(estado.fecha);
    return { desde: lunes, hasta: sumarDias(lunes, 6) };
  }, [estado.fecha, estado.vista]);

  const profesionalFiltro = esProfesional
    ? (profesionalPropioId ?? undefined)
    : estado.profesionalId === 'todas'
      ? undefined
      : estado.profesionalId;

  const horario = useHorarioSede(sede?.id);
  const citas = useCitasAgenda({
    sedeId: sede?.id,
    desde: rangoConsulta.desde,
    hasta: rangoConsulta.hasta,
    profesionalId: profesionalFiltro,
  });
  const bloqueos = useBloqueosAgenda({
    sedeId: sede?.id,
    desde: rangoConsulta.desde,
    hasta: rangoConsulta.hasta,
  });

  const nombresRecurso = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const r of recursos.data ?? []) mapa.set(r.id, r.nombre);
    return mapa;
  }, [recursos.data]);

  const actualizarUrl = (
    cambios: Partial<{ sede: string; fecha: string; vista: VistaAgenda; profesional: string }>,
  ) => {
    const siguiente = new URLSearchParams(params);
    if (cambios.sede !== undefined) siguiente.set('sede', cambios.sede);
    if (cambios.fecha !== undefined) siguiente.set('fecha', cambios.fecha);
    if (cambios.vista !== undefined) siguiente.set('vista', cambios.vista);
    if (cambios.profesional !== undefined) {
      if (cambios.profesional === 'todas') siguiente.delete('profesional');
      else siguiente.set('profesional', cambios.profesional);
    }
    setParams(siguiente, { replace: true });
  };

  if (sedes.isPending || recursos.isPending) return <Cargando />;
  if (sedes.error) return <Fallo error={sedes.error} reintentar={() => void sedes.refetch()} />;
  if (recursos.error) return <Fallo error={recursos.error} reintentar={() => void recursos.refetch()} />;
  if (!sede) return <Vacio titulo="No hay sedes activas" />;

  const profesionalesVisibles = esProfesional
    ? profesionalesSede.filter((p) => p.id === profesionalPropioId)
    : estado.profesionalId === 'todas'
      ? profesionalesSede
      : profesionalesSede.filter((p) => p.id === estado.profesionalId);

  const localAhora = aLocal(ahora, zona);
  const minutosAhora = localAhora.fecha === hoySede ? minutosDe(localAhora.hora) : null;
  const turnosSemana = horario.data?.turnos ?? [];
  const turnosDia = turnosSemana.filter((t) => t.diaSemana === diaSemana(estado.fecha));

  const cargandoDatos = citas.isPending && citas.data === undefined;
  const errorDatos = citas.error ?? bloqueos.error;
  const cargandoCambio = (citas.isFetching || bloqueos.isFetching) && citas.data !== undefined;

  return (
    <div className="grid gap-4">
      <BarraAgenda
        sedesActivas={sedesActivas}
        sedeId={sede.id}
        alCambiarSede={(id) => actualizarUrl({ sede: id, profesional: 'todas' })}
        fecha={estado.fecha}
        alCambiarFecha={(f) => actualizarUrl({ fecha: f })}
        alIrHoy={() => actualizarUrl({ fecha: hoySede })}
        vista={estado.vista}
        alCambiarVista={(v) => actualizarUrl({ vista: v })}
        profesionales={profesionalesSede}
        profesionalId={estado.profesionalId}
        alCambiarProfesional={(id) => actualizarUrl({ profesional: id })}
        esProfesional={esProfesional}
        puedeGestionar={puedeGestionar}
        alNuevaCita={() =>
          setNuevaCita({
            sedeId: sede.id,
            fecha: estado.fecha,
            profesionalId: profesionalFiltro,
          })
        }
        alBloquear={() => setBloquearAbierto(true)}
        desconectado={desconectado}
        cargandoCambio={cargandoCambio}
      />

      {errorDatos && citas.data === undefined ? (
        <Fallo
          error={errorDatos}
          reintentar={() => {
            void citas.refetch();
            void bloqueos.refetch();
          }}
        />
      ) : cargandoDatos ? (
        <Cargando texto="Cargando agenda…" />
      ) : (
        <>
          {errorDatos && (
            <Fallo
              error={errorDatos}
              reintentar={() => {
                void citas.refetch();
                void bloqueos.refetch();
              }}
            />
          )}
          {estado.vista === 'dia' ? (
            <VistaDia
              fecha={estado.fecha}
              zona={zona}
              pasoGrillaMin={sede.pasoGrillaMin}
              profesionales={profesionalesVisibles}
              citas={citas.data ?? []}
              bloqueos={bloqueos.data ?? []}
              turnosDia={turnosDia}
              minutosAhora={estado.fecha === hoySede ? minutosAhora : null}
              nombresRecurso={nombresRecurso}
              puedeGestionar={puedeGestionar}
              alTocarEspacio={(hora, profesionalId) =>
                setNuevaCita({ sedeId: sede.id, fecha: estado.fecha, hora, profesionalId })
              }
              alAbrirCita={setCitaAbiertaId}
              alAbrirBloqueo={setBloqueoAbierto}
            />
          ) : (
            <VistaSemana
              fecha={estado.fecha}
              hoySede={hoySede}
              zona={zona}
              pasoGrillaMin={sede.pasoGrillaMin}
              profesionalId={profesionalFiltro}
              citas={citas.data ?? []}
              bloqueos={bloqueos.data ?? []}
              turnosSemana={turnosSemana}
              minutosAhora={minutosAhora}
              nombresRecurso={nombresRecurso}
              puedeGestionar={puedeGestionar}
              alTocarEspacio={(fechaDia, hora) =>
                setNuevaCita({ sedeId: sede.id, fecha: fechaDia, hora, profesionalId: profesionalFiltro })
              }
              alAbrirCita={setCitaAbiertaId}
              alAbrirBloqueo={setBloqueoAbierto}
            />
          )}
        </>
      )}

      {citaAbiertaId && <DialogoCita citaId={citaAbiertaId} alCerrar={() => setCitaAbiertaId(null)} />}

      {nuevaCita && <DialogoNuevaCita {...nuevaCita} alCerrar={() => setNuevaCita(null)} />}

      {bloquearAbierto && (
        <DialogoBloquear
          recursos={recursosSede}
          fechaInicial={estado.fecha}
          profesionalFijoId={profesionalPropioId}
          alCerrar={() => setBloquearAbierto(false)}
        />
      )}

      {bloqueoAbierto && (
        <DialogoDetalleBloqueo
          bloqueo={bloqueoAbierto}
          nombreRecurso={nombresRecurso.get(bloqueoAbierto.recursoId) ?? 'Recurso'}
          zona={zona}
          puedeQuitar={puedeGestionar && (!esProfesional || bloqueoAbierto.recursoId === profesionalPropioId)}
          alCerrar={() => setBloqueoAbierto(null)}
        />
      )}
    </div>
  );
};

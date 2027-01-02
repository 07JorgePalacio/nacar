import type { Bloqueo, Cita, Recurso } from '@nacar/contratos';
import { useMemo, useState } from 'react';
import { Vacio } from '../../compartido/componentes/Estados.tsx';
import { aLocal, textoHora } from '../../compartido/fechas.ts';
import { ColumnaHoras, ColumnaTiempo, construirElementosDia } from './BloquesAgenda.tsx';
import { rangoVisible, tramoEnDia, type TramoHorario } from './colocacion.ts';

type Props = {
  fecha: string;
  zona: string;
  pasoGrillaMin: number;
  profesionales: Recurso[];
  citas: Cita[];
  bloqueos: Bloqueo[];
  turnosDia: TramoHorario[];
  minutosAhora: number | null;
  nombresRecurso: ReadonlyMap<string, string>;
  puedeGestionar: boolean;
  alTocarEspacio: (hora: string, profesionalId: string) => void;
  alAbrirCita: (citaId: string) => void;
  alAbrirBloqueo: (bloqueo: Bloqueo) => void;
};

export const VistaDia = ({
  fecha,
  zona,
  pasoGrillaMin,
  profesionales,
  citas,
  bloqueos,
  turnosDia,
  minutosAhora,
  nombresRecurso,
  puedeGestionar,
  alTocarEspacio,
  alAbrirCita,
  alAbrirBloqueo,
}: Props) => {
  const [movilProfId, setMovilProfId] = useState<string | null>(null);
  const profMovil = profesionales.find((p) => p.id === movilProfId) ?? profesionales[0];

  const profIdsSet = useMemo(() => new Set(profesionales.map((p) => p.id)), [profesionales]);

  const elementosPorProf = useMemo(() => {
    const mapa = new Map<string, ReturnType<typeof construirElementosDia>>();
    for (const p of profesionales) {
      mapa.set(
        p.id,
        construirElementosDia({
          citas,
          bloqueos,
          fecha,
          zona,
          profesionalId: p.id,
          nombresRecurso,
        }),
      );
    }
    return mapa;
  }, [profesionales, citas, bloqueos, fecha, zona, nombresRecurso]);

  const bloqueosOtrosRecursos = useMemo(
    () => bloqueos.filter((b) => !profIdsSet.has(b.recursoId) && tramoEnDia(b.desde, b.hasta, fecha, zona) !== null),
    [bloqueos, profIdsSet, fecha, zona],
  );

  const rango = useMemo(() => {
    const ocupaciones: { inicio: number; fin: number }[] = [];
    for (const lista of elementosPorProf.values()) {
      for (const el of lista) ocupaciones.push({ inicio: el.inicio, fin: el.fin });
    }
    return rangoVisible(turnosDia, ocupaciones);
  }, [turnosDia, elementosPorProf]);

  if (profesionales.length === 0) {
    return <Vacio titulo="No hay profesionales activas en esta sede" />;
  }

  const cerrado = turnosDia.length === 0;
  const colsEstilo = { gridTemplateColumns: `4.5rem repeat(${profesionales.length}, minmax(11rem, 1fr))` };

  return (
    <section aria-label="Agenda del día" className="grid gap-3">
      {cerrado && (
        <p className="bg-fondo border-linea text-tenue rounded-pieza border px-3 py-2 text-sm font-semibold">
          Cerrado — la sede no tiene turnos este día.
        </p>
      )}

      {bloqueosOtrosRecursos.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-tenue text-xs font-semibold">Bloqueos de recursos:</span>
          {bloqueosOtrosRecursos.map((b) => {
            const ini = aLocal(b.desde, zona);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => alAbrirBloqueo(b)}
                className="border-linea bg-papel hover:bg-mar-claro min-h-9 rounded-lg border px-2.5 text-xs font-medium"
              >
                {nombresRecurso.get(b.recursoId) ?? 'Recurso'} · {textoHora(ini.hora)} · {b.motivo || 'Bloqueo'}
              </button>
            );
          })}
        </div>
      )}

      {/* Celular: una profesional a la vez */}
      <div className="grid gap-2 md:hidden">
        {profesionales.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Profesionales">
            {profesionales.map((p) => {
              const activa = p.id === profMovil?.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={activa}
                  onClick={() => setMovilProfId(p.id)}
                  className={`min-h-11 shrink-0 rounded-xl border px-3 text-sm font-semibold ${
                    activa ? 'border-mar bg-mar text-white' : 'border-linea bg-papel text-tinta'
                  }`}
                >
                  {p.nombre}
                </button>
              );
            })}
          </div>
        )}

        {profMovil && (
          <div className="border-linea bg-papel overflow-hidden rounded-2xl border">
            <div className="border-linea bg-fondo/60 flex items-center justify-between border-b px-3 py-2">
              <span className="flex items-center gap-2 font-semibold">
                <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: profMovil.color }} />
                {profMovil.nombre}
              </span>
              {cerrado && <span className="text-tenue text-xs font-semibold">Cerrado</span>}
            </div>
            <div className="grid grid-cols-[3.75rem_1fr] pt-3">
              <ColumnaHoras rango={rango} />
              <ColumnaTiempo
                rango={rango}
                turnos={turnosDia}
                elementos={elementosPorProf.get(profMovil.id) ?? []}
                minutosAhora={minutosAhora}
                pasoGrillaMin={pasoGrillaMin}
                alTocarEspacio={puedeGestionar ? (h) => alTocarEspacio(h, profMovil.id) : undefined}
                alAbrirCita={alAbrirCita}
                alAbrirBloqueo={alAbrirBloqueo}
              />
            </div>
          </div>
        )}
      </div>

      {/* Escritorio: una columna por profesional con cabecera fija */}
      <div className="border-linea bg-papel hidden overflow-x-auto rounded-2xl border md:block">
        <div className="min-w-full">
          <div style={colsEstilo} className="border-linea bg-papel sticky top-0 z-30 grid border-b">
            <div className="border-linea border-r p-2" />
            {profesionales.map((p) => (
              <div
                key={p.id}
                className="border-linea flex items-center justify-center gap-2 border-r px-3 py-3 text-sm font-bold last:border-r-0"
              >
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                <span className="truncate">{p.nombre}</span>
              </div>
            ))}
          </div>

          <div style={colsEstilo} className="grid pt-3">
            <ColumnaHoras rango={rango} />
            {profesionales.map((p) => (
              <ColumnaTiempo
                key={p.id}
                rango={rango}
                turnos={turnosDia}
                elementos={elementosPorProf.get(p.id) ?? []}
                minutosAhora={minutosAhora}
                pasoGrillaMin={pasoGrillaMin}
                alTocarEspacio={puedeGestionar ? (h) => alTocarEspacio(h, p.id) : undefined}
                alAbrirCita={alAbrirCita}
                alAbrirBloqueo={alAbrirBloqueo}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

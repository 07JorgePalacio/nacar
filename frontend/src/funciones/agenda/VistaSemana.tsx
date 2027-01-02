import type { Bloqueo, Cita, TurnoSemanal } from '@nacar/contratos';
import { useMemo } from 'react';
import { diaSemana, fechasDesde, lunesDe, textoFecha } from '../../compartido/fechas.ts';
import { ESTADOS, nichoDe, nombreCompleto } from '../../compartido/textos.ts';
import { ColumnaHoras, ColumnaTiempo, construirElementosDia, type ElementoAgenda } from './BloquesAgenda.tsx';
import { rangoVisible } from './colocacion.ts';

type Props = {
  fecha: string;
  hoySede: string;
  zona: string;
  pasoGrillaMin: number;
  profesionalId?: string;
  citas: Cita[];
  bloqueos: Bloqueo[];
  turnosSemana: TurnoSemanal[];
  minutosAhora: number | null;
  nombresRecurso: ReadonlyMap<string, string>;
  puedeGestionar: boolean;
  alTocarEspacio: (fechaDia: string, hora: string) => void;
  alAbrirCita: (citaId: string) => void;
  alAbrirBloqueo: (bloqueo: Bloqueo) => void;
};

export const VistaSemana = ({
  fecha,
  hoySede,
  zona,
  pasoGrillaMin,
  profesionalId,
  citas,
  bloqueos,
  turnosSemana,
  minutosAhora,
  nombresRecurso,
  puedeGestionar,
  alTocarEspacio,
  alAbrirCita,
  alAbrirBloqueo,
}: Props) => {
  const dias = useMemo(() => fechasDesde(lunesDe(fecha), 7), [fecha]);

  const turnosPorDia = useMemo(() => {
    const mapa = new Map<number, TurnoSemanal[]>();
    for (const t of turnosSemana) {
      const lista = mapa.get(t.diaSemana) ?? [];
      lista.push(t);
      mapa.set(t.diaSemana, lista);
    }
    return mapa;
  }, [turnosSemana]);

  const elementosPorDia = useMemo(() => {
    const mapa = new Map<string, ElementoAgenda[]>();
    for (const d of dias) {
      mapa.set(
        d,
        construirElementosDia({
          citas,
          bloqueos,
          fecha: d,
          zona,
          profesionalId,
          nombresRecurso,
        }),
      );
    }
    return mapa;
  }, [dias, citas, bloqueos, zona, profesionalId, nombresRecurso]);

  const rango = useMemo(() => {
    const ocupaciones: { inicio: number; fin: number }[] = [];
    for (const lista of elementosPorDia.values()) {
      for (const el of lista) ocupaciones.push({ inicio: el.inicio, fin: el.fin });
    }
    return rangoVisible(turnosSemana, ocupaciones);
  }, [turnosSemana, elementosPorDia]);

  return (
    <section aria-label="Agenda de la semana" className="grid gap-3">
      {/* Celular: lista por día, sin rejilla apretada */}
      <div className="grid gap-3 md:hidden">
        {dias.map((d) => {
          const turnos = turnosPorDia.get(diaSemana(d)) ?? [];
          const cerrado = turnos.length === 0;
          const esHoy = d === hoySede;
          const lista = [...(elementosPorDia.get(d) ?? [])].sort((a, b) => a.inicio - b.inicio);

          return (
            <article key={d} className="border-linea bg-papel overflow-hidden rounded-2xl border">
              <header
                className={`border-linea flex items-center justify-between border-b px-4 py-2.5 ${
                  esHoy ? 'bg-mar-claro' : 'bg-fondo/50'
                }`}
              >
                <h2 className="text-sm font-bold first-letter:uppercase">
                  {textoFecha(d, { weekday: 'long', day: 'numeric', month: 'short' })}
                </h2>
                {cerrado && <span className="text-tenue text-xs font-semibold">Cerrado</span>}
              </header>

              {lista.length === 0 ? (
                <p className="text-tenue px-4 py-3 text-sm">Sin citas</p>
              ) : (
                <ul className="divide-linea divide-y">
                  {lista.map((el) => {
                    if (el.tipo === 'bloqueo') {
                      return (
                        <li key={el.id}>
                          <button
                            type="button"
                            onClick={() => alAbrirBloqueo(el.bloqueo)}
                            className="hover:bg-fondo flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-left"
                          >
                            <div>
                              <p className="text-sm font-semibold">{el.bloqueo.motivo || 'Bloqueo'}</p>
                              <p className="text-tenue text-xs">{el.nombreRecurso}</p>
                            </div>
                            <span className="text-tenue shrink-0 text-xs font-semibold">{el.horaTexto}</span>
                          </button>
                        </li>
                      );
                    }
                    const nicho = nichoDe(el.servicio.nicho);
                    const clienta = nombreCompleto(el.cita.cliente);
                    const estado = ESTADOS[el.cita.estado];
                    return (
                      <li key={el.id}>
                        <button
                          type="button"
                          onClick={() => alAbrirCita(el.cita.id)}
                          style={{ borderLeftColor: nicho.color }}
                          className="hover:bg-fondo flex min-h-11 w-full items-center justify-between gap-2 border-l-4 px-4 py-2.5 text-left"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{clienta}</p>
                            <p className="text-tenue truncate text-xs">{el.servicio.nombre}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-xs font-bold">{el.horaTexto}</p>
                            <p className="text-xs font-medium" style={{ color: nicho.color }}>
                              {estado}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>
          );
        })}
      </div>

      {/* Escritorio: 7 columnas lunes a domingo */}
      <div className="border-linea bg-papel hidden overflow-x-auto rounded-2xl border md:block">
        <div className="min-w-[54rem]">
          <div className="border-linea bg-papel sticky top-0 z-30 grid grid-cols-[4.5rem_repeat(7,minmax(0,1fr))] border-b">
            <div className="border-linea border-r p-2" />
            {dias.map((d) => {
              const cerrado = (turnosPorDia.get(diaSemana(d)) ?? []).length === 0;
              const esHoy = d === hoySede;
              return (
                <div
                  key={d}
                  className={`border-linea grid justify-items-center gap-0.5 border-r px-2 py-2.5 text-center last:border-r-0 ${
                    esHoy ? 'bg-mar-claro' : ''
                  }`}
                >
                  <span className="text-tenue text-xs font-semibold first-letter:uppercase">
                    {textoFecha(d, { weekday: 'short' })}
                  </span>
                  <span className={`text-base font-bold ${esHoy ? 'text-mar' : ''}`}>
                    {textoFecha(d, { day: 'numeric' })}
                  </span>
                  {cerrado && <span className="text-tenue text-[11px] font-semibold">Cerrado</span>}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-[4.5rem_repeat(7,minmax(0,1fr))] pt-3">
            <ColumnaHoras rango={rango} />
            {dias.map((d) => (
              <ColumnaTiempo
                key={d}
                rango={rango}
                turnos={turnosPorDia.get(diaSemana(d)) ?? []}
                elementos={elementosPorDia.get(d) ?? []}
                minutosAhora={d === hoySede ? minutosAhora : null}
                pasoGrillaMin={pasoGrillaMin}
                alTocarEspacio={puedeGestionar ? (h) => alTocarEspacio(d, h) : undefined}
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

import type { Bloqueo, Cita } from '@nacar/contratos';
import { type MouseEvent } from 'react';
import { aLocal, horaDe, textoHora } from '../../compartido/fechas.ts';
import { ESTADOS, nichoDe, nombreCompleto } from '../../compartido/textos.ts';
import {
  PX_POR_HORA,
  altoBloque,
  horasDelRango,
  minutosAPosicion,
  posicionAHora,
  repartirCruces,
  tramoEnDia,
  tramosCerrados,
  type ConPosicion,
  type RangoMinutos,
  type TramoHorario,
} from './colocacion.ts';

export type ElementoCita = {
  tipo: 'cita';
  id: string;
  cita: Cita;
  servicio: Cita['servicios'][number];
  inicio: number;
  fin: number;
  horaTexto: string;
};

export type ElementoBloqueo = {
  tipo: 'bloqueo';
  id: string;
  bloqueo: Bloqueo;
  inicio: number;
  fin: number;
  horaTexto: string;
  nombreRecurso: string;
};

export type ElementoAgenda = ElementoCita | ElementoBloqueo;

export const construirElementosDia = (opciones: {
  citas: readonly Cita[];
  bloqueos: readonly Bloqueo[];
  fecha: string;
  zona: string;
  profesionalId?: string;
  soloRecursosIds?: ReadonlySet<string>;
  nombresRecurso: ReadonlyMap<string, string>;
}): ElementoAgenda[] => {
  const { citas, bloqueos, fecha, zona, profesionalId, soloRecursosIds, nombresRecurso } = opciones;
  const elementos: ElementoAgenda[] = [];

  for (const cita of citas) {
    for (const servicio of cita.servicios) {
      if (profesionalId && servicio.profesionalId !== profesionalId) continue;
      if (soloRecursosIds && !soloRecursosIds.has(servicio.profesionalId)) continue;
      const tramo = tramoEnDia(servicio.desde, servicio.hasta, fecha, zona);
      if (!tramo) continue;
      const inicioLocal = aLocal(servicio.desde, zona);
      elementos.push({
        tipo: 'cita',
        id: `c-${cita.id}-${servicio.id}`,
        cita,
        servicio,
        inicio: tramo.inicio,
        fin: tramo.fin,
        horaTexto: textoHora(inicioLocal.fecha === fecha ? inicioLocal.hora : '00:00'),
      });
    }
  }

  for (const bloqueo of bloqueos) {
    if (profesionalId && bloqueo.recursoId !== profesionalId) continue;
    if (soloRecursosIds && !soloRecursosIds.has(bloqueo.recursoId)) continue;
    const tramo = tramoEnDia(bloqueo.desde, bloqueo.hasta, fecha, zona);
    if (!tramo) continue;
    const inicioLocal = aLocal(bloqueo.desde, zona);
    elementos.push({
      tipo: 'bloqueo',
      id: `b-${bloqueo.id}`,
      bloqueo,
      inicio: tramo.inicio,
      fin: tramo.fin,
      horaTexto: textoHora(inicioLocal.fecha === fecha ? inicioLocal.hora : '00:00'),
      nombreRecurso: nombresRecurso.get(bloqueo.recursoId) ?? 'Recurso',
    });
  }

  return elementos;
};

const TRAMA_BLOQUEO =
  'repeating-linear-gradient(-45deg, var(--color-fondo), var(--color-fondo) 6px, var(--color-linea) 6px, var(--color-linea) 12px)';

export const TarjetaBloque = ({
  elemento,
  rangoInicio,
  alAbrirCita,
  alAbrirBloqueo,
}: {
  elemento: ConPosicion<ElementoAgenda>;
  rangoInicio: number;
  alAbrirCita: (citaId: string) => void;
  alAbrirBloqueo: (bloqueo: Bloqueo) => void;
}) => {
  const top = minutosAPosicion(elemento.inicio, rangoInicio);
  const height = altoBloque(elemento.inicio, elemento.fin);
  const ancho = 100 / elemento.totalColumnas;
  const izquierda = elemento.columna * ancho;
  const compacto = height < 48;
  // Una cita de 45 minutos solo tiene alto para dos líneas.
  const dosLineas = height < 60;

  const estiloCaja = {
    top: `${top}px`,
    height: `${height}px`,
    left: `calc(${izquierda}% + 2px)`,
    width: `calc(${ancho}% - 4px)`,
  };

  if (elemento.tipo === 'bloqueo') {
    const motivo = elemento.bloqueo.motivo || 'Bloqueo';
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          alAbrirBloqueo(elemento.bloqueo);
        }}
        style={{ ...estiloCaja, backgroundImage: TRAMA_BLOQUEO }}
        aria-label={`Bloqueo ${elemento.horaTexto}, ${elemento.nombreRecurso}, ${motivo}`}
        className="border-tenue/50 text-tinta absolute z-10 overflow-hidden rounded-lg border px-2 py-1 text-left text-xs shadow-xs transition-opacity hover:opacity-95"
      >
        <span className="bg-papel/90 inline-block max-w-full truncate rounded px-1 font-semibold">
          {elemento.horaTexto} · {motivo}
        </span>
      </button>
    );
  }

  const nicho = nichoDe(elemento.servicio.nicho);
  const clienta = nombreCompleto(elemento.cita.cliente);
  const estado = ESTADOS[elemento.cita.estado];

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        alAbrirCita(elemento.cita.id);
      }}
      style={{
        ...estiloCaja,
        backgroundColor: nicho.fondo,
        color: nicho.color,
        borderLeftColor: nicho.color,
      }}
      aria-label={`${elemento.horaTexto}, ${clienta}, ${elemento.servicio.nombre}, ${estado}`}
      className="@container absolute z-10 flex flex-col justify-start overflow-hidden rounded-lg border border-black/10 border-l-4 px-2 py-1 text-left shadow-xs transition-brightness hover:brightness-95"
    >
      {compacto ? (
        <p className="truncate text-xs leading-tight font-semibold">
          {elemento.horaTexto} · {clienta} · {elemento.servicio.nombre} · {estado}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-0.5 text-xs leading-tight">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate font-bold">
              {elemento.horaTexto}
              {dosLineas && ` · ${clienta}`}
            </span>
            {/* En columnas angostas no cabe: el estado queda en el nombre accesible y en el detalle. */}
            <span className="hidden shrink-0 rounded bg-white/75 px-1.5 py-0.5 text-[11px] font-semibold @[10rem]:inline">
              {estado}
            </span>
          </div>
          {!dosLineas && <p className="truncate font-semibold">{clienta}</p>}
          <p className="truncate opacity-90">{elemento.servicio.nombre}</p>
        </div>
      )}
    </button>
  );
};

export const ColumnaHoras = ({ rango }: { rango: RangoMinutos }) => {
  const horas = horasDelRango(rango);
  const altoTotal = ((rango.fin - rango.inicio) / 60) * PX_POR_HORA;
  return (
    <div className="border-linea relative shrink-0 border-r select-none" style={{ height: `${altoTotal}px` }}>
      {horas.map((m) => (
        <span
          key={m}
          style={{ top: `${minutosAPosicion(m, rango.inicio)}px` }}
          className="text-tenue absolute right-2 -translate-y-1/2 text-xs font-medium whitespace-nowrap"
        >
          {m === 0 ? textoHora('00:00') : textoHora(horaDe(m))}
        </span>
      ))}
    </div>
  );
};

export const ColumnaTiempo = ({
  rango,
  turnos,
  elementos,
  minutosAhora,
  pasoGrillaMin,
  alTocarEspacio,
  alAbrirCita,
  alAbrirBloqueo,
}: {
  rango: RangoMinutos;
  turnos: readonly TramoHorario[];
  elementos: readonly ElementoAgenda[];
  minutosAhora: number | null;
  pasoGrillaMin: number;
  alTocarEspacio?: (hora: string) => void;
  alAbrirCita: (citaId: string) => void;
  alAbrirBloqueo: (bloqueo: Bloqueo) => void;
}) => {
  const horas = horasDelRango(rango);
  const cerrados = tramosCerrados(turnos, rango);
  const ubicados = repartirCruces(elementos);
  const altoTotal = ((rango.fin - rango.inicio) / 60) * PX_POR_HORA;

  const alClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!alTocarEspacio) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const hora = posicionAHora(e.clientY - rect.top, rango.inicio, pasoGrillaMin);
    alTocarEspacio(hora);
  };

  const mostrarLineaAhora = minutosAhora !== null && minutosAhora >= rango.inicio && minutosAhora <= rango.fin;

  return (
    <div
      onClick={alClick}
      style={{ height: `${altoTotal}px` }}
      className={`border-linea relative border-r last:border-r-0 ${alTocarEspacio ? 'cursor-pointer' : ''}`}
    >
      {cerrados.map((c, i) => (
        <div
          key={i}
          aria-hidden
          style={{
            top: `${minutosAPosicion(c.inicio, rango.inicio)}px`,
            height: `${((c.fin - c.inicio) / 60) * PX_POR_HORA}px`,
          }}
          className="bg-fondo/85 pointer-events-none absolute inset-x-0"
        />
      ))}

      {horas.map((m) => (
        <div
          key={m}
          aria-hidden
          style={{ top: `${minutosAPosicion(m, rango.inicio)}px` }}
          className="border-linea/60 pointer-events-none absolute inset-x-0 border-t"
        />
      ))}

      {mostrarLineaAhora && (
        <div
          aria-label="Hora actual"
          style={{ top: `${minutosAPosicion(minutosAhora, rango.inicio)}px` }}
          className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
        >
          <span className="bg-coral -ml-1.5 size-2.5 rounded-full" />
          <span className="bg-coral h-0.5 flex-1" />
        </div>
      )}

      {ubicados.map((el) => (
        <TarjetaBloque
          key={el.id}
          elemento={el}
          rangoInicio={rango.inicio}
          alAbrirCita={alAbrirCita}
          alAbrirBloqueo={alAbrirBloqueo}
        />
      ))}
    </div>
  );
};

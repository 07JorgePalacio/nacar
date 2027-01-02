import type { Nicho, Recurso, Servicio } from '@nacar/contratos';
import { useRecursos, useServicios } from '../../compartido/catalogo/hooks.ts';
import { Casilla, Seleccion } from '../../compartido/componentes/Campo.tsx';
import { Cargando, Fallo, Vacio } from '../../compartido/componentes/Estados.tsx';
import { textoDuracion } from '../../compartido/fechas.ts';
import { NICHOS, cop } from '../../compartido/textos.ts';

export type ServicioSeleccionado = {
  servicioId: string;
  profesionalId: string | null;
};

type Props = {
  sedeId: string;
  elegidos: ServicioSeleccionado[];
  alCambiar: (lista: ServicioSeleccionado[]) => void;
  /** Cuando la persona tiene rol profesional, solo agenda en su propia agenda. */
  profesionalPropia?: string | null;
  profesionalInicial?: string;
  error?: string;
};

const ORDEN_NICHOS = Object.keys(NICHOS) as Nicho[];

const profesionalesDelServicio = (recursos: Recurso[], sedeId: string, servicioId: string) =>
  recursos.filter(
    (r) =>
      r.activo &&
      r.tipo === 'profesional' &&
      r.sedeId === sedeId &&
      r.servicios.some((s) => s.servicioId === servicioId),
  );

/** Elige uno o varios servicios activos agrupados por nicho, con su profesional si aplica. */
export const SelectorServicios = ({
  sedeId,
  elegidos,
  alCambiar,
  profesionalPropia,
  profesionalInicial,
  error,
}: Props) => {
  const consultaServicios = useServicios();
  const consultaRecursos = useRecursos();
  const ocultaProfesional = profesionalPropia !== undefined;

  if (consultaServicios.error)
    return <Fallo error={consultaServicios.error} reintentar={() => void consultaServicios.refetch()} />;
  if (consultaRecursos.error)
    return <Fallo error={consultaRecursos.error} reintentar={() => void consultaRecursos.refetch()} />;
  if (consultaServicios.isPending || consultaRecursos.isPending) return <Cargando texto="Cargando servicios…" />;

  const activos = consultaServicios.data.filter((s) => s.activo);
  if (activos.length === 0) return <Vacio titulo="No hay servicios activos" />;

  const recursos = consultaRecursos.data;
  const grupos = ORDEN_NICHOS.map((nicho) => ({
    nicho,
    info: NICHOS[nicho],
    servicios: activos.filter((s) => s.nicho === nicho),
  })).filter((g) => g.servicios.length > 0);

  const alternar = (servicio: Servicio) => {
    const existe = elegidos.some((e) => e.servicioId === servicio.id);
    if (existe) {
      alCambiar(elegidos.filter((e) => e.servicioId !== servicio.id));
      return;
    }
    if (elegidos.length >= 8) return;
    let profesionalId: string | null = null;
    if (ocultaProfesional) {
      profesionalId = profesionalPropia;
    } else if (profesionalInicial) {
      const disponibles = profesionalesDelServicio(recursos, sedeId, servicio.id);
      if (disponibles.some((p) => p.id === profesionalInicial)) profesionalId = profesionalInicial;
    }
    alCambiar([...elegidos, { servicioId: servicio.id, profesionalId }]);
  };

  const cambiarProfesional = (servicioId: string, valor: string) => {
    alCambiar(elegidos.map((e) => (e.servicioId === servicioId ? { ...e, profesionalId: valor || null } : e)));
  };

  return (
    <fieldset className="grid gap-3">
      <legend className="text-sm font-semibold">Servicios</legend>
      {error && <p className="text-coral text-sm font-medium">{error}</p>}
      <div className="grid gap-3">
        {grupos.map(({ nicho, info, servicios }) => (
          <div key={nicho} className="border-linea rounded-pieza grid gap-1 border p-3">
            <p className="text-xs font-bold tracking-wide uppercase" style={{ color: info.color }}>
              {info.nombre}
            </p>
            {servicios.map((s) => {
              const seleccion = elegidos.find((e) => e.servicioId === s.id);
              const profesionales = ocultaProfesional ? [] : profesionalesDelServicio(recursos, sedeId, s.id);
              return (
                <div key={s.id} className="grid gap-2">
                  <Casilla
                    checked={Boolean(seleccion)}
                    onChange={() => alternar(s)}
                    etiqueta={
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-medium">{s.nombre}</span>
                        <span className="text-tenue text-sm">
                          {textoDuracion(s.duracionMin)} · {cop(s.precioCop)}
                        </span>
                      </span>
                    }
                  />
                  {seleccion && !ocultaProfesional && (
                    <div className="pl-8 pb-2">
                      <Seleccion
                        etiqueta={`Profesional para ${s.nombre}`}
                        value={seleccion.profesionalId ?? ''}
                        onChange={(e) => cambiarProfesional(s.id, e.target.value)}
                      >
                        <option value="">Cualquiera disponible</option>
                        {profesionales.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nombre}
                          </option>
                        ))}
                      </Seleccion>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </fieldset>
  );
};

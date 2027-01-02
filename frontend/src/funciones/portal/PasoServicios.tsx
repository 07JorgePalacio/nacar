import type { NegocioPublico, Nicho } from '@nacar/contratos';
import { Check, HelpCircle, Phone } from 'lucide-react';
import { useState, type RefObject } from 'react';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Vacio } from '../../compartido/componentes/Estados.tsx';
import { textoDuracion } from '../../compartido/fechas.ts';
import { cop, nichoDe } from '../../compartido/textos.ts';
import { MAX_SERVICIOS, nichosDisponibles, servicioAsesoria } from './estadoReserva.ts';

type Props = {
  negocio: NegocioPublico;
  nichoActivo: Nicho | null;
  servicioIds: string[];
  tituloRef: RefObject<HTMLHeadingElement | null>;
  alElegirNicho: (nicho: Nicho) => void;
  alAlternarServicio: (servicioId: string) => void;
  alElegirAsesoria: (servicioId: string, nicho: Nicho) => void;
  alContinuar: () => void;
};

export const PasoServicios = ({
  negocio,
  nichoActivo,
  servicioIds,
  tituloRef,
  alElegirNicho,
  alAlternarServicio,
  alElegirAsesoria,
  alContinuar,
}: Props) => {
  const [mostrarAyuda, setMostrarAyuda] = useState(false);
  const nichos = nichosDisponibles(negocio.servicios);
  const actual = nichoActivo && nichos.includes(nichoActivo) ? nichoActivo : (nichos[0] ?? null);
  const serviciosVisibles = actual ? negocio.servicios.filter((s) => s.nicho === actual) : [];
  const asesoria = servicioAsesoria(negocio.servicios);
  const limiteAlcanzado = servicioIds.length >= MAX_SERVICIOS;

  if (negocio.servicios.length === 0) {
    return (
      <section className="grid gap-4">
        <h2 ref={tituloRef} tabIndex={-1} className="text-xl font-bold outline-none">
          Qué quieres hacerte
        </h2>
        <Vacio titulo="No hay servicios disponibles por ahora">
          <p>Comunícate con el negocio al {negocio.sede.telefono}.</p>
        </Vacio>
      </section>
    );
  }

  return (
    <section className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 ref={tituloRef} tabIndex={-1} className="text-xl font-bold outline-none">
          Qué quieres hacerte
        </h2>
        <span className="text-tenue text-sm font-medium">
          {servicioIds.length} de {MAX_SERVICIOS} elegidos
        </span>
      </div>

      <div role="group" aria-label="Categorías de servicio" className="flex flex-wrap gap-2">
        {nichos.map((nicho) => {
          const info = nichoDe(nicho);
          const activo = nicho === actual;
          return (
            <button
              key={nicho}
              type="button"
              aria-pressed={activo}
              onClick={() => alElegirNicho(nicho)}
              className={`rounded-pieza inline-flex min-h-11 items-center gap-2 border px-4 text-sm font-semibold transition-colors ${
                activo ? 'border-mar bg-mar text-white' : 'border-linea bg-papel text-tinta hover:bg-mar-claro'
              }`}
            >
              {activo && <Check aria-hidden size={16} />}
              {info.nombre}
            </button>
          );
        })}
      </div>

      <div className="grid gap-3">
        {serviciosVisibles.map((servicio) => {
          const elegido = servicioIds.includes(servicio.id);
          const deshabilitado = !elegido && limiteAlcanzado;
          return (
            <button
              key={servicio.id}
              type="button"
              aria-pressed={elegido}
              disabled={deshabilitado}
              onClick={() => alAlternarServicio(servicio.id)}
              className={`rounded-pieza grid gap-1.5 border p-4 text-left transition-colors disabled:opacity-55 ${
                elegido ? 'border-mar bg-mar-claro/60 ring-mar ring-1' : 'border-linea bg-papel hover:border-mar/50'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="font-semibold">{servicio.nombre}</span>
                <span className="shrink-0 font-bold">{cop(servicio.precioCop)}</span>
              </div>
              {servicio.descripcion && <p className="text-tenue text-sm">{servicio.descripcion}</p>}
              <div className="text-tenue flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span>Duración: {textoDuracion(servicio.duracionMin)}</span>
                {servicio.anticipoCop > 0 && <span>Anticipo: {cop(servicio.anticipoCop)}</span>}
                {elegido && (
                  <span className="text-mar ml-auto inline-flex items-center gap-1 font-semibold">
                    <Check aria-hidden size={16} /> Elegido
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="border-linea bg-papel rounded-pieza border p-4">
        <button
          type="button"
          aria-expanded={mostrarAyuda}
          onClick={() => setMostrarAyuda((v) => !v)}
          className="text-mar flex min-h-11 w-full items-center gap-2 text-left font-semibold"
        >
          <HelpCircle aria-hidden size={18} />
          No sé cuál elegir
        </button>
        {mostrarAyuda && (
          <div className="border-linea mt-3 grid gap-3 border-t pt-3">
            {asesoria ? (
              <>
                <p className="text-sm">Te recomendamos empezar con esta opción:</p>
                <div className="bg-fondo rounded-pieza grid gap-1 p-3">
                  <p className="font-semibold">{asesoria.nombre}</p>
                  {asesoria.descripcion && <p className="text-tenue text-sm">{asesoria.descripcion}</p>}
                  <p className="text-tenue text-sm">
                    {cop(asesoria.precioCop)} · {textoDuracion(asesoria.duracionMin)}
                    {asesoria.anticipoCop > 0 ? ` · Anticipo: ${cop(asesoria.anticipoCop)}` : ''}
                  </p>
                </div>
                <div>
                  <Boton
                    tipo="secundario"
                    onClick={() => {
                      alElegirAsesoria(asesoria.id, asesoria.nicho);
                      setMostrarAyuda(false);
                    }}
                  >
                    Elegir {asesoria.nombre}
                  </Boton>
                </div>
              </>
            ) : (
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <Phone aria-hidden size={16} className="text-mar shrink-0" />
                <span>Llámanos o escríbenos para orientarte:</span>
                <a href={`tel:${negocio.sede.telefono}`} className="text-mar font-semibold underline">
                  {negocio.sede.telefono}
                </a>
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <Boton onClick={alContinuar} disabled={servicioIds.length === 0}>
          Continuar
        </Boton>
      </div>
    </section>
  );
};

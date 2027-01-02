import type { Recurso, Sede } from '@nacar/contratos';
import { CalendarOff, ChevronLeft, ChevronRight, Plus, WifiOff } from 'lucide-react';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { lunesDe, sumarDias, textoFecha } from '../../compartido/fechas.ts';
import type { VistaAgenda } from './colocacion.ts';

const SELECTOR = 'rounded-pieza border-linea bg-papel text-tinta min-h-11 border px-3 text-sm font-medium';

type Props = {
  sedesActivas: Sede[];
  sedeId: string;
  alCambiarSede: (id: string) => void;
  fecha: string;
  alCambiarFecha: (fecha: string) => void;
  alIrHoy: () => void;
  vista: VistaAgenda;
  alCambiarVista: (vista: VistaAgenda) => void;
  profesionales: Recurso[];
  profesionalId: string;
  alCambiarProfesional: (id: string) => void;
  esProfesional: boolean;
  puedeGestionar: boolean;
  alNuevaCita: () => void;
  alBloquear: () => void;
  desconectado: boolean;
  cargandoCambio: boolean;
};

const textoRango = (fecha: string, vista: VistaAgenda): string => {
  if (vista === 'dia') {
    const t = textoFecha(fecha);
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  const inicio = lunesDe(fecha);
  const fin = sumarDias(inicio, 6);
  const mismoMes = inicio.slice(0, 7) === fin.slice(0, 7);
  const desdeTexto = textoFecha(inicio, mismoMes ? { day: 'numeric' } : { day: 'numeric', month: 'short' });
  const hastaTexto = textoFecha(fin, { day: 'numeric', month: 'long' });
  return `${desdeTexto} – ${hastaTexto}`;
};

export const BarraAgenda = ({
  sedesActivas,
  sedeId,
  alCambiarSede,
  fecha,
  alCambiarFecha,
  alIrHoy,
  vista,
  alCambiarVista,
  profesionales,
  profesionalId,
  alCambiarProfesional,
  esProfesional,
  puedeGestionar,
  alNuevaCita,
  alBloquear,
  desconectado,
  cargandoCambio,
}: Props) => {
  const paso = vista === 'dia' ? 1 : 7;

  return (
    <header className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">Agenda</h1>
          {cargandoCambio && (
            <span role="status" className="text-tenue text-sm">
              Actualizando…
            </span>
          )}
        </div>
        {puedeGestionar && (
          <div className="flex flex-wrap items-center gap-2">
            <Boton tipo="secundario" onClick={alBloquear}>
              <CalendarOff aria-hidden size={18} />
              Bloquear horario
            </Boton>
            <Boton onClick={alNuevaCita}>
              <Plus aria-hidden size={18} />
              Nueva cita
            </Boton>
          </div>
        )}
      </div>

      {desconectado && (
        <p
          role="status"
          className="bg-ambar-claro text-ambar rounded-pieza flex items-center gap-2 px-3 py-2 text-sm font-medium"
        >
          <WifiOff aria-hidden size={16} className="shrink-0" />
          Sin conexión en tiempo real. Reconectando…
        </p>
      )}

      <div className="border-linea bg-papel rounded-2xl border p-3">
        <div className="flex flex-wrap items-center gap-2">
          {sedesActivas.length > 1 && (
            <select
              aria-label="Sede"
              value={sedeId}
              onChange={(e) => alCambiarSede(e.target.value)}
              className={SELECTOR}
            >
              {sedesActivas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-1">
            <Boton
              tipo="secundario"
              className="px-2.5"
              aria-label={vista === 'dia' ? 'Día anterior' : 'Semana anterior'}
              onClick={() => alCambiarFecha(sumarDias(fecha, -paso))}
            >
              <ChevronLeft aria-hidden size={18} />
            </Boton>
            <Boton tipo="secundario" onClick={alIrHoy}>
              Hoy
            </Boton>
            <Boton
              tipo="secundario"
              className="px-2.5"
              aria-label={vista === 'dia' ? 'Día siguiente' : 'Semana siguiente'}
              onClick={() => alCambiarFecha(sumarDias(fecha, paso))}
            >
              <ChevronRight aria-hidden size={18} />
            </Boton>
          </div>

          <p className="order-first min-w-0 basis-full text-base font-semibold sm:order-none sm:flex-1 sm:basis-0">
            {textoRango(fecha, vista)}
          </p>

          <input
            type="date"
            aria-label="Elegir fecha"
            value={fecha}
            onChange={(e) => {
              if (e.target.value) alCambiarFecha(e.target.value);
            }}
            className={SELECTOR}
          />

          <div role="group" aria-label="Vista" className="border-linea bg-fondo inline-flex rounded-xl border p-0.5">
            {(['dia', 'semana'] as const).map((v) => {
              const activa = vista === v;
              return (
                <button
                  key={v}
                  type="button"
                  aria-pressed={activa}
                  onClick={() => alCambiarVista(v)}
                  className={`min-h-10 rounded-lg px-3 text-sm font-semibold transition-colors ${
                    activa ? 'bg-mar text-white' : 'text-tinta hover:bg-mar-claro'
                  }`}
                >
                  {v === 'dia' ? 'Día' : 'Semana'}
                </button>
              );
            })}
          </div>

          {!esProfesional && (
            <select
              aria-label="Profesional"
              value={profesionalId}
              onChange={(e) => alCambiarProfesional(e.target.value)}
              className={SELECTOR}
            >
              <option value="todas">Todas</option>
              {profesionales.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    </header>
  );
};

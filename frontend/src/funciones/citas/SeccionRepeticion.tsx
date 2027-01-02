import type { ReglaSerie, VistaPreviaSerie } from '@nacar/contratos';
import { CheckCircle2, CircleAlert, TriangleAlert } from 'lucide-react';
import type { z } from 'zod';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo, Casilla, Seleccion } from '../../compartido/componentes/Campo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';
import { textoFecha, textoHora } from '../../compartido/fechas.ts';
import { DIAS, cop } from '../../compartido/textos.ts';

type Props = {
  regla: ReglaSerie;
  alCambiarRegla: (regla: ReglaSerie) => void;
  vistaPrevia: z.infer<typeof VistaPreviaSerie> | undefined;
  cargando: boolean;
  error: unknown;
  reintentar: () => void;
  omitirFechas: string[];
  alAlternarOmitir: (fecha: string) => void;
  puedeForzar: boolean;
  forzar: boolean;
  alCambiarForzar: (valor: boolean) => void;
};

/** Configura la repetición de una serie y muestra cada ocurrencia para omitir o forzar avisos. */
export const SeccionRepeticion = ({
  regla,
  alCambiarRegla,
  vistaPrevia,
  cargando,
  error,
  reintentar,
  omitirFechas,
  alAlternarOmitir,
  puedeForzar,
  forzar,
  alCambiarForzar,
}: Props) => {
  const cambiarFrecuencia = (frecuencia: ReglaSerie['frecuencia']) => {
    alCambiarRegla({
      ...regla,
      frecuencia,
      diasSemana: frecuencia === 'semana' ? regla.diasSemana : [],
    });
  };

  const alternarDia = (dia: number) => {
    const existe = regla.diasSemana.includes(dia);
    const siguientes = existe
      ? regla.diasSemana.filter((d) => d !== dia)
      : [...regla.diasSemana, dia].sort((a, b) => a - b);
    alCambiarRegla({ ...regla, diasSemana: siguientes });
  };

  const activas = vistaPrevia?.ocurrencias.filter((o) => !omitirFechas.includes(o.fecha)) ?? [];
  const conConflictosActivas = activas.filter((o) => !o.disponible);
  const hayBloqueoActivo = conConflictosActivas.some((o) => !o.forzable);
  const hayAvisosForzables = conConflictosActivas.length > 0 && !hayBloqueoActivo;

  return (
    <section aria-label="Repetición de la cita" className="border-linea bg-fondo rounded-pieza grid gap-4 border p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Seleccion
          etiqueta="Frecuencia"
          value={regla.frecuencia}
          onChange={(e) => cambiarFrecuencia(e.target.value as ReglaSerie['frecuencia'])}
        >
          <option value="dia">Días</option>
          <option value="semana">Semanas</option>
          <option value="mes">Meses</option>
        </Seleccion>
        <Campo
          etiqueta="Cada cuánto"
          type="number"
          min={1}
          max={12}
          value={regla.intervalo}
          onChange={(e) =>
            alCambiarRegla({ ...regla, intervalo: Math.max(1, Math.min(12, Number(e.target.value) || 1)) })
          }
        />
      </div>

      {regla.frecuencia === 'semana' && (
        <fieldset className="grid gap-2">
          <legend className="text-sm font-semibold">Días de la semana</legend>
          <div className="flex flex-wrap gap-2">
            {DIAS.map((nombre, i) => {
              const dia = i + 1;
              const marcado = regla.diasSemana.includes(dia);
              return (
                <label
                  key={dia}
                  className={`rounded-pieza border-linea grid min-h-11 min-w-12 cursor-pointer place-items-center border px-3 text-sm font-medium ${marcado ? 'border-mar bg-mar text-white' : 'bg-papel text-tinta'}`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={marcado}
                    onChange={() => alternarDia(dia)}
                    aria-label={nombre}
                  />
                  <span aria-hidden>{nombre.slice(0, 3)}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Seleccion
          etiqueta="Termina"
          value={regla.fin.tipo}
          onChange={(e) => {
            const tipo = e.target.value as ReglaSerie['fin']['tipo'];
            alCambiarRegla({
              ...regla,
              fin: tipo === 'veces' ? { tipo: 'veces', veces: 4 } : { tipo: 'fecha', fecha: '' },
            });
          }}
        >
          <option value="veces">Después de varias citas</option>
          <option value="fecha">En una fecha</option>
        </Seleccion>
        {regla.fin.tipo === 'veces' ? (
          <Campo
            etiqueta="Cantidad de citas"
            type="number"
            min={1}
            max={60}
            value={regla.fin.veces}
            onChange={(e) =>
              alCambiarRegla({
                ...regla,
                fin: { tipo: 'veces', veces: Math.max(1, Math.min(60, Number(e.target.value) || 1)) },
              })
            }
          />
        ) : (
          <Campo
            etiqueta="Fecha final"
            type="date"
            value={regla.fin.fecha}
            onChange={(e) => alCambiarRegla({ ...regla, fin: { tipo: 'fecha', fecha: e.target.value } })}
          />
        )}
      </div>

      {error ? (
        <Fallo error={error} reintentar={reintentar} />
      ) : cargando ? (
        <p role="status" className="text-tenue text-sm">
          Calculando fechas de la serie…
        </p>
      ) : vistaPrevia ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <p className="font-semibold">
              Se crearán {activas.length} de {vistaPrevia.solicitadas} citas
            </p>
            <p className="text-tenue">Precio por cita: {cop(vistaPrevia.precioPorCitaCop)}</p>
          </div>

          <ul className="grid gap-2">
            {vistaPrevia.ocurrencias.map((o) => {
              const omitida = omitirFechas.includes(o.fecha);
              const tieneConflicto = !o.disponible;
              return (
                <li
                  key={o.fecha}
                  className={`rounded-pieza border-linea bg-papel grid gap-2 border p-3 text-sm ${omitida ? 'opacity-65' : ''}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {omitida ? (
                        <span className="text-tenue font-semibold">Omitida</span>
                      ) : o.disponible ? (
                        <CheckCircle2 aria-hidden size={18} className="text-bien shrink-0" />
                      ) : o.forzable ? (
                        <TriangleAlert aria-hidden size={18} className="text-ambar shrink-0" />
                      ) : (
                        <CircleAlert aria-hidden size={18} className="text-coral shrink-0" />
                      )}
                      <span className={omitida ? 'line-through' : 'font-medium'}>
                        {textoFecha(o.fecha)}, {textoHora(o.hora)}
                      </span>
                    </div>
                    {tieneConflicto && (
                      <Boton tipo="secundario" onClick={() => alAlternarOmitir(o.fecha)}>
                        {omitida ? 'Incluir' : 'Omitir'}
                      </Boton>
                    )}
                  </div>
                  {tieneConflicto && !omitida && (
                    <ul className="grid gap-1 pl-6">
                      {o.conflictos.map((c, i) => (
                        <li key={`${c.tipo}-${i}`} className={c.severidad === 'bloqueo' ? 'text-coral' : 'text-ambar'}>
                          <strong>{c.severidad === 'bloqueo' ? 'No se puede: ' : 'Aviso: '}</strong>
                          {c.mensaje}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>

          {hayBloqueoActivo && (
            <p role="alert" className="text-coral text-sm font-medium">
              Omitir las fechas bloqueadas es obligatorio para crear la serie.
            </p>
          )}
          {hayAvisosForzables && puedeForzar && (
            <Casilla
              etiqueta="Agendar aunque haya avisos"
              checked={forzar}
              onChange={(e) => alCambiarForzar(e.target.checked)}
            />
          )}
        </div>
      ) : null}
    </section>
  );
};

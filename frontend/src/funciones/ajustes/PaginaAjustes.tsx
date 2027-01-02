import type { Sede } from '@nacar/contratos';
import { Lock, Plus } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useHorarioSede, useSedes } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Seleccion } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { Cargando, ConDatos, Vacio } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { EditorHorario, PanelExcepciones } from '../../compartido/horario/index.ts';
import { usePuede, useSesion } from '../sesion/index.ts';
import { DialogoNuevaSede } from './DialogoNuevaSede.tsx';
import { useGuardarHorarioSede } from './hooks.ts';
import { SeccionDatos } from './SeccionDatos.tsx';
import { SeccionReservas } from './SeccionReservas.tsx';

type Seccion = 'datos' | 'horario' | 'excepciones' | 'reservas';
type AccionPendiente = { tipo: 'seccion'; valor: Seccion } | { tipo: 'sede'; valor: string };

const SECCIONES: { id: Seccion; titulo: string }[] = [
  { id: 'datos', titulo: 'Datos' },
  { id: 'horario', titulo: 'Horario' },
  { id: 'excepciones', titulo: 'Fechas especiales' },
  { id: 'reservas', titulo: 'Reservas en línea' },
];

export const PaginaAjustes = () => {
  const sesion = useSesion();
  const puedeConfigurar = usePuede('configurar');

  if (sesion.isPending) return <Cargando />;
  if (!puedeConfigurar) {
    return (
      <section aria-label="Sin acceso" className="mx-auto grid max-w-md gap-3 py-12 text-center">
        <div className="bg-coral-claro text-coral mx-auto grid size-12 place-items-center rounded-full">
          <Lock aria-hidden size={22} />
        </div>
        <h1 className="text-2xl font-bold">No tienes acceso a ajustes</h1>
        <p className="text-tenue">Solo la dueña puede cambiar la configuración de las sedes.</p>
      </section>
    );
  }

  return <ContenidoAjustes />;
};

const ContenidoAjustes = () => {
  const sedes = useSedes();
  const [sedeElegida, setSedeElegida] = useState<string>('');
  const [seccion, setSeccion] = useState<Seccion>('datos');
  const [sucio, setSucio] = useState(false);
  const [pendiente, setPendiente] = useState<AccionPendiente | null>(null);
  const [abiertoCrear, setAbiertoCrear] = useState(false);

  const reportarSucio = useCallback((valor: boolean) => {
    setSucio(valor);
  }, []);

  const pedirCambio = (accion: AccionPendiente) => {
    if (accion.tipo === 'seccion' && accion.valor === seccion) return;
    if (accion.tipo === 'sede' && accion.valor === sedeElegida) return;
    if (sucio) {
      setPendiente(accion);
      return;
    }
    aplicarAccion(accion);
  };

  const aplicarAccion = (accion: AccionPendiente) => {
    setSucio(false);
    setPendiente(null);
    if (accion.tipo === 'seccion') {
      setSeccion(accion.valor);
    } else {
      setSedeElegida(accion.valor);
    }
  };

  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Ajustes</h1>
        <Boton onClick={() => setAbiertoCrear(true)}>
          <Plus aria-hidden size={18} />
          Nueva sede
        </Boton>
      </header>

      <ConDatos consulta={sedes}>
        {(lista) => {
          if (lista.length === 0) {
            return (
              <Vacio titulo="Todavía no hay sedes">
                <p>Crea tu primera sede para configurar su horario y reservas en línea.</p>
              </Vacio>
            );
          }
          const sede = lista.find((s) => s.id === sedeElegida) ?? lista[0]!;

          return (
            <div className="grid gap-5">
              <div className="max-w-xs">
                <Seleccion
                  etiqueta="Sede"
                  value={sede.id}
                  onChange={(e) => pedirCambio({ tipo: 'sede', valor: e.target.value })}
                >
                  {lista.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </Seleccion>
              </div>

              <div
                role="tablist"
                aria-label="Secciones de la sede"
                className="border-linea flex flex-wrap gap-1 border-b"
              >
                {SECCIONES.map(({ id, titulo }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={seccion === id}
                    onClick={() => pedirCambio({ tipo: 'seccion', valor: id })}
                    className={`min-h-11 border-b-2 px-3 text-sm font-semibold transition-colors ${
                      seccion === id ? 'border-mar text-mar' : 'text-tenue hover:text-tinta border-transparent'
                    }`}
                  >
                    {titulo}
                  </button>
                ))}
              </div>

              {seccion === 'datos' && <SeccionDatos key={sede.id} sede={sede} alCambiarSucio={reportarSucio} />}

              {seccion === 'horario' && <SeccionHorarioSede sede={sede} alCambiarSucio={reportarSucio} />}

              {seccion === 'excepciones' && (
                <PanelExcepciones
                  key={sede.id}
                  sedeId={sede.id}
                  zonaHoraria={sede.zonaHoraria}
                  recursoId={null}
                  mostrarFestivos={true}
                />
              )}

              {seccion === 'reservas' && <SeccionReservas key={sede.id} sede={sede} alCambiarSucio={reportarSucio} />}
            </div>
          );
        }}
      </ConDatos>

      {abiertoCrear && (
        <DialogoNuevaSede
          alCerrar={() => setAbiertoCrear(false)}
          alCrear={(nueva) => {
            setSucio(false);
            setSedeElegida(nueva.id);
          }}
        />
      )}

      {pendiente && (
        <Dialogo titulo="Cambios sin guardar" alCerrar={() => setPendiente(null)}>
          <div className="grid gap-4">
            <p>Tienes cambios sin guardar en esta sección. Si sales ahora, los perderás.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Boton tipo="secundario" onClick={() => setPendiente(null)}>
                Seguir editando
              </Boton>
              <Boton tipo="peligro" onClick={() => aplicarAccion(pendiente)}>
                Salir sin guardar
              </Boton>
            </div>
          </div>
        </Dialogo>
      )}
    </div>
  );
};

const SeccionHorarioSede = ({ sede, alCambiarSucio }: { sede: Sede; alCambiarSucio: (sucio: boolean) => void }) => {
  const horario = useHorarioSede(sede.id);
  const guardar = useGuardarHorarioSede(sede.id);
  const notificar = useNotas();

  return (
    <ConDatos consulta={horario}>
      {(datos) => (
        <EditorHorario
          key={`${sede.id}-${JSON.stringify(datos.turnos)}`}
          turnosIniciales={datos.turnos}
          guardando={guardar.isPending}
          error={guardar.error}
          alCambiarSucio={alCambiarSucio}
          alGuardar={async (nuevo) => {
            await guardar.mutateAsync(nuevo);
            notificar('Horario de la sede guardado.');
          }}
        />
      )}
    </ConDatos>
  );
};

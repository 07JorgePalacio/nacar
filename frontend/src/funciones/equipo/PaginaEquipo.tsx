import type { Recurso, TipoRecurso } from '@nacar/contratos';
import { Pencil, Plus, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useRecursos, useSedes } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Seleccion } from '../../compartido/componentes/Campo.tsx';
import { ConDatos, Vacio } from '../../compartido/componentes/Estados.tsx';
import { usePuede, useSesion } from '../sesion/index.ts';
import { DialogoProfesional } from './DialogoProfesional.tsx';
import { DialogoRecurso } from './DialogoRecurso.tsx';
import { SeccionUsuarios } from './SeccionUsuarios.tsx';

const GRUPOS: { tipo: TipoRecurso; titulo: string }[] = [
  { tipo: 'profesional', titulo: 'Profesionales' },
  { tipo: 'cabina', titulo: 'Cabinas' },
  { tipo: 'equipo', titulo: 'Equipos' },
];

export const PaginaEquipo = () => {
  const sesion = useSesion();
  const puedeConfigurar = usePuede('configurar');
  const puedeUsuarios = usePuede('gestionar_usuarios');

  const sedes = useSedes();
  const recursos = useRecursos();

  const [vista, setVista] = useState<'recursos' | 'usuarios'>('recursos');
  const [sedeElegida, setSedeElegida] = useState<string>('');
  const [creando, setCreando] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [configurandoId, setConfigurandoId] = useState<string | null>(null);

  const listaSedes = sedes.data ?? [];
  const sedeActual = listaSedes.find((s) => s.id === sedeElegida) ?? listaSedes[0];
  const todosRecursos = recursos.data ?? [];
  const recursoEditando = editandoId ? todosRecursos.find((r) => r.id === editandoId) : undefined;
  const recursoConfigurando = configurandoId ? todosRecursos.find((r) => r.id === configurandoId) : undefined;

  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Equipo</h1>
        {puedeUsuarios && (
          <div role="tablist" aria-label="Secciones de equipo" className="bg-mar-claro flex rounded-xl p-1">
            {(
              [
                ['recursos', 'Recursos'],
                ['usuarios', 'Usuarios'],
              ] as const
            ).map(([id, texto]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={vista === id}
                onClick={() => setVista(id)}
                className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors ${
                  vista === id ? 'bg-papel text-mar shadow-xs' : 'text-tenue hover:text-tinta'
                }`}
              >
                {texto}
              </button>
            ))}
          </div>
        )}
      </header>

      {vista === 'recursos' && (
        <ConDatos consulta={sedes}>
          {(sedesDisponibles) => {
            if (sedesDisponibles.length === 0) {
              return (
                <Vacio titulo="Todavía no hay sedes">
                  <p>Crea una sede en Ajustes para agregar tu equipo.</p>
                </Vacio>
              );
            }
            const sede = sedeActual ?? sedesDisponibles[0]!;

            return (
              <div className="grid gap-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-52 flex-1 sm:max-w-xs">
                    <Seleccion etiqueta="Sede" value={sede.id} onChange={(e) => setSedeElegida(e.target.value)}>
                      {sedesDisponibles.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nombre}
                        </option>
                      ))}
                    </Seleccion>
                  </div>
                  {puedeConfigurar && (
                    <Boton onClick={() => setCreando(true)}>
                      <Plus aria-hidden size={18} />
                      Nuevo recurso
                    </Boton>
                  )}
                </div>

                <ConDatos consulta={recursos}>
                  {(lista) => {
                    const deLaSede = lista.filter((r) => r.sedeId === sede.id);
                    if (deLaSede.length === 0) {
                      return (
                        <Vacio titulo={`Sin recursos en ${sede.nombre}`}>
                          <p>Agrega profesionales, cabinas o equipos para empezar a agendar.</p>
                        </Vacio>
                      );
                    }

                    return (
                      <div className="grid gap-6">
                        {GRUPOS.map(({ tipo, titulo }) => {
                          const grupo = deLaSede.filter((r) => r.tipo === tipo);
                          if (grupo.length === 0) return null;

                          return (
                            <section key={tipo} aria-label={titulo} className="grid gap-3">
                              <h2 className="text-lg font-bold">{titulo}</h2>
                              <ul className="grid gap-2.5">
                                {grupo.map((r) => (
                                  <TarjetaRecurso
                                    key={r.id}
                                    recurso={r}
                                    puedeConfigurar={puedeConfigurar}
                                    alEditar={() => setEditandoId(r.id)}
                                    alConfigurar={() => setConfigurandoId(r.id)}
                                  />
                                ))}
                              </ul>
                            </section>
                          );
                        })}
                      </div>
                    );
                  }}
                </ConDatos>

                {creando && <DialogoRecurso sedeId={sede.id} alCerrar={() => setCreando(false)} />}

                {recursoEditando && (
                  <DialogoRecurso
                    key={recursoEditando.id}
                    sedeId={recursoEditando.sedeId}
                    recurso={recursoEditando}
                    alCerrar={() => setEditandoId(null)}
                  />
                )}

                {recursoConfigurando && (
                  <DialogoProfesional
                    key={recursoConfigurando.id}
                    recurso={recursoConfigurando}
                    zonaHoraria={sede.zonaHoraria}
                    puedeConfigurar={puedeConfigurar}
                    alCerrar={() => setConfigurandoId(null)}
                  />
                )}
              </div>
            );
          }}
        </ConDatos>
      )}

      {vista === 'usuarios' && puedeUsuarios && sesion.data && (
        <SeccionUsuarios
          usuarioActualId={sesion.data.usuario.id}
          profesionales={todosRecursos.filter((r) => r.tipo === 'profesional')}
        />
      )}
    </div>
  );
};

const TarjetaRecurso = ({
  recurso,
  puedeConfigurar,
  alEditar,
  alConfigurar,
}: {
  recurso: Recurso;
  puedeConfigurar: boolean;
  alEditar: () => void;
  alConfigurar: () => void;
}) => (
  <li className="border-linea bg-papel flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
    <div className="flex items-center gap-3">
      <span
        aria-hidden
        className="size-4 shrink-0 rounded-full ring-1 ring-black/15"
        style={{ backgroundColor: recurso.color }}
      />
      <div className="grid gap-1">
        <p className="font-bold">{recurso.nombre}</p>
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <span
            className={`rounded-full px-2.5 py-0.5 ${
              recurso.activo ? 'bg-bien-claro text-bien' : 'bg-coral-claro text-coral'
            }`}
          >
            {recurso.activo ? 'Activo' : 'Inactivo'}
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 ${
              recurso.enLinea ? 'bg-mar-claro text-mar' : 'bg-fondo text-tenue'
            }`}
          >
            {recurso.enLinea ? 'En línea' : 'Solo interno'}
          </span>
        </div>
      </div>
    </div>

    <div className="flex flex-wrap items-center gap-2">
      {recurso.tipo === 'profesional' && (
        <Boton tipo="secundario" onClick={alConfigurar} className="text-sm">
          <SlidersHorizontal aria-hidden size={16} />
          {puedeConfigurar ? 'Servicios y horario' : 'Ver horario'}
        </Boton>
      )}
      {puedeConfigurar && (
        <Boton tipo="secundario" onClick={alEditar} aria-label={`Editar ${recurso.nombre}`} className="text-sm">
          <Pencil aria-hidden size={16} />
          Editar
        </Boton>
      )}
    </div>
  </li>
);

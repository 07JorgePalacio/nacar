import type { Anticipo, Nicho, Servicio } from '@nacar/contratos';
import { Globe, Pencil, Plus, Power } from 'lucide-react';
import { useState } from 'react';
import { useServicios } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Casilla } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { ConDatos, Fallo, Vacio } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { textoDuracion } from '../../compartido/fechas.ts';
import { cop, NICHOS } from '../../compartido/textos.ts';
import { usePuede } from '../sesion/index.ts';
import { DialogoServicio } from './DialogoServicio.tsx';
import { useEditarServicio } from './hooks.ts';

const ORDEN_NICHOS: Nicho[] = ['cejas', 'pestanas', 'unas', 'labios', 'otro'];

const textoAnticipo = (anticipo: Anticipo): string => {
  if (anticipo.tipo === 'fijo') return `Anticipo ${cop(anticipo.valorCop)}`;
  if (anticipo.tipo === 'porcentaje') return `Anticipo ${anticipo.porcentaje}%`;
  return 'Sin anticipo';
};

export const PaginaServicios = () => {
  const [mostrarInactivos, setMostrarInactivos] = useState(false);
  const [creando, setCreando] = useState(false);
  const [editando, setEditando] = useState<Servicio | null>(null);
  const [desactivando, setDesactivando] = useState<Servicio | null>(null);

  const puedeConfigurar = usePuede('configurar');
  const consulta = useServicios();
  const editar = useEditarServicio();
  const notificar = useNotas();

  const confirmarDesactivar = async () => {
    if (!desactivando) return;
    try {
      await editar.mutateAsync({ id: desactivando.id, datos: { version: desactivando.version, activo: false } });
      notificar('Servicio desactivado');
      setDesactivando(null);
    } catch {
      // El error se muestra en el diálogo de confirmación.
    }
  };

  const reactivar = async (servicio: Servicio) => {
    try {
      await editar.mutateAsync({ id: servicio.id, datos: { version: servicio.version, activo: true } });
      notificar('Servicio activado');
    } catch {
      // El error se muestra con el estado de la mutación si aplica.
    }
  };

  return (
    <section className="mx-auto grid max-w-5xl gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Servicios</h1>
        {puedeConfigurar && (
          <Boton onClick={() => setCreando(true)}>
            <Plus aria-hidden size={18} />
            Nuevo servicio
          </Boton>
        )}
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Casilla
          etiqueta="Mostrar inactivos"
          checked={mostrarInactivos}
          onChange={(e) => setMostrarInactivos(e.target.checked)}
        />
      </div>

      <ConDatos consulta={consulta}>
        {(servicios) => {
          if (servicios.length === 0) {
            return (
              <Vacio titulo="Aún no hay servicios">
                <p>Agrega los servicios que ofreces para empezar a agendar.</p>
                {puedeConfigurar && (
                  <div className="mt-4">
                    <Boton onClick={() => setCreando(true)}>Nuevo servicio</Boton>
                  </div>
                )}
              </Vacio>
            );
          }

          const visibles = mostrarInactivos ? servicios : servicios.filter((s) => s.activo);
          if (visibles.length === 0) {
            return (
              <Vacio titulo="No hay servicios activos">
                <p>Activa el filtro «Mostrar inactivos» para ver los demás.</p>
              </Vacio>
            );
          }

          const grupos = ORDEN_NICHOS.map((nicho) => ({
            nicho,
            items: visibles.filter((s) => s.nicho === nicho),
          })).filter((g) => g.items.length > 0);

          return (
            <div className="grid gap-6">
              {grupos.map(({ nicho, items }) => {
                const info = NICHOS[nicho];
                return (
                  <section key={nicho} aria-labelledby={`nicho-${nicho}`} className="grid gap-3">
                    <div className="flex items-center gap-2">
                      <h2
                        id={`nicho-${nicho}`}
                        className="rounded-full px-3 py-1 text-sm font-bold"
                        style={{ color: info.color, backgroundColor: info.fondo }}
                      >
                        {info.nombre}
                      </h2>
                      <span className="text-tenue text-sm">{items.length}</span>
                    </div>

                    <ul className="grid gap-3">
                      {items.map((s) => (
                        <li
                          key={s.id}
                          className="bg-papel border-linea flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
                        >
                          <div className="grid gap-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-bold">{s.nombre}</span>
                              {s.activo ? (
                                <span className="bg-bien-claro text-bien rounded-full px-2.5 py-0.5 text-xs font-semibold">
                                  Activo
                                </span>
                              ) : (
                                <span className="bg-ambar-claro text-ambar rounded-full px-2.5 py-0.5 text-xs font-semibold">
                                  Inactivo
                                </span>
                              )}
                              <span className="bg-mar-claro text-mar inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold">
                                <Globe aria-hidden size={13} />
                                {s.enLinea ? 'En línea' : 'Solo en el negocio'}
                              </span>
                            </div>
                            <p className="text-tenue text-sm">
                              {textoDuracion(s.duracionMin)} ·{' '}
                              <strong className="text-tinta">{cop(s.precioCop)}</strong> · {textoAnticipo(s.anticipo)}
                            </p>
                          </div>

                          {puedeConfigurar && (
                            <div className="flex flex-wrap items-center gap-2">
                              <Boton tipo="secundario" onClick={() => setEditando(s)}>
                                <Pencil aria-hidden size={16} />
                                Editar
                              </Boton>
                              {s.activo ? (
                                <Boton
                                  tipo="discreto"
                                  onClick={() => {
                                    editar.reset();
                                    setDesactivando(s);
                                  }}
                                >
                                  <Power aria-hidden size={16} />
                                  Desactivar
                                </Boton>
                              ) : (
                                <Boton tipo="secundario" ocupado={editar.isPending} onClick={() => void reactivar(s)}>
                                  Activar
                                </Boton>
                              )}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          );
        }}
      </ConDatos>

      {creando && <DialogoServicio alGuardar={() => setCreando(false)} alCerrar={() => setCreando(false)} />}

      {editando && (
        <DialogoServicio servicio={editando} alGuardar={() => setEditando(null)} alCerrar={() => setEditando(null)} />
      )}

      {desactivando && (
        <Dialogo titulo="Desactivar servicio" alCerrar={() => setDesactivando(null)}>
          <div className="grid gap-4">
            <p>
              Si desactivas <strong>{desactivando.nombre}</strong>, ya no se podrá reservar más. Las citas ya agendadas
              siguen sin cambios.
            </p>
            {editar.error && <Fallo error={editar.error} />}
            <div className="flex flex-wrap justify-end gap-2">
              <Boton tipo="secundario" onClick={() => setDesactivando(null)}>
                Cancelar
              </Boton>
              <Boton tipo="peligro" ocupado={editar.isPending} onClick={() => void confirmarDesactivar()}>
                Desactivar servicio
              </Boton>
            </div>
          </div>
        </Dialogo>
      )}
    </section>
  );
};

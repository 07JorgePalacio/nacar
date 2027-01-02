import type { Cliente } from '@nacar/contratos';
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useClientes } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { ConDatos, Vacio } from '../../compartido/componentes/Estados.tsx';
import { nombreCompleto } from '../../compartido/textos.ts';
import { usePuede } from '../sesion/index.ts';
import { formatearCelular } from './celular.ts';
import { DialogoCliente } from './DialogoCliente.tsx';
import { FichaCliente } from './FichaCliente.tsx';

const TAMANO_PAGINA = 30;
const ESPERA_BUSQUEDA_MS = 250;

export const PaginaClientes = () => {
  const [params, setParams] = useSearchParams();
  const qUrl = params.get('q') ?? '';
  const [busqueda, setBusqueda] = useState(qUrl);
  const [pagina, setPagina] = useState(0);
  const [creando, setCreando] = useState(false);
  const [editando, setEditando] = useState<Cliente | null>(null);
  const [ficha, setFicha] = useState<Cliente | null>(null);

  const puedeGestionar = usePuede('gestionar_clientes');

  useEffect(() => {
    if (busqueda === qUrl) return;
    const temporizador = setTimeout(() => {
      const siguiente = new URLSearchParams(params);
      if (busqueda.trim()) siguiente.set('q', busqueda.trim());
      else siguiente.delete('q');
      setParams(siguiente, { replace: true });
      setPagina(0);
    }, ESPERA_BUSQUEDA_MS);
    return () => clearTimeout(temporizador);
  }, [busqueda, qUrl, params, setParams]);

  const desplazamiento = pagina * TAMANO_PAGINA;
  const consulta = useClientes(qUrl, desplazamiento);

  return (
    <section className="mx-auto grid max-w-5xl gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Clientas</h1>
        {puedeGestionar && (
          <Boton onClick={() => setCreando(true)}>
            <Plus aria-hidden size={18} />
            Nueva clienta
          </Boton>
        )}
      </header>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="relative w-full max-w-md">
          <label htmlFor="buscar-clienta" className="mb-1.5 block text-sm font-semibold">
            Buscar clienta
          </label>
          <div className="relative">
            <Search
              aria-hidden
              size={18}
              className="text-tenue pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            />
            <input
              id="buscar-clienta"
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Nombre, celular o correo"
              className="rounded-pieza bg-papel text-tinta min-h-11 w-full border border-[#8a938f] py-2 pr-3 pl-10 text-base"
            />
          </div>
        </div>
        {consulta.data && (
          <p className="text-tenue text-sm font-medium" aria-live="polite">
            {consulta.data.total === 1 ? '1 resultado' : `${consulta.data.total} resultados`}
          </p>
        )}
      </div>

      <ConDatos consulta={consulta}>
        {({ clientes, total }) => {
          if (clientes.length === 0) {
            return qUrl.trim() ? (
              <Vacio titulo="Nadie coincide con la búsqueda">
                <p>Prueba con otro nombre, celular o correo.</p>
              </Vacio>
            ) : (
              <Vacio titulo="Aún no hay clientas">
                <p>Registra la primera clienta para agendarle citas.</p>
                {puedeGestionar && (
                  <div className="mt-4">
                    <Boton onClick={() => setCreando(true)}>Nueva clienta</Boton>
                  </div>
                )}
              </Vacio>
            );
          }

          const hayAnterior = pagina > 0;
          const haySiguiente = desplazamiento + TAMANO_PAGINA < total;

          return (
            <div className="grid gap-4">
              {/* Tarjetas en celular */}
              <ul className="grid gap-3 md:hidden">
                {clientes.map((c) => (
                  <li key={c.id} className="bg-papel border-linea rounded-2xl border p-4">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setFicha(c)}
                        className="text-mar min-h-11 text-left text-base font-bold underline-offset-2 hover:underline"
                      >
                        {nombreCompleto(c)}
                      </button>
                      {!c.activo && (
                        <span className="bg-ambar-claro text-ambar shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold">
                          Inactiva
                        </span>
                      )}
                    </div>
                    <p className="text-tenue mt-1 text-sm">{formatearCelular(c.celular) || 'Sin celular'}</p>
                    {c.correo && <p className="text-tenue text-sm break-all">{c.correo}</p>}
                  </li>
                ))}
              </ul>

              {/* Tabla en escritorio */}
              <div className="bg-papel border-linea hidden overflow-x-auto rounded-2xl border md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-linea text-tenue border-b">
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Nombre
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Celular
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Correo
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Estado
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientes.map((c) => (
                      <tr key={c.id} className="border-linea border-b last:border-b-0">
                        <td className="px-4 py-3 font-semibold">
                          <button
                            type="button"
                            onClick={() => setFicha(c)}
                            className="text-mar min-h-11 text-left underline-offset-2 hover:underline"
                          >
                            {nombreCompleto(c)}
                          </button>
                        </td>
                        <td className="px-4 py-3">{formatearCelular(c.celular) || '—'}</td>
                        <td className="px-4 py-3 break-all">{c.correo ?? '—'}</td>
                        <td className="px-4 py-3">
                          {!c.activo ? (
                            <span className="bg-ambar-claro text-ambar inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold">
                              Inactiva
                            </span>
                          ) : (
                            <span className="text-bien font-medium">Activa</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Boton tipo="discreto" onClick={() => setFicha(c)}>
                            Ver ficha
                          </Boton>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {(hayAnterior || haySiguiente) && (
                <nav aria-label="Paginación de clientas" className="flex items-center justify-between gap-3">
                  <Boton tipo="secundario" disabled={!hayAnterior} onClick={() => setPagina((p) => Math.max(0, p - 1))}>
                    <ChevronLeft aria-hidden size={18} />
                    Anterior
                  </Boton>
                  <span className="text-tenue text-sm">
                    {desplazamiento + 1}–{Math.min(desplazamiento + clientes.length, total)} de {total}
                  </span>
                  <Boton tipo="secundario" disabled={!haySiguiente} onClick={() => setPagina((p) => p + 1)}>
                    Siguiente
                    <ChevronRight aria-hidden size={18} />
                  </Boton>
                </nav>
              )}
            </div>
          );
        }}
      </ConDatos>

      {creando && <DialogoCliente alGuardar={() => setCreando(false)} alCerrar={() => setCreando(false)} />}

      {ficha && (
        <FichaCliente
          cliente={ficha}
          alEditar={(c) => {
            setFicha(null);
            setEditando(c);
          }}
          alCerrar={() => setFicha(null)}
        />
      )}

      {editando && (
        <DialogoCliente
          cliente={editando}
          alGuardar={(actualizada) => {
            setEditando(null);
            setFicha(actualizada);
          }}
          alCerrar={() => setEditando(null)}
        />
      )}
    </section>
  );
};

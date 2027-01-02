import type { Cliente } from '@nacar/contratos';
import { UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useClientes } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo } from '../../compartido/componentes/Campo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';
import { nombreCompleto } from '../../compartido/textos.ts';
import { DialogoCliente } from '../clientes/index.ts';
import { usePuede } from '../sesion/index.ts';

type Props = {
  elegida: Cliente | null;
  alElegir: (cliente: Cliente | null) => void;
  error?: string;
};

/** Busca clientas con espera de 250 ms o permite crear una nueva sin salir del flujo. */
export const SelectorCliente = ({ elegida, alElegir, error }: Props) => {
  const [busqueda, setBusqueda] = useState('');
  const [consulta, setConsulta] = useState('');
  const [creando, setCreando] = useState(false);
  const puedeCrear = usePuede('gestionar_clientes');

  useEffect(() => {
    const t = setTimeout(() => setConsulta(busqueda.trim()), 250);
    return () => clearTimeout(t);
  }, [busqueda]);

  const clientes = useClientes(consulta);
  const lista = clientes.data?.clientes.filter((c) => c.activo) ?? [];

  return (
    <div className="grid gap-2">
      {elegida ? (
        <div className="border-linea bg-fondo rounded-pieza flex flex-wrap items-center justify-between gap-2 border p-3">
          <div>
            <p className="text-tenue text-xs font-semibold">Clienta</p>
            <p className="font-semibold">{nombreCompleto(elegida)}</p>
            {elegida.celular && <p className="text-tenue text-sm">{elegida.celular}</p>}
          </div>
          <Boton tipo="secundario" onClick={() => alElegir(null)}>
            Cambiar
          </Boton>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-48 flex-1">
              <Campo
                etiqueta="Clienta"
                type="search"
                placeholder="Buscar por nombre o celular"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                error={error}
              />
            </div>
            {puedeCrear && (
              <Boton tipo="secundario" onClick={() => setCreando(true)}>
                <UserPlus aria-hidden size={18} />
                Nueva clienta
              </Boton>
            )}
          </div>
          {clientes.error && <Fallo error={clientes.error} reintentar={() => void clientes.refetch()} />}
          {clientes.isPending ? (
            <p role="status" className="text-tenue text-sm">
              Buscando clientas…
            </p>
          ) : lista.length === 0 ? (
            <p className="text-tenue text-sm">No encontramos clientas con esa búsqueda.</p>
          ) : (
            <ul
              aria-label="Resultados de clientas"
              className="border-linea rounded-pieza grid max-h-44 divide-y divide-linea overflow-y-auto border"
            >
              {lista.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      alElegir(c);
                      setBusqueda('');
                    }}
                    className="hover:bg-mar-claro flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left"
                  >
                    <span className="font-medium">{nombreCompleto(c)}</span>
                    {c.celular && <span className="text-tenue text-sm">{c.celular}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {creando && (
        <DialogoCliente
          alGuardar={(c) => {
            alElegir(c);
            setCreando(false);
          }}
          alCerrar={() => setCreando(false)}
        />
      )}
    </div>
  );
};

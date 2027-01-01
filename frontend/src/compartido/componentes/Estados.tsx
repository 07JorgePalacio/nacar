import type { Conflicto } from '@nacar/contratos';
import { CircleAlert, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { mensajeDe } from '../api.ts';
import { Boton } from './Boton.tsx';

export const Cargando = ({ texto = 'Cargando…' }: { texto?: string }) => (
  <p role="status" className="text-tenue grid min-h-40 place-items-center">
    {texto}
  </p>
);
export const Vacio = ({ titulo, children }: { titulo: string; children?: ReactNode }) => (
  <div className="border-linea rounded-2xl border border-dashed p-8 text-center">
    <p className="text-lg font-semibold">{titulo}</p>
    {children && <div className="text-tenue mt-2">{children}</div>}
  </div>
);
export const Fallo = ({ error, reintentar }: { error: unknown; reintentar?: () => void }) => (
  <div
    role="alert"
    className="bg-coral-claro text-coral rounded-pieza flex flex-wrap items-center gap-3 p-3 font-medium"
  >
    <CircleAlert aria-hidden size={20} className="shrink-0" />
    <span className="flex-1">{mensajeDe(error)}</span>
    {reintentar && (
      <Boton tipo="secundario" onClick={reintentar}>
        Reintentar
      </Boton>
    )}
  </div>
);

type Consulta<T> = { data: T | undefined; error: unknown; refetch: () => unknown };
/** Cubre cargando y error. Con datos en pantalla, un fallo al refrescar no los borra. */
export const ConDatos = <T,>({ consulta, children }: { consulta: Consulta<T>; children: (datos: T) => ReactNode }) => {
  if (consulta.data !== undefined) return children(consulta.data);
  if (consulta.error) return <Fallo error={consulta.error} reintentar={() => void consulta.refetch()} />;
  return <Cargando />;
};

/** Distingue lo que se puede aceptar (aviso) de lo que no (bloqueo). */
export const ListaConflictos = ({ conflictos }: { conflictos: Conflicto[] }) => (
  <ul role="alert" className="grid gap-2">
    {conflictos.map((c, i) => (
      <li
        key={`${c.tipo}-${i}`}
        className={`rounded-pieza flex gap-2 p-3 ${c.severidad === 'bloqueo' ? 'bg-coral-claro text-coral' : 'bg-ambar-claro text-ambar'}`}
      >
        <TriangleAlert aria-hidden size={18} className="mt-0.5 shrink-0" />
        <span>
          <strong>{c.severidad === 'bloqueo' ? 'No se puede: ' : 'Aviso: '}</strong>
          {c.mensaje}
        </span>
      </li>
    ))}
  </ul>
);

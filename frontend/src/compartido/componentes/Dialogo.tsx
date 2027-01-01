import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

/** Ventana modal nativa: atrapa el foco, cierra con Esc y devuelve el foco. Móntala solo cuando deba verse. */
export const Dialogo = ({
  titulo,
  alCerrar,
  children,
}: {
  titulo: string;
  alCerrar: () => void;
  children: ReactNode;
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialogo = ref.current!;
    if (!dialogo.open) dialogo.showModal();
    return () => dialogo.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        alCerrar();
      }}
      className="bg-papel text-tinta m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-2xl p-5 sm:m-auto sm:max-w-xl sm:rounded-2xl sm:p-6"
    >
      <header className="mb-4 flex items-start justify-between gap-4">
        <h2 id={id} className="text-xl font-bold">
          {titulo}
        </h2>
        <button
          type="button"
          onClick={alCerrar}
          aria-label="Cerrar"
          className="hover:bg-mar-claro -m-2 grid size-11 shrink-0 place-items-center rounded-full"
        >
          <X aria-hidden size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
};

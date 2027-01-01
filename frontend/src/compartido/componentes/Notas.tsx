import { createContext, use, useCallback, useState, type ReactNode } from 'react';

const Contexto = createContext<(texto: string) => void>(() => {});
/** Muestra una nota breve: `const notificar = useNotas(); notificar('Cita creada')`. */
export const useNotas = () => use(Contexto);

export const ProveedorNotas = ({ children }: { children: ReactNode }) => {
  const [nota, setNota] = useState<{ id: number; texto: string } | null>(null);
  const notificar = useCallback((texto: string) => {
    const id = Math.random();
    setNota({ id, texto });
    setTimeout(() => setNota((n) => (n?.id === id ? null : n)), 5000);
  }, []);
  return (
    <Contexto value={notificar}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-50 grid place-items-center px-4 md:bottom-6"
      >
        {nota && <p className="bg-tinta rounded-pieza px-4 py-3 font-medium text-white shadow-lg">{nota.texto}</p>}
      </div>
    </Contexto>
  );
};

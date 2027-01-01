import { useId, type ComponentProps, type ReactNode } from 'react';

const CAJA =
  'rounded-pieza min-h-11 w-full border border-[#8a938f] bg-papel px-3 py-2 text-base text-tinta aria-invalid:border-coral disabled:opacity-60';
type Comun = { etiqueta: string; ayuda?: ReactNode; error?: string };

const Marco = ({
  id,
  etiqueta,
  ayuda,
  error,
  children,
}: Comun & {
  id: string;
  children: (aria: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode;
}) => (
  <div className="grid gap-1.5">
    <label htmlFor={id} className="text-sm font-semibold">
      {etiqueta}
    </label>
    {children({
      id,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ') || undefined,
    })}
    {ayuda && (
      <p id={`${id}-ayuda`} className="text-tenue text-sm">
        {ayuda}
      </p>
    )}
    {error && (
      <p id={`${id}-error`} className="text-coral text-sm font-medium">
        {error}
      </p>
    )}
  </div>
);

export const Campo = ({ etiqueta, ayuda, error, className = '', ...resto }: Comun & ComponentProps<'input'>) => {
  const id = useId();
  return (
    <Marco {...{ id, etiqueta, ayuda, error }}>
      {(aria) => <input {...resto} {...aria} className={`${CAJA} ${className}`} />}
    </Marco>
  );
};
export const Seleccion = ({ etiqueta, ayuda, error, className = '', ...resto }: Comun & ComponentProps<'select'>) => {
  const id = useId();
  return (
    <Marco {...{ id, etiqueta, ayuda, error }}>
      {(aria) => <select {...resto} {...aria} className={`${CAJA} ${className}`} />}
    </Marco>
  );
};
export const AreaTexto = ({ etiqueta, ayuda, error, className = '', ...resto }: Comun & ComponentProps<'textarea'>) => {
  const id = useId();
  return (
    <Marco {...{ id, etiqueta, ayuda, error }}>
      {(aria) => <textarea rows={3} {...resto} {...aria} className={`${CAJA} ${className}`} />}
    </Marco>
  );
};
export const Casilla = ({ etiqueta, ...resto }: { etiqueta: ReactNode } & ComponentProps<'input'>) => (
  <label className="flex min-h-11 items-start gap-3 py-2">
    <input type="checkbox" className="accent-mar mt-0.5 size-5 shrink-0" {...resto} />
    <span>{etiqueta}</span>
  </label>
);

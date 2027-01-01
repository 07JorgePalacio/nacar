import type { ComponentProps } from 'react';

const TIPOS = {
  principal: 'bg-mar text-white hover:bg-mar/90',
  secundario: 'border border-linea bg-papel text-tinta hover:bg-mar-claro',
  peligro: 'bg-coral text-white hover:bg-coral/90',
  discreto: 'text-mar hover:bg-mar-claro',
};
type Props = ComponentProps<'button'> & { tipo?: keyof typeof TIPOS; ocupado?: boolean };
/** `ocupado` bloquea el doble clic mientras responde la API. */
export const Boton = ({ tipo = 'principal', ocupado = false, disabled, className = '', children, ...resto }: Props) => (
  <button
    type="button"
    disabled={disabled || ocupado}
    aria-busy={ocupado || undefined}
    className={`rounded-pieza inline-flex min-h-11 items-center justify-center gap-2 px-4 font-semibold transition-colors disabled:opacity-55 ${TIPOS[tipo]} ${className}`}
    {...resto}
  >
    {children}
  </button>
);

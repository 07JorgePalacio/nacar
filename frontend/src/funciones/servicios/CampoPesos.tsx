import type { ReactNode } from 'react';
import { Campo } from '../../compartido/componentes/Campo.tsx';

const miles = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

const formatear = (valor: number | null): string => (valor === null ? '' : miles.format(valor));

type Props = {
  etiqueta: string;
  valor: number | null;
  alCambiar: (valor: number | null) => void;
  ayuda?: ReactNode;
  error?: string;
  required?: boolean;
  placeholder?: string;
};

/** Campo de pesos colombianos: muestra separador de miles y entrega un entero sin decimales. */
export const CampoPesos = ({ etiqueta, valor, alCambiar, ayuda, error, required, placeholder = '0' }: Props) => (
  <Campo
    etiqueta={etiqueta}
    type="text"
    inputMode="numeric"
    value={formatear(valor)}
    placeholder={placeholder}
    required={required}
    ayuda={ayuda}
    error={error}
    onChange={(e) => {
      const digitos = e.target.value.replace(/\D/g, '');
      if (!digitos) {
        alCambiar(null);
        return;
      }
      const numero = Math.min(Number(digitos), 1_000_000_000);
      alCambiar(numero);
    }}
  />
);

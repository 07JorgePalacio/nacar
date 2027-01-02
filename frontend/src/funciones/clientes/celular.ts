const E164 = /^\+[1-9]\d{7,14}$/;
const CO_E164 = /^\+57(\d{3})(\d{3})(\d{4})$/;
const CO_LOCAL = /^\d{10}$/;

/** Muestra un número colombiano como `300 123 4567` y deja intactos los demás internacionales. */
export const formatearCelular = (celular: string | null): string => {
  if (!celular) return '';
  const co = CO_E164.exec(celular);
  return co ? `${co[1]} ${co[2]} ${co[3]}` : celular;
};

/** Convierte entrada colombiana (`300 123 4567`) o internacional (`+...`) a E.164, o `null` si está vacío. */
export const aCelularE164 = (entrada: string): { valor: string | null; error?: string } => {
  const limpio = entrada.trim().replace(/[\s()-]/g, '');
  if (!limpio) return { valor: null };
  if (limpio.startsWith('+')) {
    return E164.test(limpio)
      ? { valor: limpio }
      : { valor: null, error: 'Escribe un número internacional válido, por ejemplo +573001234567.' };
  }
  if (CO_LOCAL.test(limpio)) return { valor: `+57${limpio}` };
  return { valor: null, error: 'Escribe 10 dígitos (ej. 300 123 4567) o un número internacional con +.' };
};

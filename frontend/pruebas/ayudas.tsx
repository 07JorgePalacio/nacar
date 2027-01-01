import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { ProveedorNotas } from '../src/compartido/componentes/Notas.tsx';

/** Muestra un componente con datos y rutas, sin reintentos. */
export const mostrar = (contenido: ReactNode, ruta = '/') =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ProveedorNotas>
        <MemoryRouter initialEntries={[ruta]}>{contenido}</MemoryRouter>
      </ProveedorNotas>
    </QueryClientProvider>,
  );

type Respuesta = { estado?: number; cuerpo: unknown };
/** API falsa. La clave es `MÉTODO /ruta`, sin la consulta. Una ruta no prevista hace fallar la prueba. */
export const simularApi = (rutas: Record<string, Respuesta | ((cuerpo: unknown, url: URL) => Respuesta)>) => {
  const llamadas: { metodo: string; ruta: string; url: URL; cuerpo: unknown; cabeceras: Headers }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (entrada: string, opciones: RequestInit = {}) => {
      const url = new URL(entrada, 'http://local');
      const metodo = opciones.method ?? 'GET';
      const cuerpo: unknown = typeof opciones.body === 'string' ? JSON.parse(opciones.body) : undefined;
      llamadas.push({ metodo, ruta: url.pathname, url, cuerpo, cabeceras: new Headers(opciones.headers) });
      const ruta = rutas[`${metodo} ${url.pathname}`];
      if (!ruta) throw new Error(`Ruta sin simular: ${metodo} ${url.pathname}`);
      const r = typeof ruta === 'function' ? ruta(cuerpo, url) : ruta;
      return new Response(JSON.stringify(r.cuerpo), {
        status: r.estado ?? 200,
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
  return llamadas;
};

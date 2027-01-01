import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { ErrorApi } from './compartido/api.ts';
import { CLAVES } from './compartido/catalogo/hooks.ts';
import { ProveedorNotas } from './compartido/componentes/Notas.tsx';
import './estilos.css';
import { rutas } from './rutas.tsx';

const cache: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    // La sesión venció mientras se usaba el panel: el cascarón lleva a la página de entrada.
    onError: (e) => {
      if (e instanceof ErrorApi && e.codigo === 'SIN_SESION') cache.setQueryData(CLAVES.sesion, null);
    },
  }),
  defaultOptions: {
    // Reintenta solo cortes de red o fallos del servidor. Un 4xx no cambia por insistir.
    queries: { retry: (n, e) => n < 2 && !(e instanceof ErrorApi && e.estado >= 400 && e.estado < 500) },
  },
});

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={cache}>
      <ProveedorNotas>
        <RouterProvider router={rutas} />
      </ProveedorNotas>
    </QueryClientProvider>
  </StrictMode>,
);

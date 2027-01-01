import { Suspense } from 'react';
import { createBrowserRouter, Link, Navigate, Outlet } from 'react-router';
import { Cargando } from './compartido/componentes/Estados.tsx';

const NoEncontrada = () => (
  <main className="mx-auto grid min-h-dvh max-w-md content-center gap-3 p-6 text-center">
    <h1 className="text-2xl font-bold">Esta página no existe</h1>
    <p className="text-tenue">Revisa el enlace o vuelve al inicio.</p>
    <Link to="/agenda" className="text-mar font-semibold underline">
      Ir a la agenda
    </Link>
  </main>
);

/** El portal público y el panel se descargan por separado: la clienta no baja el código del panel. */
export const rutas = createBrowserRouter([
  {
    element: (
      <Suspense fallback={<Cargando />}>
        <Outlet />
      </Suspense>
    ),
    hydrateFallbackElement: <Cargando />,
    children: [
      {
        path: '/r/:slug',
        lazy: async () => ({ Component: (await import('./funciones/portal/PaginaPortal.tsx')).PaginaPortal }),
      },
      // El código del enlace viaja en el fragmento (#), que el navegador no envía al servidor ni a otros sitios.
      {
        path: '/gestion',
        lazy: async () => ({ Component: (await import('./funciones/portal/PaginaGestion.tsx')).PaginaGestion }),
      },
      {
        path: '/entrar',
        lazy: async () => ({ Component: (await import('./funciones/sesion/PaginaEntrar.tsx')).PaginaEntrar }),
      },
      {
        lazy: async () => ({ Component: (await import('./Cascaron.tsx')).Cascaron }),
        children: [
          { path: '/', element: <Navigate to="/agenda" replace /> },
          {
            path: '/agenda',
            lazy: async () => ({ Component: (await import('./funciones/agenda/PaginaAgenda.tsx')).PaginaAgenda }),
          },
          {
            path: '/clientes',
            lazy: async () => ({ Component: (await import('./funciones/clientes/PaginaClientes.tsx')).PaginaClientes }),
          },
          {
            path: '/servicios',
            lazy: async () => ({
              Component: (await import('./funciones/servicios/PaginaServicios.tsx')).PaginaServicios,
            }),
          },
          {
            path: '/equipo',
            lazy: async () => ({ Component: (await import('./funciones/equipo/PaginaEquipo.tsx')).PaginaEquipo }),
          },
          {
            path: '/ajustes',
            lazy: async () => ({ Component: (await import('./funciones/ajustes/PaginaAjustes.tsx')).PaginaAjustes }),
          },
        ],
      },
      { path: '*', element: <NoEncontrada /> },
    ],
  },
]);

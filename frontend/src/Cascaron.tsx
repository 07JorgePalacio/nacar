import { CalendarDays, LogOut, Scissors, Settings, Users, UsersRound } from 'lucide-react';
import { NavLink, Navigate, Outlet } from 'react-router';
import { ROLES } from './compartido/textos.ts';
import { Cargando, Fallo } from './compartido/componentes/Estados.tsx';
import { useCerrarSesion, usePuede, useSesion } from './funciones/sesion/hooks.ts';

/** Marco del panel: menú lateral en escritorio y barra inferior en celular. */
export const Cascaron = () => {
  const sesion = useSesion();
  const salir = useCerrarSesion();
  const configura = usePuede('configurar');
  if (sesion.isPending) return <Cargando />;
  if (sesion.error) return <Fallo error={sesion.error} reintentar={() => void sesion.refetch()} />;
  if (!sesion.data) return <Navigate to="/entrar" replace />;
  const { usuario, empresa, modoPrueba } = sesion.data;
  const menu = [
    { a: '/agenda', texto: 'Agenda', Icono: CalendarDays },
    { a: '/clientes', texto: 'Clientas', Icono: Users },
    ...(configura
      ? [
          { a: '/servicios', texto: 'Servicios', Icono: Scissors },
          { a: '/equipo', texto: 'Equipo', Icono: UsersRound },
          { a: '/ajustes', texto: 'Ajustes', Icono: Settings },
        ]
      : []),
  ];
  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[13.5rem_1fr]">
      <a
        href="#contenido"
        className="bg-papel rounded-pieza sr-only z-50 p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Ir al contenido
      </a>
      <aside className="bg-mar hidden text-white md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:p-4">
        <p className="mb-6 flex items-center gap-2 px-2 text-lg font-bold">
          <img src="/icono.svg" alt="" className="size-8 rounded-lg ring-1 ring-white/25" />
          {empresa.nombre}
        </p>
        <nav aria-label="Principal" className="grid gap-1">
          {menu.map(({ a, texto, Icono }) => (
            <NavLink
              key={a}
              to={a}
              className="rounded-pieza flex min-h-11 items-center gap-3 px-3 font-medium hover:bg-white/10 aria-[current=page]:bg-white aria-[current=page]:text-mar"
            >
              <Icono aria-hidden size={19} />
              {texto}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto grid gap-1 px-3 text-sm">
          <p className="font-semibold">{usuario.nombre}</p>
          <p className="text-white/80">{ROLES[usuario.rol]}</p>
          <button type="button" onClick={() => salir.mutate()} className="flex min-h-11 items-center gap-2 font-medium">
            <LogOut aria-hidden size={17} /> Salir
          </button>
        </div>
      </aside>
      <div className="min-w-0 pb-24 md:pb-0">
        {modoPrueba && (
          <p className="bg-ambar-claro text-ambar px-4 py-1.5 text-center text-sm font-medium">
            Modo de prueba: no se envían mensajes ni se cobra.
          </p>
        )}
        <header className="flex items-center justify-between px-4 pt-3 md:hidden">
          <p className="font-bold">{empresa.nombre}</p>
          <button
            type="button"
            onClick={() => salir.mutate()}
            aria-label="Salir"
            className="grid size-11 place-items-center rounded-full"
          >
            <LogOut aria-hidden size={19} />
          </button>
        </header>
        <main id="contenido" tabIndex={-1} className="p-4 md:p-6">
          <Outlet />
        </main>
      </div>
      <nav
        aria-label="Principal"
        className="border-linea bg-papel fixed inset-x-0 bottom-0 z-30 flex border-t pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {menu.map(({ a, texto, Icono }) => (
          <NavLink
            key={a}
            to={a}
            className="text-tenue aria-[current=page]:text-mar grid min-h-16 flex-1 place-content-center justify-items-center gap-1 text-xs font-semibold aria-[current=page]:bg-mar-claro"
          >
            <Icono aria-hidden size={21} />
            {texto}
          </NavLink>
        ))}
      </nav>
    </div>
  );
};

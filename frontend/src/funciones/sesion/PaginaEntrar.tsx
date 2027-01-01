import { Navigate } from 'react-router';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo } from '../../compartido/componentes/Campo.tsx';
import { Cargando, Fallo } from '../../compartido/componentes/Estados.tsx';
import { useIniciarSesion, useSesion } from './hooks.ts';

export const PaginaEntrar = () => {
  const sesion = useSesion();
  const entrar = useIniciarSesion();
  if (sesion.isPending) return <Cargando />;
  if (sesion.data) return <Navigate to="/agenda" replace />;
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 p-5">
      <header className="grid gap-3">
        <img src="/icono.svg" alt="" className="size-12" />
        <h1 className="text-3xl font-bold tracking-tight">Entra a tu agenda</h1>
      </header>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const datos = new FormData(e.currentTarget);
          entrar.mutate({ correo: String(datos.get('correo')), clave: String(datos.get('clave')) });
        }}
      >
        <Campo etiqueta="Correo" name="correo" type="email" autoComplete="username" required />
        <Campo etiqueta="Clave" name="clave" type="password" autoComplete="current-password" required />
        {entrar.error && <Fallo error={entrar.error} />}
        <Boton type="submit" ocupado={entrar.isPending}>
          Entrar
        </Boton>
      </form>
    </main>
  );
};

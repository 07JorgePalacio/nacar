import type { EditarSede, Sede } from '@nacar/contratos';
import { useQueryClient } from '@tanstack/react-query';
import { CircleAlert } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { ErrorApi, errorDeCampo } from '../../compartido/api.ts';
import { CLAVES } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo, Casilla } from '../../compartido/componentes/Campo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { useEditarSede } from './hooks.ts';

type Props = {
  sede: Sede;
  alCambiarSucio: (sucio: boolean) => void;
};

export const SeccionDatos = ({ sede, alCambiarSucio }: Props) => {
  const [nombre, setNombre] = useState(sede.nombre);
  const [direccion, setDireccion] = useState(sede.direccion);
  const [telefono, setTelefono] = useState(sede.telefono);
  const [activa, setActiva] = useState(sede.activa);
  const [avisoConflicto, setAvisoConflicto] = useState(false);
  const [errorNombre, setErrorNombre] = useState<string | undefined>();

  const cache = useQueryClient();
  const editar = useEditarSede();
  const notificar = useNotas();

  const hayCambios =
    nombre.trim() !== sede.nombre ||
    direccion.trim() !== sede.direccion ||
    telefono.trim() !== sede.telefono ||
    activa !== sede.activa;

  useEffect(() => {
    alCambiarSucio(hayCambios);
  }, [hayCambios, alCambiarSucio]);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      setErrorNombre('Escribe el nombre de la sede.');
      return;
    }
    setErrorNombre(undefined);
    setAvisoConflicto(false);

    const cambios: z.input<typeof EditarSede> = { version: sede.version };
    if (nombreLimpio !== sede.nombre) cambios.nombre = nombreLimpio;
    if (direccion.trim() !== sede.direccion) cambios.direccion = direccion.trim();
    if (telefono.trim() !== sede.telefono) cambios.telefono = telefono.trim();
    if (activa !== sede.activa) cambios.activa = activa;

    if (Object.keys(cambios).length === 1) return;

    try {
      await editar.mutateAsync({ id: sede.id, datos: cambios });
      notificar('Datos de la sede guardados.');
    } catch (err) {
      if (err instanceof ErrorApi && err.codigo === 'CAMBIOS_PENDIENTES') {
        setAvisoConflicto(true);
        void cache.invalidateQueries({ queryKey: CLAVES.sedes });
      }
    }
  };

  return (
    <form
      onSubmit={(e) => void enviar(e)}
      className="border-linea bg-papel grid gap-4 rounded-2xl border p-5"
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta="Nombre de la sede"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={errorNombre ?? errorDeCampo(editar.error, 'nombre')}
          required
        />
        <Campo
          etiqueta="Teléfono"
          type="tel"
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          error={errorDeCampo(editar.error, 'telefono')}
        />
      </div>

      <Campo
        etiqueta="Dirección"
        value={direccion}
        onChange={(e) => setDireccion(e.target.value)}
        error={errorDeCampo(editar.error, 'direccion')}
      />

      <div className="text-tenue flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <p>
          <strong>Enlace:</strong> /r/{sede.slug}
        </p>
        <p>
          <strong>Zona horaria:</strong> {sede.zonaHoraria}
        </p>
      </div>

      <Casilla etiqueta="Sede activa" checked={activa} onChange={(e) => setActiva(e.target.checked)} />

      {avisoConflicto && (
        <div role="alert" className="bg-ambar-claro text-ambar rounded-pieza flex gap-2 p-3 text-sm font-medium">
          <CircleAlert aria-hidden size={18} className="mt-0.5 shrink-0" />
          <span>
            Otra persona cambió los datos de esta sede. Recargamos la versión actual y conservamos lo que escribiste;
            vuelve a guardar si quieres aplicarlo.
          </span>
        </div>
      )}

      {editar.error && !avisoConflicto ? <Fallo error={editar.error} /> : null}

      <div className="flex justify-end">
        <Boton type="submit" disabled={!hayCambios} ocupado={editar.isPending}>
          Guardar datos
        </Boton>
      </div>
    </form>
  );
};

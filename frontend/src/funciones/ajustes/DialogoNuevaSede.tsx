import type { Sede } from '@nacar/contratos';
import { useState, type FormEvent } from 'react';
import { errorDeCampo } from '../../compartido/api.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { useCrearSede } from './hooks.ts';
import { proponerSlug } from './slug.ts';

type Props = {
  alCerrar: () => void;
  alCrear: (sede: Sede) => void;
};

export const DialogoNuevaSede = ({ alCerrar, alCrear }: Props) => {
  const [nombre, setNombre] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEditado, setSlugEditado] = useState(false);
  const [direccion, setDireccion] = useState('');
  const [telefono, setTelefono] = useState('');
  const [zonaHoraria, setZonaHoraria] = useState('America/Bogota');
  const [errores, setErrores] = useState<Record<string, string>>({});

  const crear = useCrearSede();
  const notificar = useNotas();

  const cambiarNombre = (valor: string) => {
    setNombre(valor);
    if (!slugEditado) setSlug(proponerSlug(valor));
  };

  const cambiarSlug = (valor: string) => {
    setSlugEditado(true);
    setSlug(valor);
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!nombre.trim()) errs.nombre = 'Escribe el nombre de la sede.';
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug.trim())) {
      errs.slug = 'Usa solo letras minúsculas, números y guiones (por ejemplo, sede-norte).';
    }
    setErrores(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      const nueva = await crear.mutateAsync({
        nombre: nombre.trim(),
        slug: slug.trim(),
        direccion: direccion.trim(),
        telefono: telefono.trim(),
        zonaHoraria: zonaHoraria.trim() || 'America/Bogota',
      });
      notificar('Sede creada.');
      alCrear(nueva);
      alCerrar();
    } catch {
      // El error de la API se muestra abajo.
    }
  };

  return (
    <Dialogo titulo="Nueva sede" alCerrar={alCerrar}>
      <form onSubmit={(e) => void enviar(e)} className="grid gap-4" noValidate>
        <Campo
          etiqueta="Nombre"
          value={nombre}
          onChange={(e) => cambiarNombre(e.target.value)}
          error={errores.nombre ?? errorDeCampo(crear.error, 'nombre')}
          required
        />
        <Campo
          etiqueta="Enlace público (slug)"
          ayuda={`Tu enlace quedará como /r/${slug || 'tu-sede'}`}
          value={slug}
          onChange={(e) => cambiarSlug(e.target.value)}
          error={errores.slug ?? errorDeCampo(crear.error, 'slug')}
          required
        />
        <Campo
          etiqueta="Dirección"
          value={direccion}
          onChange={(e) => setDireccion(e.target.value)}
          error={errorDeCampo(crear.error, 'direccion')}
        />
        <Campo
          etiqueta="Teléfono"
          type="tel"
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          error={errorDeCampo(crear.error, 'telefono')}
        />
        <Campo
          etiqueta="Zona horaria"
          ayuda="Por defecto America/Bogota."
          value={zonaHoraria}
          onChange={(e) => setZonaHoraria(e.target.value)}
          error={errorDeCampo(crear.error, 'zonaHoraria')}
        />

        {crear.error ? <Fallo error={crear.error} /> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Boton tipo="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" ocupado={crear.isPending}>
            Crear sede
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
};

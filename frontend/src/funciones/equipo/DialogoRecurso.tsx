import type { EditarRecurso, Recurso, TipoRecurso } from '@nacar/contratos';
import { useQueryClient } from '@tanstack/react-query';
import { CircleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { ErrorApi, errorDeCampo } from '../../compartido/api.ts';
import { CLAVES } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo, Casilla, Seleccion } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { useCrearRecurso, useEditarRecurso } from './hooks.ts';

const COLORES_SUGERIDOS = ['#8a5a6b', '#123b3a', '#a8402f', '#7a4b00', '#4a3a8c', '#2f5d73', '#1f6b41', '#9a2a55'];

const citasBloqueantes = (error: unknown): number | null => {
  if (!(error instanceof ErrorApi) || error.codigo !== 'REGLA_NEGOCIO') return null;
  const detalle = error.cuerpo.detalle;
  if (!detalle || typeof detalle !== 'object' || !('citas' in detalle)) return null;
  const citas = (detalle as { citas: unknown }).citas;
  if (typeof citas === 'number' && Number.isFinite(citas)) return citas;
  if (Array.isArray(citas)) return citas.length;
  return null;
};

type Props = {
  sedeId: string;
  recurso?: Recurso;
  alCerrar: () => void;
};

export const DialogoRecurso = ({ sedeId, recurso, alCerrar }: Props) => {
  const esEdicion = recurso !== undefined;
  const [tipo, setTipo] = useState<TipoRecurso>(recurso?.tipo ?? 'profesional');
  const [nombre, setNombre] = useState(recurso?.nombre ?? '');
  const [color, setColor] = useState(recurso?.color ?? '#8a5a6b');
  const [enLinea, setEnLinea] = useState(recurso?.enLinea ?? true);
  const [activo, setActivo] = useState(recurso?.activo ?? true);
  const [avisoConflicto, setAvisoConflicto] = useState(false);
  const [errorNombre, setErrorNombre] = useState<string | undefined>();

  const cache = useQueryClient();
  const notificar = useNotas();
  const crear = useCrearRecurso();
  const editar = useEditarRecurso();
  const mutacion = esEdicion ? editar : crear;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const limpio = nombre.trim();
    if (!limpio) {
      setErrorNombre('Escribe un nombre.');
      return;
    }
    setErrorNombre(undefined);
    setAvisoConflicto(false);

    try {
      if (!esEdicion) {
        await crear.mutateAsync({ sedeId, tipo, nombre: limpio, color, enLinea });
        notificar('Recurso creado.');
        alCerrar();
        return;
      }

      const cambios: z.input<typeof EditarRecurso> = { version: recurso.version };
      if (limpio !== recurso.nombre) cambios.nombre = limpio;
      if (color.toLowerCase() !== recurso.color.toLowerCase()) cambios.color = color;
      if (enLinea !== recurso.enLinea) cambios.enLinea = enLinea;
      if (activo !== recurso.activo) cambios.activo = activo;

      if (Object.keys(cambios).length === 1) {
        alCerrar();
        return;
      }

      await editar.mutateAsync({ id: recurso.id, datos: cambios });
      notificar('Recurso actualizado.');
      alCerrar();
    } catch (err) {
      if (err instanceof ErrorApi && err.codigo === 'CAMBIOS_PENDIENTES') {
        setAvisoConflicto(true);
        void cache.invalidateQueries({ queryKey: CLAVES.recursos });
      }
    }
  };

  const numCitas = citasBloqueantes(mutacion.error);

  return (
    <Dialogo titulo={esEdicion ? `Editar ${recurso.nombre}` : 'Nuevo recurso'} alCerrar={alCerrar}>
      <form onSubmit={(e) => void enviar(e)} className="grid gap-4" noValidate>
        {!esEdicion && (
          <Seleccion
            etiqueta="Tipo"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoRecurso)}
            error={errorDeCampo(mutacion.error, 'tipo')}
          >
            <option value="profesional">Profesional</option>
            <option value="cabina">Cabina</option>
            <option value="equipo">Equipo</option>
          </Seleccion>
        )}

        <Campo
          etiqueta="Nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={errorNombre ?? errorDeCampo(mutacion.error, 'nombre')}
          required
        />

        <div className="grid gap-2">
          <label htmlFor="color-recurso" className="text-sm font-semibold">
            Color en la agenda
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="color-recurso"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="border-linea h-11 w-14 cursor-pointer rounded-lg border bg-transparent p-1"
            />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Colores sugeridos">
              {COLORES_SUGERIDOS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Elegir color ${c}`}
                  aria-pressed={color.toLowerCase() === c}
                  className="grid size-11 place-items-center rounded-full"
                >
                  <span
                    className={`size-6 rounded-full ${color.toLowerCase() === c ? 'ring-tinta ring-2 ring-offset-2' : ''}`}
                    style={{ backgroundColor: c }}
                  />
                </button>
              ))}
            </div>
          </div>
          {errorDeCampo(mutacion.error, 'color') && (
            <p className="text-coral text-sm font-medium">{errorDeCampo(mutacion.error, 'color')}</p>
          )}
        </div>

        <Casilla
          etiqueta="Aparece en reservas en línea"
          checked={enLinea}
          onChange={(e) => setEnLinea(e.target.checked)}
        />

        {esEdicion && (
          <Casilla etiqueta="Recurso activo" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
        )}

        {avisoConflicto && (
          <div role="alert" className="bg-ambar-claro text-ambar rounded-pieza flex gap-2 p-3 text-sm font-medium">
            <CircleAlert aria-hidden size={18} className="mt-0.5 shrink-0" />
            <span>
              Otra persona cambió este recurso. Recargamos los datos actuales y conservamos lo que escribiste; vuelve a
              guardar si quieres aplicarlo.
            </span>
          </div>
        )}

        {numCitas !== null ? (
          <div role="alert" className="bg-coral-claro text-coral rounded-pieza flex gap-2 p-3 text-sm font-medium">
            <CircleAlert aria-hidden size={18} className="mt-0.5 shrink-0" />
            <span>
              No se puede desactivar todavía: hay {numCitas} {numCitas === 1 ? 'cita futura' : 'citas futuras'} que
              debes mover o cancelar antes.
            </span>
          </div>
        ) : (
          mutacion.error && !avisoConflicto && <Fallo error={mutacion.error} />
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Boton tipo="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" ocupado={mutacion.isPending}>
            {esEdicion ? 'Guardar cambios' : 'Crear recurso'}
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
};

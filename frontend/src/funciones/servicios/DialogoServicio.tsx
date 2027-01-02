import type { Anticipo, EditarServicio, Fase, Nicho, Servicio } from '@nacar/contratos';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { ErrorApi, errorDeCampo } from '../../compartido/api.ts';
import { useRecursos } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { AreaTexto, Campo, Casilla, Seleccion } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { textoDuracion } from '../../compartido/fechas.ts';
import { NICHOS } from '../../compartido/textos.ts';
import { CampoPesos } from './CampoPesos.tsx';
import { useCrearServicio, useEditarServicio } from './hooks.ts';
import { traerServicio } from './servicio.ts';

const ORDEN_NICHOS: Nicho[] = ['cejas', 'pestanas', 'unas', 'labios', 'otro'];

type FaseEditable = {
  clave: number;
  nombre: string;
  minutos: string;
  ocupaProfesional: boolean;
  tipoRecurso: 'cabina' | 'equipo' | null;
};

let contadorFase = 1;
const nuevaFase = (base?: Partial<Fase>): FaseEditable => ({
  clave: contadorFase++,
  nombre: base?.nombre ?? '',
  minutos: String(base?.minutos ?? 30),
  ocupaProfesional: base?.ocupaProfesional ?? true,
  tipoRecurso: base?.tipoRecurso ?? null,
});

const anticipoIgual = (a: Anticipo, b: Anticipo): boolean => {
  if (a.tipo !== b.tipo) return false;
  if (a.tipo === 'fijo' && b.tipo === 'fijo') return a.valorCop === b.valorCop;
  if (a.tipo === 'porcentaje' && b.tipo === 'porcentaje') return a.porcentaje === b.porcentaje;
  return true;
};

const fasesIguales = (a: Fase[], b: Fase[]): boolean =>
  a.length === b.length &&
  a.every(
    (f, i) =>
      f.nombre === b[i]!.nombre &&
      f.minutos === b[i]!.minutos &&
      f.ocupaProfesional === b[i]!.ocupaProfesional &&
      f.tipoRecurso === b[i]!.tipoRecurso,
  );

type Props = {
  servicio?: Servicio;
  alGuardar: (servicio: Servicio) => void;
  alCerrar: () => void;
};

/** Crea o edita un servicio con sus tiempos, fases, anticipo y recursos físicos. */
export const DialogoServicio = ({ servicio, alGuardar, alCerrar }: Props) => {
  const [base, setBase] = useState(servicio);
  const [nicho, setNicho] = useState<Nicho>(servicio?.nicho ?? 'cejas');
  const [nombre, setNombre] = useState(servicio?.nombre ?? '');
  const [descripcion, setDescripcion] = useState(servicio?.descripcion ?? '');
  const [precioCop, setPrecioCop] = useState<number | null>(servicio?.precioCop ?? 0);
  const [tipoAnticipo, setTipoAnticipo] = useState<Anticipo['tipo']>(servicio?.anticipo.tipo ?? 'ninguno');
  const [anticipoFijo, setAnticipoFijo] = useState<number | null>(
    servicio?.anticipo.tipo === 'fijo' ? servicio.anticipo.valorCop : null,
  );
  const [anticipoPorcentaje, setAnticipoPorcentaje] = useState(
    servicio?.anticipo.tipo === 'porcentaje' ? String(servicio.anticipo.porcentaje) : '30',
  );
  const [margenAntesMin, setMargenAntesMin] = useState(String(servicio?.margenAntesMin ?? 0));
  const [margenDespuesMin, setMargenDespuesMin] = useState(String(servicio?.margenDespuesMin ?? 0));
  const [enLinea, setEnLinea] = useState(servicio?.enLinea ?? true);
  const [fases, setFases] = useState<FaseEditable[]>(() =>
    servicio?.fases.length ? servicio.fases.map((f) => nuevaFase(f)) : [nuevaFase({ nombre: 'Atención', minutos: 60 })],
  );
  const [errorFasesLocal, setErrorFasesLocal] = useState<string>();
  const [errorAnticipoLocal, setErrorAnticipoLocal] = useState<string>();
  const [avisoCambio, setAvisoCambio] = useState(false);

  const recursos = useRecursos();
  const crear = useCrearServicio();
  const editar = useEditarServicio();
  const notificar = useNotas();

  const mutacion = base ? editar : crear;
  const errorApi = mutacion.error;
  const esCambioPendiente = errorApi instanceof ErrorApi && errorApi.codigo === 'CAMBIOS_PENDIENTES';

  const cabinas = (recursos.data ?? []).filter((r) => r.activo && r.tipo === 'cabina').map((r) => r.nombre);
  const equipos = (recursos.data ?? []).filter((r) => r.activo && r.tipo === 'equipo').map((r) => r.nombre);

  const duracionTotal = fases.reduce((acc, f) => {
    const m = Number(f.minutos);
    return acc + (Number.isFinite(m) && m > 0 ? m : 0);
  }, 0);

  const actualizarFase = (clave: number, parche: Partial<FaseEditable>) => {
    setFases((lista) => lista.map((f) => (f.clave === clave ? { ...f, ...parche } : f)));
    setErrorFasesLocal(undefined);
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setErrorFasesLocal(undefined);
    setErrorAnticipoLocal(undefined);
    setAvisoCambio(false);

    const fasesLimpias: Fase[] = fases.map((f) => ({
      nombre: f.nombre.trim(),
      minutos: Number(f.minutos),
      ocupaProfesional: f.ocupaProfesional,
      tipoRecurso: f.tipoRecurso,
    }));

    if (fasesLimpias.some((f) => !f.nombre || !Number.isInteger(f.minutos) || f.minutos < 5 || f.minutos > 600)) {
      setErrorFasesLocal('Cada fase necesita un nombre y una duración entre 5 y 600 minutos.');
      return;
    }
    if (!fasesLimpias.some((f) => f.ocupaProfesional)) {
      setErrorFasesLocal('Al menos una fase debe ocupar a la profesional.');
      return;
    }

    let anticipo: Anticipo = { tipo: 'ninguno' };
    if (tipoAnticipo === 'fijo') {
      if (!anticipoFijo || anticipoFijo < 1) {
        setErrorAnticipoLocal('Escribe un valor mayor a $0.');
        return;
      }
      anticipo = { tipo: 'fijo', valorCop: anticipoFijo };
    } else if (tipoAnticipo === 'porcentaje') {
      const pct = Number(anticipoPorcentaje);
      if (!Number.isInteger(pct) || pct < 1 || pct > 100) {
        setErrorAnticipoLocal('Escribe un porcentaje entero entre 1 y 100.');
        return;
      }
      anticipo = { tipo: 'porcentaje', porcentaje: pct };
    }

    const nombreLimpio = nombre.trim();
    const descripcionLimpia = descripcion.trim();
    const precioFinal = precioCop ?? 0;
    const antesFinal = Math.max(0, Math.min(120, Math.trunc(Number(margenAntesMin) || 0)));
    const despuesFinal = Math.max(0, Math.min(120, Math.trunc(Number(margenDespuesMin) || 0)));

    try {
      if (!base) {
        const creado = await crear.mutateAsync({
          nicho,
          nombre: nombreLimpio,
          descripcion: descripcionLimpia,
          precioCop: precioFinal,
          anticipo,
          margenAntesMin: antesFinal,
          margenDespuesMin: despuesFinal,
          enLinea,
          fases: fasesLimpias,
        });
        notificar('Servicio creado');
        alGuardar(creado);
        return;
      }

      const cambios: z.input<typeof EditarServicio> = { version: base.version };
      if (nicho !== base.nicho) cambios.nicho = nicho;
      if (nombreLimpio !== base.nombre) cambios.nombre = nombreLimpio;
      if (descripcionLimpia !== base.descripcion) cambios.descripcion = descripcionLimpia;
      if (precioFinal !== base.precioCop) cambios.precioCop = precioFinal;
      if (!anticipoIgual(anticipo, base.anticipo)) cambios.anticipo = anticipo;
      if (antesFinal !== base.margenAntesMin) cambios.margenAntesMin = antesFinal;
      if (despuesFinal !== base.margenDespuesMin) cambios.margenDespuesMin = despuesFinal;
      if (enLinea !== base.enLinea) cambios.enLinea = enLinea;
      if (!fasesIguales(fasesLimpias, base.fases)) cambios.fases = fasesLimpias;

      if (Object.keys(cambios).length === 1) {
        alCerrar();
        return;
      }

      const actualizado = await editar.mutateAsync({ id: base.id, datos: cambios });
      notificar('Servicio actualizado');
      alGuardar(actualizado);
    } catch (error) {
      if (base && error instanceof ErrorApi && error.codigo === 'CAMBIOS_PENDIENTES') {
        setAvisoCambio(true);
        try {
          setBase(await traerServicio(base.id));
        } catch {
          // Conservamos lo escrito y el aviso visible si falla la recarga.
        }
      }
    }
  };

  return (
    <Dialogo titulo={base ? 'Editar servicio' : 'Nuevo servicio'} alCerrar={alCerrar}>
      <form className="grid gap-5" onSubmit={(e) => void guardar(e)}>
        {avisoCambio && (
          <p role="alert" className="bg-ambar-claro text-ambar rounded-pieza p-3 text-sm font-medium">
            Otra persona cambió este servicio. Ya cargamos la última versión; revisa tus cambios y guarda de nuevo.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Seleccion
            etiqueta="Categoría"
            value={nicho}
            onChange={(e) => setNicho(e.target.value as Nicho)}
            error={errorDeCampo(errorApi, 'nicho')}
          >
            {ORDEN_NICHOS.map((n) => (
              <option key={n} value={n}>
                {NICHOS[n].nombre}
              </option>
            ))}
          </Seleccion>

          <Campo
            etiqueta="Nombre del servicio"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required
            maxLength={120}
            error={errorDeCampo(errorApi, 'nombre')}
          />
        </div>

        <AreaTexto
          etiqueta="Descripción"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          maxLength={2000}
          error={errorDeCampo(errorApi, 'descripcion')}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <CampoPesos
            etiqueta="Precio (COP)"
            valor={precioCop}
            alCambiar={setPrecioCop}
            required
            error={errorDeCampo(errorApi, 'precioCop')}
          />

          <Seleccion
            etiqueta="Anticipo"
            value={tipoAnticipo}
            onChange={(e) => {
              setTipoAnticipo(e.target.value as Anticipo['tipo']);
              setErrorAnticipoLocal(undefined);
            }}
          >
            <option value="ninguno">Sin anticipo</option>
            <option value="fijo">Valor fijo en pesos</option>
            <option value="porcentaje">Porcentaje del precio</option>
          </Seleccion>
        </div>

        {tipoAnticipo === 'fijo' && (
          <CampoPesos
            etiqueta="Valor del anticipo (COP)"
            valor={anticipoFijo}
            alCambiar={(v) => {
              setAnticipoFijo(v);
              setErrorAnticipoLocal(undefined);
            }}
            required
            error={errorAnticipoLocal ?? errorDeCampo(errorApi, 'anticipo.valorCop')}
          />
        )}

        {tipoAnticipo === 'porcentaje' && (
          <Campo
            etiqueta="Porcentaje de anticipo (%)"
            type="number"
            min={1}
            max={100}
            step={1}
            value={anticipoPorcentaje}
            onChange={(e) => {
              setAnticipoPorcentaje(e.target.value);
              setErrorAnticipoLocal(undefined);
            }}
            required
            error={errorAnticipoLocal ?? errorDeCampo(errorApi, 'anticipo.porcentaje')}
          />
        )}

        <fieldset className="border-linea rounded-pieza grid gap-3 border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <legend className="px-1 text-sm font-bold">Fases y tiempos</legend>
            <p className="bg-mar-claro text-mar rounded-full px-3 py-1 text-xs font-semibold" aria-live="polite">
              Duración total: {textoDuracion(duracionTotal)}
            </p>
          </div>
          <p className="text-tenue text-sm">
            Divide el servicio si tiene tiempos de espera donde la profesional puede atender a otra clienta.
          </p>

          <div className="grid gap-3">
            {fases.map((fase, indice) => (
              <div key={fase.clave} className="bg-fondo border-linea rounded-pieza grid gap-3 border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">Fase {indice + 1}</span>
                  {fases.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setFases((lista) => lista.filter((f) => f.clave !== fase.clave))}
                      aria-label={`Quitar fase ${indice + 1}`}
                      className="text-coral hover:bg-coral-claro inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium"
                    >
                      <Trash2 aria-hidden size={16} />
                      Quitar
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-[1fr_7.5rem]">
                  <Campo
                    etiqueta={`Nombre de la fase ${indice + 1}`}
                    value={fase.nombre}
                    onChange={(e) => actualizarFase(fase.clave, { nombre: e.target.value })}
                    placeholder={indice === 0 ? 'Ej. Aplicación' : 'Ej. Tiempo de pose'}
                    required
                    maxLength={60}
                  />
                  <Campo
                    etiqueta={`Minutos fase ${indice + 1}`}
                    type="number"
                    min={5}
                    max={600}
                    step={5}
                    value={fase.minutos}
                    onChange={(e) => actualizarFase(fase.clave, { minutos: e.target.value })}
                    required
                  />
                </div>

                <Casilla
                  etiqueta="Tiempo de espera: la profesional queda libre"
                  checked={!fase.ocupaProfesional}
                  onChange={(e) => actualizarFase(fase.clave, { ocupaProfesional: !e.target.checked })}
                />

                <Seleccion
                  etiqueta={`Recurso físico fase ${indice + 1}`}
                  value={fase.tipoRecurso ?? ''}
                  onChange={(e) =>
                    actualizarFase(fase.clave, {
                      tipoRecurso: e.target.value ? (e.target.value as 'cabina' | 'equipo') : null,
                    })
                  }
                >
                  <option value="">Ninguno</option>
                  <option value="cabina">{cabinas.length ? `Cabina (${cabinas.join(', ')})` : 'Cabina'}</option>
                  <option value="equipo">{equipos.length ? `Equipo (${equipos.join(', ')})` : 'Equipo'}</option>
                </Seleccion>
              </div>
            ))}
          </div>

          {(errorFasesLocal || errorDeCampo(errorApi, 'fases')) && (
            <p role="alert" className="text-coral text-sm font-medium">
              {errorFasesLocal ?? errorDeCampo(errorApi, 'fases')}
            </p>
          )}

          {fases.length < 10 && (
            <div>
              <Boton tipo="secundario" onClick={() => setFases((lista) => [...lista, nuevaFase()])}>
                <Plus aria-hidden size={17} />
                Agregar fase
              </Boton>
            </div>
          )}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="Margen antes (min)"
            type="number"
            min={0}
            max={120}
            value={margenAntesMin}
            onChange={(e) => setMargenAntesMin(e.target.value)}
            ayuda="Preparación antes de recibir a la clienta."
            error={errorDeCampo(errorApi, 'margenAntesMin')}
          />
          <Campo
            etiqueta="Margen después (min)"
            type="number"
            min={0}
            max={120}
            value={margenDespuesMin}
            onChange={(e) => setMargenDespuesMin(e.target.value)}
            ayuda="Limpieza o arreglo al terminar."
            error={errorDeCampo(errorApi, 'margenDespuesMin')}
          />
        </div>

        <Casilla
          etiqueta="Publicado para reserva en línea"
          checked={enLinea}
          onChange={(e) => setEnLinea(e.target.checked)}
        />

        {errorApi && !esCambioPendiente && <Fallo error={errorApi} />}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Boton tipo="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" ocupado={mutacion.isPending}>
            {base ? 'Guardar cambios' : 'Crear servicio'}
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
};

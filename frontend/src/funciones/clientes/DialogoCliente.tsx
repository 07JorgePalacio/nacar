import type { Cliente, EditarCliente } from '@nacar/contratos';
import { useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { ErrorApi, errorDeCampo } from '../../compartido/api.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { AreaTexto, Campo, Casilla } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { aCelularE164, formatearCelular } from './celular.ts';
import { useCrearCliente, useEditarCliente } from './hooks.ts';
import { traerCliente } from './servicio.ts';

export type PropsDialogoCliente = {
  /** Sin clienta, crea una nueva. */
  cliente?: Cliente;
  /** Recibe la clienta guardada. Quien abre el diálogo lo cierra. */
  alGuardar: (cliente: Cliente) => void;
  alCerrar: () => void;
};

/** Crea o edita una clienta. */
export const DialogoCliente = ({ cliente, alGuardar, alCerrar }: PropsDialogoCliente) => {
  const [base, setBase] = useState(cliente);
  const [nombre, setNombre] = useState(cliente?.nombre ?? '');
  const [apellido, setApellido] = useState(cliente?.apellido ?? '');
  const [celular, setCelular] = useState(formatearCelular(cliente?.celular ?? null));
  const [correo, setCorreo] = useState(cliente?.correo ?? '');
  const [notas, setNotas] = useState(cliente?.notas ?? '');
  const [aceptaWhatsapp, setAceptaWhatsapp] = useState(cliente?.aceptaWhatsapp ?? false);
  const [aceptaCorreo, setAceptaCorreo] = useState(cliente?.aceptaCorreo ?? false);
  const [activo, setActivo] = useState(cliente?.activo ?? true);
  const [errorCelularLocal, setErrorCelularLocal] = useState<string>();
  const [avisoCambio, setAvisoCambio] = useState(false);

  const crear = useCrearCliente();
  const editar = useEditarCliente();
  const notificar = useNotas();

  const mutacion = base ? editar : crear;
  const errorApi = mutacion.error;
  const esYaExiste = errorApi instanceof ErrorApi && errorApi.codigo === 'YA_EXISTE';
  const esCambioPendiente = errorApi instanceof ErrorApi && errorApi.codigo === 'CAMBIOS_PENDIENTES';

  const tieneCelular = celular.trim().length > 0;
  const tieneCorreo = correo.trim().length > 0;

  const errorCelular =
    errorCelularLocal ?? (esYaExiste ? 'Ya hay una clienta con ese celular.' : errorDeCampo(errorApi, 'celular'));

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setErrorCelularLocal(undefined);
    setAvisoCambio(false);

    const parsed = aCelularE164(celular);
    if (parsed.error) {
      setErrorCelularLocal(parsed.error);
      return;
    }

    const nombreLimpio = nombre.trim();
    const apellidoLimpio = apellido.trim();
    const celularFinal = parsed.valor;
    const correoFinal = correo.trim().toLowerCase() || null;
    const notasLimpias = notas.trim();
    const whatsappFinal = celularFinal ? aceptaWhatsapp : false;
    const correoPermisoFinal = correoFinal ? aceptaCorreo : false;

    try {
      if (!base) {
        const creada = await crear.mutateAsync({
          nombre: nombreLimpio,
          apellido: apellidoLimpio,
          celular: celularFinal,
          correo: correoFinal,
          notas: notasLimpias,
          aceptaWhatsapp: whatsappFinal,
          aceptaCorreo: correoPermisoFinal,
        });
        notificar('Clienta creada');
        alGuardar(creada);
        return;
      }

      const cambios: z.input<typeof EditarCliente> = { version: base.version };
      if (nombreLimpio !== base.nombre) cambios.nombre = nombreLimpio;
      if (apellidoLimpio !== base.apellido) cambios.apellido = apellidoLimpio;
      if (celularFinal !== base.celular) cambios.celular = celularFinal;
      if (correoFinal !== base.correo) cambios.correo = correoFinal;
      if (notasLimpias !== base.notas) cambios.notas = notasLimpias;
      if (whatsappFinal !== base.aceptaWhatsapp) cambios.aceptaWhatsapp = whatsappFinal;
      if (correoPermisoFinal !== base.aceptaCorreo) cambios.aceptaCorreo = correoPermisoFinal;
      if (activo !== base.activo) cambios.activo = activo;

      if (Object.keys(cambios).length === 1) {
        alCerrar();
        return;
      }

      const actualizada = await editar.mutateAsync({ id: base.id, datos: cambios });
      notificar('Clienta actualizada');
      alGuardar(actualizada);
    } catch (error) {
      if (base && error instanceof ErrorApi && error.codigo === 'CAMBIOS_PENDIENTES') {
        setAvisoCambio(true);
        try {
          setBase(await traerCliente(base.id));
        } catch {
          // Si falla la recarga, conservamos lo escrito y el aviso visible.
        }
      }
    }
  };

  const mostrarFalloGeneral = Boolean(errorApi) && !esYaExiste && !esCambioPendiente;

  return (
    <Dialogo titulo={base ? 'Editar clienta' : 'Nueva clienta'} alCerrar={alCerrar}>
      <form className="grid gap-4" onSubmit={(e) => void guardar(e)}>
        {avisoCambio && (
          <p role="alert" className="bg-ambar-claro text-ambar rounded-pieza p-3 text-sm font-medium">
            Otra persona cambió los datos de esta clienta. Ya cargamos la última versión; revisa tus cambios y guarda de
            nuevo.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="Nombre"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required
            maxLength={120}
            error={errorDeCampo(errorApi, 'nombre')}
          />
          <Campo
            etiqueta="Apellido"
            value={apellido}
            onChange={(e) => setApellido(e.target.value)}
            maxLength={120}
            error={errorDeCampo(errorApi, 'apellido')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="Celular"
            type="tel"
            inputMode="tel"
            placeholder="300 123 4567"
            ayuda="En Colombia sin +57, o con + para otro país."
            value={celular}
            onChange={(e) => {
              setCelular(e.target.value);
              setErrorCelularLocal(undefined);
            }}
            error={errorCelular}
          />
          <Campo
            etiqueta="Correo"
            type="email"
            placeholder="clienta@example.com"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            maxLength={200}
            error={errorDeCampo(errorApi, 'correo')}
          />
        </div>

        {(tieneCelular || tieneCorreo) && (
          <fieldset className="border-linea rounded-pieza grid gap-1 border p-3">
            <legend className="px-1 text-sm font-semibold">Permisos para avisos</legend>
            {tieneCelular && (
              <Casilla
                etiqueta="Acepta avisos por WhatsApp"
                checked={aceptaWhatsapp}
                onChange={(e) => setAceptaWhatsapp(e.target.checked)}
              />
            )}
            {tieneCorreo && (
              <Casilla
                etiqueta="Acepta avisos por correo"
                checked={aceptaCorreo}
                onChange={(e) => setAceptaCorreo(e.target.checked)}
              />
            )}
          </fieldset>
        )}

        <AreaTexto
          etiqueta="Notas"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          maxLength={2000}
          error={errorDeCampo(errorApi, 'notas')}
        />

        {base && <Casilla etiqueta="Clienta activa" checked={activo} onChange={(e) => setActivo(e.target.checked)} />}

        {mostrarFalloGeneral && <Fallo error={errorApi} />}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Boton tipo="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" ocupado={mutacion.isPending}>
            {base ? 'Guardar cambios' : 'Crear clienta'}
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
};

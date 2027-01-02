import type { NegocioPublico } from '@nacar/contratos';
import { CircleAlert } from 'lucide-react';
import { useState, type RefObject } from 'react';
import { errorDeCampo } from '../../compartido/api.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo, Casilla } from '../../compartido/componentes/Campo.tsx';
import { Fallo } from '../../compartido/componentes/Estados.tsx';
import { esCorreoValido, normalizarCelular, type DatosCliente } from './estadoReserva.ts';

type Props = {
  negocio: NegocioPublico;
  datos: DatosCliente;
  avisoPolitica: string | null;
  errorApi: unknown;
  enviando: boolean;
  tituloRef: RefObject<HTMLHeadingElement | null>;
  alCambiarDatos: (parcial: Partial<DatosCliente>) => void;
  alVolver: () => void;
  alEnviar: () => void;
};

type ErroresLocales = {
  nombre?: string;
  celular?: string;
  correo?: string;
  aceptaPolitica?: string;
  aceptaDatos?: string;
};

export const PasoDatos = ({
  negocio,
  datos,
  avisoPolitica,
  errorApi,
  enviando,
  tituloRef,
  alCambiarDatos,
  alVolver,
  alEnviar,
}: Props) => {
  const [errores, setErrores] = useState<ErroresLocales>({});
  const tieneCorreo = datos.correo.trim().length > 0;

  const validarYEnviar = () => {
    const siguientes: ErroresLocales = {};
    if (!datos.nombre.trim()) siguientes.nombre = 'Escribe tu nombre.';
    if (!normalizarCelular(datos.celular)) {
      siguientes.celular = 'Escribe un celular de Colombia (10 dígitos) o internacional con +.';
    }
    if (!esCorreoValido(datos.correo)) siguientes.correo = 'Escribe un correo válido.';
    if (!datos.aceptaPolitica) siguientes.aceptaPolitica = 'Debes aceptar la política de reserva.';
    if (!datos.aceptaDatos) siguientes.aceptaDatos = 'Debes autorizar el tratamiento de datos.';

    setErrores(siguientes);
    if (Object.keys(siguientes).length === 0) alEnviar();
  };

  return (
    <section className="grid gap-5">
      <h2 ref={tituloRef} tabIndex={-1} className="text-xl font-bold outline-none">
        Tus datos
      </h2>

      {avisoPolitica && (
        <div role="alert" className="bg-ambar-claro text-ambar rounded-pieza flex items-start gap-2.5 p-3 font-medium">
          <CircleAlert aria-hidden size={20} className="mt-0.5 shrink-0" />
          <span>{avisoPolitica}</span>
        </div>
      )}

      <form
        noValidate
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          validarYEnviar();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="Nombre"
            name="nombre"
            autoComplete="given-name"
            required
            value={datos.nombre}
            onChange={(e) => alCambiarDatos({ nombre: e.target.value })}
            error={errores.nombre ?? errorDeCampo(errorApi, 'cliente.nombre')}
          />
          <Campo
            etiqueta="Apellido"
            name="apellido"
            autoComplete="family-name"
            value={datos.apellido}
            onChange={(e) => alCambiarDatos({ apellido: e.target.value })}
            error={errorDeCampo(errorApi, 'cliente.apellido')}
          />
        </div>

        <Campo
          etiqueta="Celular"
          name="celular"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="300 123 4567"
          ayuda="Formato de Colombia o con + para otro país."
          required
          value={datos.celular}
          onChange={(e) => alCambiarDatos({ celular: e.target.value })}
          error={errores.celular ?? errorDeCampo(errorApi, 'cliente.celular')}
        />

        <Campo
          etiqueta="Correo (opcional)"
          name="correo"
          type="email"
          autoComplete="email"
          value={datos.correo}
          onChange={(e) => alCambiarDatos({ correo: e.target.value })}
          error={errores.correo ?? errorDeCampo(errorApi, 'cliente.correo')}
        />

        <section aria-label="Política de reserva" className="border-linea bg-papel rounded-pieza grid gap-2 border p-4">
          <h3 className="text-sm font-bold">Política de reserva</h3>
          <p className="text-tenue max-h-44 overflow-y-auto text-sm whitespace-pre-line">
            {negocio.sede.textoPolitica}
          </p>
        </section>

        <div className="grid gap-1">
          <Casilla
            etiqueta="Acepto la política de reserva"
            checked={datos.aceptaPolitica}
            onChange={(e) => alCambiarDatos({ aceptaPolitica: e.target.checked })}
          />
          {errores.aceptaPolitica && <p className="text-coral text-sm font-medium">{errores.aceptaPolitica}</p>}

          <Casilla
            etiqueta="Autorizo el tratamiento de mis datos personales"
            checked={datos.aceptaDatos}
            onChange={(e) => alCambiarDatos({ aceptaDatos: e.target.checked })}
          />
          {errores.aceptaDatos && <p className="text-coral text-sm font-medium">{errores.aceptaDatos}</p>}

          <Casilla
            etiqueta="Quiero recibir avisos de mi reserva por WhatsApp (opcional)"
            checked={datos.aceptaWhatsapp}
            onChange={(e) => alCambiarDatos({ aceptaWhatsapp: e.target.checked })}
          />

          {tieneCorreo && (
            <Casilla
              etiqueta="Quiero recibir avisos de mi reserva por correo (opcional)"
              checked={datos.aceptaCorreo}
              onChange={(e) => alCambiarDatos({ aceptaCorreo: e.target.checked })}
            />
          )}
        </div>

        {errorApi !== null && errorApi !== undefined && <Fallo error={errorApi} />}

        <div className="flex items-center justify-between gap-3 pt-1">
          <Boton tipo="secundario" onClick={alVolver}>
            Volver
          </Boton>
          <Boton type="submit" ocupado={enviando}>
            Reservar
          </Boton>
        </div>
      </form>
    </section>
  );
};

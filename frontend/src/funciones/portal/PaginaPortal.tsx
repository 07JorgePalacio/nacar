import { MapPin } from 'lucide-react';
import { useEffect, useReducer, useRef } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ErrorApi } from '../../compartido/api.ts';
import { Cargando, Fallo } from '../../compartido/componentes/Estados.tsx';
import {
  construirCuerpoReserva,
  estadoInicialReserva,
  obtenerClaveIdempotencia,
  profesionalesParaServicios,
  reducirReserva,
  requierePasoProfesional,
  pasoPermitido,
  type PasoPortal,
} from './estadoReserva.ts';
import { useInvalidarHuecosPublicos, useNegocioPublico, useReservarEnLinea } from './hooks.ts';
import { PasoConfirmacion } from './PasoConfirmacion.tsx';
import { PasoDatos } from './PasoDatos.tsx';
import { PasoFechaHora } from './PasoFechaHora.tsx';
import { PasoProfesional } from './PasoProfesional.tsx';
import { PasoServicios } from './PasoServicios.tsx';
import { ResumenReserva } from './ResumenReserva.tsx';

const leerPasoDeEstado = (valor: unknown): PasoPortal => {
  if (typeof valor === 'object' && valor !== null && 'paso' in valor) {
    const paso = (valor as { paso: unknown }).paso;
    if (paso === 1 || paso === 2 || paso === 3 || paso === 4 || paso === 'confirmacion') return paso;
  }
  return 1;
};

export const PaginaPortal = () => {
  const { slug = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const negocioConsulta = useNegocioPublico(slug);
  const reservar = useReservarEnLinea(slug);
  const invalidarHuecos = useInvalidarHuecosPublicos(slug);
  const [estado, despachar] = useReducer(reducirReserva, undefined, estadoInicialReserva);

  const pasoHistorial = leerPasoDeEstado(location.state);
  const pasoActual: PasoPortal = estado.confirmada ? 'confirmacion' : pasoPermitido(pasoHistorial, estado);

  const tituloRef = useRef<HTMLHeadingElement | null>(null);
  const pasoAnteriorRef = useRef<PasoPortal>(pasoActual);

  useEffect(() => {
    if (pasoAnteriorRef.current !== pasoActual) {
      pasoAnteriorRef.current = pasoActual;
      tituloRef.current?.focus();
    }
  }, [pasoActual]);

  const irAPaso = (paso: PasoPortal, reemplazar = false) => {
    void navigate(location.pathname, { state: { paso }, replace: reemplazar });
  };

  if (negocioConsulta.isPending) return <Cargando texto="Cargando reservas…" />;

  if (negocioConsulta.error) {
    const noExiste =
      negocioConsulta.error instanceof ErrorApi &&
      (negocioConsulta.error.codigo === 'NO_ENCONTRADO' || negocioConsulta.error.estado === 404);
    if (noExiste) {
      return (
        <main className="mx-auto grid min-h-dvh max-w-md content-center gap-3 p-6 text-center">
          <h1 className="text-2xl font-bold">No encontramos esta página de reservas</h1>
          <p className="text-tenue">Revisa el enlace o pídele uno nuevo al negocio.</p>
        </main>
      );
    }
    return (
      <main className="mx-auto max-w-md p-6">
        <Fallo error={negocioConsulta.error} reintentar={() => void negocioConsulta.refetch()} />
      </main>
    );
  }

  const negocio = negocioConsulta.data;
  const profesionalesElegibles = profesionalesParaServicios(negocio, estado.servicioIds);
  const conPasoProfesional = requierePasoProfesional(negocio, estado.servicioIds);

  const enviarReserva = async () => {
    const cuerpo = construirCuerpoReserva(estado, negocio.sede.versionPolitica);
    if (!cuerpo) return;
    const { huella, clave } = obtenerClaveIdempotencia(estado.idempotencia, cuerpo);
    despachar({ tipo: 'registrar_idempotencia', huella, clave });
    try {
      const resultado = await reservar.mutateAsync({ cuerpo, claveIdempotencia: clave });
      despachar({ tipo: 'confirmar', reserva: resultado.reserva });
      irAPaso('confirmacion', true);
    } catch (error) {
      if (error instanceof ErrorApi && error.codigo === 'CONFLICTOS') {
        despachar({
          tipo: 'conflicto_hora',
          mensaje: 'Esa hora ya se ocupó. Elige otra disponible; conservamos tus datos.',
        });
        void invalidarHuecos();
        irAPaso(3);
        return;
      }
      if (error instanceof ErrorApi && error.codigo === 'CAMBIOS_PENDIENTES') {
        despachar({
          tipo: 'politica_cambiada',
          mensaje: 'La política de reserva cambió. Revísala y acéptala de nuevo para continuar.',
        });
        void negocioConsulta.refetch();
      }
    }
  };

  const errorApiVisible =
    reservar.error instanceof ErrorApi &&
    (reservar.error.codigo === 'CONFLICTOS' || reservar.error.codigo === 'CAMBIOS_PENDIENTES')
      ? null
      : reservar.error;

  return (
    <div className="min-h-dvh pb-10">
      {negocio.modoPrueba && (
        <p className="bg-ambar-claro text-ambar px-4 py-2 text-center text-sm font-semibold">
          Modo de prueba: las reservas no son reales
        </p>
      )}

      <header className="border-linea bg-papel border-b">
        <div className="mx-auto flex max-w-4xl flex-wrap items-start justify-between gap-3 px-4 py-4">
          <div className="grid gap-1">
            <h1 className="text-xl font-bold">{negocio.nombre}</h1>
            <p className="text-tenue flex flex-wrap items-center gap-1.5 text-sm">
              <MapPin aria-hidden size={15} className="shrink-0" />
              <span>
                {negocio.sede.nombre} · {negocio.sede.direccion}
              </span>
            </p>
          </div>
          <Link
            to={`/gestion?negocio=${encodeURIComponent(negocio.sede.slug)}`}
            className="text-mar hover:bg-mar-claro rounded-pieza inline-flex min-h-11 items-center px-3 text-sm font-semibold underline"
          >
            Ya tengo una reserva
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-5">
        {pasoActual === 'confirmacion' && estado.confirmada ? (
          <div className="mx-auto max-w-xl">
            <PasoConfirmacion reserva={estado.confirmada} tituloRef={tituloRef} />
          </div>
        ) : (
          <div className="grid items-start gap-6 md:grid-cols-[1fr_19rem]">
            <div>
              {pasoActual === 1 && (
                <PasoServicios
                  negocio={negocio}
                  nichoActivo={estado.nichoActivo}
                  servicioIds={estado.servicioIds}
                  tituloRef={tituloRef}
                  alElegirNicho={(nicho) => despachar({ tipo: 'elegir_nicho', nicho })}
                  alAlternarServicio={(servicioId) => despachar({ tipo: 'alternar_servicio', servicioId })}
                  alElegirAsesoria={(servicioId, nicho) =>
                    despachar({ tipo: 'elegir_unico_servicio', servicioId, nicho })
                  }
                  alContinuar={() => irAPaso(conPasoProfesional ? 2 : 3)}
                />
              )}

              {pasoActual === 2 && (
                <PasoProfesional
                  profesionales={profesionalesElegibles}
                  profesionalId={estado.profesionalId}
                  tituloRef={tituloRef}
                  alElegir={(profesionalId) => despachar({ tipo: 'elegir_profesional', profesionalId })}
                  alVolver={() => void navigate(-1)}
                  alContinuar={() => irAPaso(3)}
                />
              )}

              {pasoActual === 3 && (
                <PasoFechaHora
                  slug={slug}
                  negocio={negocio}
                  servicioIds={estado.servicioIds}
                  profesionalId={estado.profesionalId}
                  semanaOffset={estado.semanaOffset}
                  hueco={estado.hueco}
                  avisoHora={estado.avisoHora}
                  tituloRef={tituloRef}
                  alCambiarSemana={(offset) => despachar({ tipo: 'cambiar_semana', offset })}
                  alElegirHueco={(hueco) => despachar({ tipo: 'elegir_hueco', hueco })}
                  alVolver={() => void navigate(-1)}
                  alContinuar={() => irAPaso(4)}
                />
              )}

              {pasoActual === 4 && (
                <PasoDatos
                  negocio={negocio}
                  datos={estado.datos}
                  avisoPolitica={estado.avisoPolitica}
                  errorApi={errorApiVisible}
                  enviando={reservar.isPending}
                  tituloRef={tituloRef}
                  alCambiarDatos={(parcial) => despachar({ tipo: 'actualizar_datos', parcial })}
                  alVolver={() => void navigate(-1)}
                  alEnviar={() => void enviarReserva()}
                />
              )}
            </div>

            <div className="md:sticky md:top-5">
              <ResumenReserva
                negocio={negocio}
                servicioIds={estado.servicioIds}
                profesionalId={estado.profesionalId}
                hueco={estado.hueco}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

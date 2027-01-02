import type { Hueco, NegocioPublico, Nicho, ReservaPublica, ReservarEnLinea } from '@nacar/contratos';
import { sumarDias } from '../../compartido/fechas.ts';

export const MAX_SERVICIOS = 4;
const PATRON_E164 = /^\+[1-9]\d{7,14}$/;
const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type PasoPortal = 1 | 2 | 3 | 4 | 'confirmacion';

export type DatosCliente = {
  nombre: string;
  apellido: string;
  celular: string;
  correo: string;
  aceptaPolitica: boolean;
  aceptaDatos: boolean;
  aceptaWhatsapp: boolean;
  aceptaCorreo: boolean;
};

export type EstadoReserva = {
  nichoActivo: Nicho | null;
  servicioIds: string[];
  profesionalId: string | null;
  semanaOffset: number;
  hueco: Hueco | null;
  datos: DatosCliente;
  avisoHora: string | null;
  avisoPolitica: string | null;
  idempotencia: { huella: string; clave: string } | null;
  confirmada: ReservaPublica | null;
};

export type AccionReserva =
  | { tipo: 'elegir_nicho'; nicho: Nicho }
  | { tipo: 'alternar_servicio'; servicioId: string }
  | { tipo: 'elegir_unico_servicio'; servicioId: string; nicho: Nicho }
  | { tipo: 'elegir_profesional'; profesionalId: string | null }
  | { tipo: 'cambiar_semana'; offset: number }
  | { tipo: 'elegir_hueco'; hueco: Hueco }
  | { tipo: 'actualizar_datos'; parcial: Partial<DatosCliente> }
  | { tipo: 'registrar_idempotencia'; huella: string; clave: string }
  | { tipo: 'conflicto_hora'; mensaje: string }
  | { tipo: 'politica_cambiada'; mensaje: string }
  | { tipo: 'confirmar'; reserva: ReservaPublica };

export const estadoInicialReserva = (): EstadoReserva => ({
  nichoActivo: null,
  servicioIds: [],
  profesionalId: null,
  semanaOffset: 0,
  hueco: null,
  datos: {
    nombre: '',
    apellido: '',
    celular: '',
    correo: '',
    aceptaPolitica: false,
    aceptaDatos: false,
    aceptaWhatsapp: false,
    aceptaCorreo: false,
  },
  avisoHora: null,
  avisoPolitica: null,
  idempotencia: null,
  confirmada: null,
});

export const reducirReserva = (estado: EstadoReserva, accion: AccionReserva): EstadoReserva => {
  switch (accion.tipo) {
    case 'elegir_nicho':
      return { ...estado, nichoActivo: accion.nicho };
    case 'alternar_servicio': {
      const existe = estado.servicioIds.includes(accion.servicioId);
      if (existe) {
        return {
          ...estado,
          servicioIds: estado.servicioIds.filter((id) => id !== accion.servicioId),
          profesionalId: null,
          hueco: null,
          avisoHora: null,
        };
      }
      if (estado.servicioIds.length >= MAX_SERVICIOS) return estado;
      return {
        ...estado,
        servicioIds: [...estado.servicioIds, accion.servicioId],
        profesionalId: null,
        hueco: null,
        avisoHora: null,
      };
    }
    case 'elegir_unico_servicio':
      return {
        ...estado,
        nichoActivo: accion.nicho,
        servicioIds: [accion.servicioId],
        profesionalId: null,
        hueco: null,
        avisoHora: null,
      };
    case 'elegir_profesional':
      return {
        ...estado,
        profesionalId: accion.profesionalId,
        hueco: null,
        avisoHora: null,
      };
    case 'cambiar_semana':
      return { ...estado, semanaOffset: Math.max(0, accion.offset) };
    case 'elegir_hueco':
      return { ...estado, hueco: accion.hueco, avisoHora: null };
    case 'actualizar_datos': {
      const datos = { ...estado.datos, ...accion.parcial };
      if (!datos.correo.trim()) datos.aceptaCorreo = false;
      return { ...estado, datos };
    }
    case 'registrar_idempotencia':
      return { ...estado, idempotencia: { huella: accion.huella, clave: accion.clave } };
    case 'conflicto_hora':
      return { ...estado, hueco: null, avisoHora: accion.mensaje };
    case 'politica_cambiada':
      return {
        ...estado,
        avisoPolitica: accion.mensaje,
        datos: { ...estado.datos, aceptaPolitica: false },
      };
    case 'confirmar':
      return { ...estado, confirmada: accion.reserva, avisoHora: null, avisoPolitica: null };
  }
};

/** El paso vive en el historial y sobrevive a una recarga; lo elegido no. Evita mostrar un paso sin sus datos. */
export const pasoPermitido = (paso: PasoPortal, estado: EstadoReserva): PasoPortal => {
  if (paso === 'confirmacion' || estado.servicioIds.length === 0) return 1;
  if (paso === 4 && !estado.hueco) return 3;
  return paso;
};

/** Normaliza un celular de Colombia o internacional (`+...`) a formato E.164. Devuelve `null` si no es válido. */
export const normalizarCelular = (valor: string): string | null => {
  const limpio = valor.trim().replace(/[\s\-().]/g, '');
  if (!limpio) return null;
  let candidato: string;
  if (limpio.startsWith('+')) {
    candidato = limpio;
  } else if (/^3\d{9}$/.test(limpio)) {
    candidato = `+57${limpio}`;
  } else if (/^57\d{10}$/.test(limpio)) {
    candidato = `+${limpio}`;
  } else {
    return null;
  }
  return PATRON_E164.test(candidato) ? candidato : null;
};

export const esCorreoValido = (valor: string): boolean => {
  const limpio = valor.trim();
  return limpio.length === 0 || PATRON_CORREO.test(limpio);
};

/** Devuelve solo los nichos que tienen al menos un servicio publicado. */
export const nichosDisponibles = (servicios: NegocioPublico['servicios']): Nicho[] => {
  const vistos = new Set<Nicho>();
  const lista: Nicho[] = [];
  for (const s of servicios) {
    if (!vistos.has(s.nicho)) {
      vistos.add(s.nicho);
      lista.push(s.nicho);
    }
  }
  return lista;
};

const quitarTildes = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Busca un servicio de nicho `otro` orientado a asesoría o valoración. */
export const servicioAsesoria = (servicios: NegocioPublico['servicios']) =>
  servicios.find((s) => {
    if (s.nicho !== 'otro') return false;
    const nombre = quitarTildes(s.nombre);
    return nombre.includes('asesor') || nombre.includes('valora');
  }) ?? null;

/** Profesionales que prestan todos los servicios seleccionados. */
export const profesionalesParaServicios = (negocio: NegocioPublico, servicioIds: string[]) => {
  const elegidos = negocio.servicios.filter((s) => servicioIds.includes(s.id));
  if (elegidos.length === 0) return [];
  return negocio.profesionales.filter((p) => elegidos.every((s) => s.profesionalIds.includes(p.id)));
};

/** Si solo hay una opción efectiva (0 o 1 profesional), el paso de profesional se salta. */
export const requierePasoProfesional = (negocio: NegocioPublico, servicioIds: string[]): boolean =>
  profesionalesParaServicios(negocio, servicioIds).length > 1;

/** Calcula el rango de una semana a partir de `fechaHoy`, sin pasar de `anticipacionMaximaDias`. */
export const rangoSemana = (fechaHoy: string, offsetSemanas: number, anticipacionMaximaDias: number) => {
  const limite = sumarDias(fechaHoy, Math.max(0, anticipacionMaximaDias));
  const desde = sumarDias(fechaHoy, Math.max(0, offsetSemanas) * 7);
  const finTeorico = sumarDias(desde, 6);
  const hasta = finTeorico > limite ? limite : finTeorico;
  const siguienteDesde = sumarDias(desde, 7);
  return {
    desde,
    hasta,
    puedeAnterior: offsetSemanas > 0,
    puedeSiguiente: siguienteDesde <= limite,
  };
};

/** Arma el cuerpo exacto de `POST /publico/:slug/reservas`. */
export const construirCuerpoReserva = (estado: EstadoReserva, versionPolitica: string): ReservarEnLinea | null => {
  if (!estado.hueco || estado.servicioIds.length === 0) return null;
  const celular = normalizarCelular(estado.datos.celular);
  if (!celular || !estado.datos.nombre.trim()) return null;
  if (!estado.datos.aceptaPolitica || !estado.datos.aceptaDatos) return null;
  const correoLimpio = estado.datos.correo.trim().toLowerCase();
  return {
    fecha: estado.hueco.fecha,
    hora: estado.hueco.hora,
    servicios: estado.servicioIds.map((servicioId) => ({
      servicioId,
      profesionalId: estado.profesionalId,
    })),
    cliente: {
      nombre: estado.datos.nombre.trim(),
      apellido: estado.datos.apellido.trim(),
      celular,
      correo: correoLimpio || null,
    },
    aceptaPolitica: true,
    aceptaDatos: true,
    versionPolitica,
    aceptaWhatsapp: estado.datos.aceptaWhatsapp,
    aceptaCorreo: correoLimpio ? estado.datos.aceptaCorreo : false,
  };
};

/** Devuelve la misma clave si el contenido no cambió, o una nueva si cambió. */
export const obtenerClaveIdempotencia = (
  actual: EstadoReserva['idempotencia'],
  cuerpo: ReservarEnLinea,
  generar: () => string = () => crypto.randomUUID(),
): { huella: string; clave: string } => {
  const huella = JSON.stringify(cuerpo);
  if (actual && actual.huella === huella) return actual;
  return { huella, clave: generar() };
};

export const totalesDeServicios = (negocio: NegocioPublico, servicioIds: string[]) => {
  const servicios = servicioIds
    .map((id) => negocio.servicios.find((s) => s.id === id))
    .filter((s): s is NegocioPublico['servicios'][number] => s !== undefined);
  return {
    servicios,
    duracionMin: servicios.reduce((acc, s) => acc + s.duracionMin, 0),
    precioTotalCop: servicios.reduce((acc, s) => acc + s.precioCop, 0),
    anticipoCop: servicios.reduce((acc, s) => acc + s.anticipoCop, 0),
  };
};

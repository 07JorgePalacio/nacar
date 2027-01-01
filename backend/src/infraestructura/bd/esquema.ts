import type { ColumnType, Generated, JSONColumnType, Selectable } from 'kysely';
import type {
  Anticipo,
  EstadoCita,
  Fase,
  Nicho,
  ReglaSerie,
  Rol,
  TipoCancelacion,
  TipoRecurso,
  Tramo,
} from '@nacar/contratos';
import type { Ocupacion } from '../../dominio/tipos.ts';

type Json<T extends object> = JSONColumnType<T, string, string>;
type JsonConDefecto<T extends object> = ColumnType<T, string | undefined, string>;
/** Ocupación tal como queda en JSON: los instantes son texto ISO. */
export type OcupacionJson = { [K in keyof Ocupacion]: Ocupacion[K] extends Date ? string : Ocupacion[K] };

export type BaseDatos = {
  empresas: { id: Generated<string>; nombre: string; slug: string; creada_en: Generated<Date> };
  sedes: {
    id: Generated<string>;
    empresa_id: string;
    nombre: string;
    slug: string;
    direccion: Generated<string>;
    telefono: Generated<string>;
    zona_horaria: Generated<string>;
    activa: Generated<boolean>;
    paso_grilla_min: Generated<number>;
    anticipacion_minima_min: Generated<number>;
    anticipacion_maxima_dias: Generated<number>;
    reserva_en_linea: Generated<boolean>;
    cancelable_en_linea: Generated<boolean>;
    modificable_en_linea: Generated<boolean>;
    horas_limite_cambio: Generated<number>;
    max_cambios_cliente: Generated<number>;
    minutos_vence_anticipo: Generated<number>;
    texto_politica: Generated<string>;
    version_politica: Generated<string>;
    version: Generated<number>;
  };
  recursos: {
    id: Generated<string>;
    empresa_id: string;
    sede_id: string;
    tipo: TipoRecurso;
    nombre: string;
    color: Generated<string>;
    en_linea: Generated<boolean>;
    activo: Generated<boolean>;
    version: Generated<number>;
  };
  usuarios: {
    id: Generated<string>;
    empresa_id: string;
    nombre: string;
    correo: string;
    clave_hash: string;
    rol: Rol;
    profesional_id: string | null;
    activo: Generated<boolean>;
    intentos_fallidos: Generated<number>;
    bloqueado_hasta: Date | null;
  };
  sesiones: { token_hash: string; usuario_id: string; expira_en: Date };
  horarios: {
    id: Generated<string>;
    sede_id: string;
    recurso_id: string | null;
    dia_semana: number;
    desde: string;
    hasta: string;
  };
  excepciones_horario: {
    id: Generated<string>;
    sede_id: string;
    recurso_id: string | null;
    fecha: string;
    tramos: Json<Tramo[]>;
    motivo: Generated<string>;
  };
  servicios: {
    id: Generated<string>;
    empresa_id: string;
    nicho: Nicho;
    nombre: string;
    descripcion: Generated<string>;
    precio_cop: number;
    anticipo: JsonConDefecto<Anticipo>;
    margen_antes_min: Generated<number>;
    margen_despues_min: Generated<number>;
    fases: Json<Fase[]>;
    en_linea: Generated<boolean>;
    activo: Generated<boolean>;
    version: Generated<number>;
  };
  recurso_servicios: { recurso_id: string; servicio_id: string; minutos_extra: Generated<number> };
  clientes: {
    id: Generated<string>;
    empresa_id: string;
    nombre: string;
    apellido: Generated<string>;
    celular: string | null;
    correo: string | null;
    notas: Generated<string>;
    acepta_whatsapp: Generated<boolean>;
    acepta_correo: Generated<boolean>;
    activo: Generated<boolean>;
    version: Generated<number>;
    creado_en: Generated<Date>;
  };
  consentimientos: {
    id: Generated<string>;
    cliente_id: string;
    tipo: 'datos_personales' | 'politica_reserva';
    version_texto: string;
    canal: 'presencial' | 'en_linea';
    aceptado_en: Date;
  };
  series: {
    id: Generated<string>;
    empresa_id: string;
    sede_id: string;
    regla: Json<ReglaSerie>;
    solicitadas: number;
    omitidas: JsonConDefecto<string[]>;
    creada_en: Date;
  };
  citas: {
    id: Generated<string>;
    empresa_id: string;
    sede_id: string;
    cliente_id: string;
    serie_id: string | null;
    estado: EstadoCita;
    tipo_cancelacion: TipoCancelacion | null;
    motivo_cancelacion: string | null;
    origen: 'interno' | 'en_linea';
    desde: Date;
    hasta: Date;
    precio_total_cop: number;
    anticipo_cop: Generated<number>;
    anticipo_vence_en: Date | null;
    notas: Generated<string>;
    cambios_cliente: Generated<number>;
    creada_por: string | null;
    creada_en: Date;
    version: Generated<number>;
  };
  cita_servicios: {
    id: Generated<string>;
    cita_id: string;
    orden: number;
    servicio_id: string;
    profesional_id: string;
    profesional_fija: boolean;
    desde: Date;
    hasta: Date;
    precio_cop: number;
    ocupaciones: Json<OcupacionJson[]>;
  };
  bloqueos: {
    id: Generated<string>;
    empresa_id: string;
    sede_id: string;
    recurso_id: string;
    desde: Date;
    hasta: Date;
    motivo: Generated<string>;
    creado_por: string | null;
  };
  ocupaciones: {
    id: Generated<string>;
    recurso_id: string;
    cita_id: string | null;
    bloqueo_id: string | null;
    desde: Date;
    hasta: Date;
  };
  historial_citas: {
    id: Generated<string>;
    orden: Generated<string>;
    cita_id: string;
    usuario_id: string | null;
    accion: string;
    de_estado: EstadoCita | null;
    a_estado: EstadoCita | null;
    motivo: string | null;
    detalle: JsonConDefecto<Record<string, unknown>>;
    ocurrido_en: Date;
  };
  pagos: {
    id: Generated<string>;
    empresa_id: string;
    cita_id: string;
    monto_cop: number;
    medio: 'efectivo' | 'transferencia' | 'tarjeta' | 'otro';
    nota: Generated<string>;
    anulado: Generated<boolean>;
    motivo_anulacion: string | null;
    creado_por: string | null;
    creado_en: Date;
  };
  idempotencia: {
    empresa_id: string;
    operacion: string;
    clave: string;
    huella: string;
    respuesta: ColumnType<unknown, string | null, string | null>;
    creada_en: Date;
  };
  enlaces_gestion: {
    token_hash: string;
    cita_id: string;
    tipo: 'enlace' | 'sesion';
    expira_en: Date;
    usado_en: Date | null;
  };
  avisos: {
    id: Generated<string>;
    empresa_id: string;
    cita_id: string;
    canal: 'whatsapp' | 'correo';
    plantilla: 'confirmacion' | 'recordatorio' | 'cancelacion' | 'enlace';
    programado_para: Date;
    estado: Generated<'pendiente' | 'enviado' | 'anulado' | 'fallido'>;
  };
};
export type Fila<T extends keyof BaseDatos> = Selectable<BaseDatos[T]>;

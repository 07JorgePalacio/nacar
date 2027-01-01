import type { Canal, Evento, Rol } from '@nacar/contratos';

/** Quién hace la petición. Sale de la sesión, nunca del cuerpo. */
export type Contexto = {
  empresaId: string;
  usuarioId: string;
  rol: Rol;
  /** Recurso de la persona cuando su rol es `profesional`. */
  profesionalId: string | null;
  correlacionId: string | null;
};

export interface Reloj {
  ahora(): Date;
}

export type EventoEmpresa = Evento & { empresaId: string };
/** Hoy vive en memoria. Con más de una instancia se reemplaza por un adaptador externo. */
export interface BusEventos {
  publicar(evento: Omit<EventoEmpresa, 'id'>): void;
  suscribir(empresaId: string, alRecibir: (evento: Evento) => void): () => void;
}

export type Aviso = {
  canal: Canal;
  destino: string;
  plantilla: 'confirmacion' | 'recordatorio' | 'cancelacion' | 'enlace';
  datos: Record<string, string>;
};
export interface Notificador {
  enviar(aviso: Aviso): Promise<void>;
}

/** Punto de extensión para pasarelas reales. El primer corte registra pagos a mano. */
export interface PasarelaPagos {
  crearCobro(cobro: { citaId: string; montoCop: number }): Promise<{ referencia: string; url: string | null }>;
}

export interface Seguridad {
  cifrarClave(clave: string): Promise<string>;
  verificarClave(clave: string, hash: string): Promise<boolean>;
  /** El token se entrega una vez; solo se guarda su hash. */
  crearToken(): { token: string; hash: string };
  hashToken(token: string): string;
  huella(valor: unknown): string;
}

export type Ajustes = { modoPrueba: boolean; duracionSesionMin: number };

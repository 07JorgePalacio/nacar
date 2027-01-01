import type { Cliente, Consentimiento } from '@nacar/contratos';
import type { z } from 'zod';

export type DatosCliente = Omit<Cliente, 'id' | 'activo' | 'version'>;
export type FiltroClientes = {
  empresaId: string;
  /** Busca en nombre, apellido, celular y correo, sin distinguir tildes ni mayúsculas. */
  q: string;
  limite: number;
  desplazamiento: number;
  /** Solo clientas con alguna cita de esta profesional. */
  profesionalId?: string;
};
export type NuevoConsentimiento = {
  clienteId: string;
  tipo: z.infer<typeof Consentimiento>['tipo'];
  versionTexto: string;
  canal: z.infer<typeof Consentimiento>['canal'];
  aceptadoEn: Date;
};

/** Repositorio de clientes. Toda consulta filtra por `empresaId`. */
export interface RepoClientes {
  buscar(filtro: FiltroClientes): Promise<{ clientes: Cliente[]; total: number }>;
  porId(empresaId: string, id: string): Promise<Cliente | null>;
  /** El celular identifica a la clienta dentro de la empresa. */
  porCelular(empresaId: string, celular: string): Promise<Cliente | null>;
  esDeProfesional(empresaId: string, id: string, profesionalId: string): Promise<boolean>;
  insertar(empresaId: string, datos: DatosCliente): Promise<string>;
  /** `false` si la versión ya no es la actual. Un campo omitido se conserva. */
  actualizar(
    empresaId: string,
    id: string,
    version: number,
    cambios: Partial<DatosCliente & { activo: boolean }>,
  ): Promise<boolean>;
  registrarConsentimiento(nuevo: NuevoConsentimiento): Promise<string>;
  consentimientos(clienteId: string): Promise<(Omit<NuevoConsentimiento, 'clienteId'> & { id: string })[]>;
}

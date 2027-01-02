import type {
  Cliente,
  Consentimiento,
  CrearCliente,
  EditarCliente,
  ListaConsentimientos,
  RegistrarConsentimiento,
} from '@nacar/contratos';
import type { z } from 'zod';
import { pedir } from '../../compartido/api.ts';

export type ConsentimientoItem = z.infer<typeof Consentimiento>;

export const traerCliente = (id: string) => pedir<Cliente>('GET', `/clientes/${id}`);
export const crearCliente = (datos: z.input<typeof CrearCliente>) =>
  pedir<Cliente>('POST', '/clientes', { cuerpo: datos });
export const editarCliente = (id: string, datos: z.input<typeof EditarCliente>) =>
  pedir<Cliente>('PATCH', `/clientes/${id}`, { cuerpo: datos });
export const traerConsentimientos = (id: string) =>
  pedir<z.infer<typeof ListaConsentimientos>>('GET', `/clientes/${id}/consentimientos`).then((r) => r.consentimientos);
export const registrarConsentimiento = (id: string, datos: z.input<typeof RegistrarConsentimiento>) =>
  pedir<ConsentimientoItem>('POST', `/clientes/${id}/consentimientos`, { cuerpo: datos });

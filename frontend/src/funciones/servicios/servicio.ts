import type { CrearServicio, EditarServicio, Servicio } from '@nacar/contratos';
import type { z } from 'zod';
import { pedir } from '../../compartido/api.ts';

export const traerServicio = (id: string) => pedir<Servicio>('GET', `/servicios/${id}`);
export const crearServicio = (datos: z.input<typeof CrearServicio>) =>
  pedir<Servicio>('POST', '/servicios', { cuerpo: datos });
export const editarServicio = (id: string, datos: z.input<typeof EditarServicio>) =>
  pedir<Servicio>('PATCH', `/servicios/${id}`, { cuerpo: datos });

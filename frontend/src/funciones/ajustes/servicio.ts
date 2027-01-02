import type { CrearSede, EditarSede, HorarioSemanal, Sede } from '@nacar/contratos';
import type { z } from 'zod';
import { pedir } from '../../compartido/api.ts';

export const crearSede = (datos: z.input<typeof CrearSede>) => pedir<Sede>('POST', '/sedes', { cuerpo: datos });

export const editarSede = (id: string, datos: z.input<typeof EditarSede>) =>
  pedir<Sede>('PATCH', `/sedes/${id}`, { cuerpo: datos });

export const guardarHorarioSede = (id: string, datos: HorarioSemanal) =>
  pedir<HorarioSemanal>('PUT', `/sedes/${id}/horario`, { cuerpo: datos });

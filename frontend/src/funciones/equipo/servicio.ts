import type {
  AsignarServicios,
  CrearRecurso,
  CrearUsuario,
  EditarRecurso,
  EditarUsuario,
  HorarioSemanal,
  ListaUsuarios,
  Recurso,
  Usuario,
} from '@nacar/contratos';
import type { z } from 'zod';
import { pedir } from '../../compartido/api.ts';

export const crearRecurso = (datos: z.input<typeof CrearRecurso>) =>
  pedir<Recurso>('POST', '/recursos', { cuerpo: datos });

export const editarRecurso = (id: string, datos: z.input<typeof EditarRecurso>) =>
  pedir<Recurso>('PATCH', `/recursos/${id}`, { cuerpo: datos });

export const asignarServiciosRecurso = (id: string, datos: z.input<typeof AsignarServicios>) =>
  pedir<Recurso>('PUT', `/recursos/${id}/servicios`, { cuerpo: datos });

export const traerHorarioRecurso = (id: string) => pedir<HorarioSemanal>('GET', `/recursos/${id}/horario`);

export const guardarHorarioRecurso = (id: string, datos: HorarioSemanal) =>
  pedir<HorarioSemanal>('PUT', `/recursos/${id}/horario`, { cuerpo: datos });

export const traerUsuarios = () => pedir<z.infer<typeof ListaUsuarios>>('GET', '/usuarios').then((r) => r.usuarios);

export const crearUsuario = (datos: z.input<typeof CrearUsuario>) =>
  pedir<Usuario>('POST', '/usuarios', { cuerpo: datos });

export const editarUsuario = (id: string, datos: z.input<typeof EditarUsuario>) =>
  pedir<Usuario>('PATCH', `/usuarios/${id}`, { cuerpo: datos });

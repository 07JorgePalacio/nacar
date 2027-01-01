import type { HorarioSemanal, ListaClientes, ListaRecursos, ListaSedes, ListaServicios } from '@nacar/contratos';
import type { z } from 'zod';
import { pedir } from '../api.ts';

export const traerSedes = () => pedir<z.infer<typeof ListaSedes>>('GET', '/sedes').then((r) => r.sedes);
export const traerRecursos = () => pedir<z.infer<typeof ListaRecursos>>('GET', '/recursos').then((r) => r.recursos);
export const traerServicios = () => pedir<z.infer<typeof ListaServicios>>('GET', '/servicios').then((r) => r.servicios);
export const buscarClientes = (q: string, desplazamiento = 0) =>
  pedir<z.infer<typeof ListaClientes>>('GET', '/clientes', { consulta: { q, desplazamiento } });
export const traerHorarioSede = (sedeId: string) => pedir<HorarioSemanal>('GET', `/sedes/${sedeId}/horario`);

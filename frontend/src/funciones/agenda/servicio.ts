import type { Bloqueo, CrearBloqueo, ListaBloqueos, ListaCitas, Vacio } from '@nacar/contratos';
import type { z } from 'zod';
import { pedir } from '../../compartido/api.ts';

export type ConsultaCitasAgenda = {
  sedeId: string;
  desde: string;
  hasta: string;
  profesionalId?: string;
};

export type ConsultaBloqueosAgenda = {
  sedeId: string;
  desde: string;
  hasta: string;
};

export const traerCitas = (consulta: ConsultaCitasAgenda) =>
  pedir<z.infer<typeof ListaCitas>>('GET', '/citas', { consulta }).then((r) => r.citas);

export const traerBloqueos = (consulta: ConsultaBloqueosAgenda) =>
  pedir<z.infer<typeof ListaBloqueos>>('GET', '/bloqueos', { consulta }).then((r) => r.bloqueos);

export const crearBloqueo = (datos: z.input<typeof CrearBloqueo>) =>
  pedir<Bloqueo>('POST', '/bloqueos', { cuerpo: datos });

export const eliminarBloqueo = (id: string) => pedir<z.infer<typeof Vacio>>('DELETE', `/bloqueos/${id}`);

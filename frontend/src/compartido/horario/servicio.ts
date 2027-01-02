import type { CargarFestivos, CrearExcepcion, Excepcion, ListaExcepciones, Vacio } from '@nacar/contratos';
import type { z } from 'zod';
import { pedir } from '../api.ts';

export const traerExcepciones = (sedeId: string, anio: number) =>
  pedir<z.infer<typeof ListaExcepciones>>('GET', `/sedes/${sedeId}/excepciones`, {
    consulta: { desde: `${anio}-01-01`, hasta: `${anio}-12-31` },
  }).then((r) => r.excepciones);

export const crearExcepcion = (sedeId: string, datos: z.input<typeof CrearExcepcion>) =>
  pedir<Excepcion>('POST', `/sedes/${sedeId}/excepciones`, { cuerpo: datos });

export const borrarExcepcion = (sedeId: string, excepcionId: string) =>
  pedir<z.infer<typeof Vacio>>('DELETE', `/sedes/${sedeId}/excepciones/${excepcionId}`);

export const cargarFestivos = (sedeId: string, datos: z.input<typeof CargarFestivos>) =>
  pedir<z.infer<typeof ListaExcepciones>>('POST', `/sedes/${sedeId}/festivos`, { cuerpo: datos }).then(
    (r) => r.excepciones,
  );

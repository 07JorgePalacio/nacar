import type { CrearExcepcion } from '@nacar/contratos';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { borrarExcepcion, cargarFestivos, crearExcepcion, traerExcepciones } from './servicio.ts';

const claveExcepciones = (sedeId: string, anio?: number) =>
  anio === undefined ? (['excepciones', sedeId] as const) : (['excepciones', sedeId, anio] as const);

export const useExcepciones = (sedeId: string | undefined, anio: number) =>
  useQuery({
    queryKey: claveExcepciones(sedeId ?? '', anio),
    queryFn: () => traerExcepciones(sedeId!, anio),
    enabled: sedeId !== undefined,
    staleTime: 60_000,
  });

export const useCrearExcepcion = (sedeId: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof CrearExcepcion>) => crearExcepcion(sedeId, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: claveExcepciones(sedeId) }),
  });
};

export const useBorrarExcepcion = (sedeId: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (excepcionId: string) => borrarExcepcion(sedeId, excepcionId),
    onSuccess: () => void cache.invalidateQueries({ queryKey: claveExcepciones(sedeId) }),
  });
};

export const useCargarFestivos = (sedeId: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (anio: number) => cargarFestivos(sedeId, { anio }),
    onSuccess: () => void cache.invalidateQueries({ queryKey: claveExcepciones(sedeId) }),
  });
};

import type { EditarServicio } from '@nacar/contratos';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { CLAVES } from '../../compartido/catalogo/hooks.ts';
import { crearServicio, editarServicio } from './servicio.ts';

export const useCrearServicio = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: crearServicio,
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.servicios }),
  });
};

export const useEditarServicio = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: z.input<typeof EditarServicio> }) => editarServicio(id, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.servicios }),
  });
};

import type { CrearSede, EditarSede, HorarioSemanal } from '@nacar/contratos';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { CLAVES } from '../../compartido/catalogo/hooks.ts';
import { crearSede, editarSede, guardarHorarioSede } from './servicio.ts';

export const useCrearSede = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof CrearSede>) => crearSede(datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.sedes }),
  });
};

export const useEditarSede = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: z.input<typeof EditarSede> }) => editarSede(id, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.sedes }),
  });
};

export const useGuardarHorarioSede = (sedeId: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: HorarioSemanal) => guardarHorarioSede(sedeId, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: [...CLAVES.horarios, sedeId] }),
  });
};

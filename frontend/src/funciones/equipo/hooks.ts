import type {
  AsignarServicios,
  CrearRecurso,
  CrearUsuario,
  EditarRecurso,
  EditarUsuario,
  HorarioSemanal,
} from '@nacar/contratos';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { CLAVES } from '../../compartido/catalogo/hooks.ts';
import {
  asignarServiciosRecurso,
  crearRecurso,
  crearUsuario,
  editarRecurso,
  editarUsuario,
  guardarHorarioRecurso,
  traerHorarioRecurso,
  traerUsuarios,
} from './servicio.ts';

const CLAVE_USUARIOS = ['usuarios'] as const;

export const useCrearRecurso = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof CrearRecurso>) => crearRecurso(datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.recursos }),
  });
};

export const useEditarRecurso = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: z.input<typeof EditarRecurso> }) => editarRecurso(id, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.recursos }),
  });
};

export const useAsignarServicios = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: z.input<typeof AsignarServicios> }) =>
      asignarServiciosRecurso(id, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.recursos }),
  });
};

export const useHorarioRecurso = (recursoId: string | undefined) =>
  useQuery({
    queryKey: [...CLAVES.horarios, 'recurso', recursoId],
    queryFn: () => traerHorarioRecurso(recursoId!),
    enabled: recursoId !== undefined,
    staleTime: 60_000,
  });

export const useGuardarHorarioRecurso = (recursoId: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: HorarioSemanal) => guardarHorarioRecurso(recursoId, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: [...CLAVES.horarios, 'recurso', recursoId] }),
  });
};

export const useUsuarios = (habilitado = true) =>
  useQuery({
    queryKey: CLAVE_USUARIOS,
    queryFn: traerUsuarios,
    enabled: habilitado,
    staleTime: 60_000,
  });

export const useCrearUsuario = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof CrearUsuario>) => crearUsuario(datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVE_USUARIOS }),
  });
};

export const useEditarUsuario = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: z.input<typeof EditarUsuario> }) => editarUsuario(id, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVE_USUARIOS }),
  });
};

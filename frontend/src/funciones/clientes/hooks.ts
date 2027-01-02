import type { EditarCliente, RegistrarConsentimiento } from '@nacar/contratos';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { CLAVES } from '../../compartido/catalogo/hooks.ts';
import { crearCliente, editarCliente, registrarConsentimiento, traerConsentimientos } from './servicio.ts';

const claveConsentimientos = (clienteId: string) => [...CLAVES.clientes, clienteId, 'consentimientos'] as const;

export const useCrearCliente = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: crearCliente,
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.clientes }),
  });
};

export const useEditarCliente = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: z.input<typeof EditarCliente> }) => editarCliente(id, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.clientes }),
  });
};

export const useConsentimientos = (clienteId: string) =>
  useQuery({
    queryKey: claveConsentimientos(clienteId),
    queryFn: () => traerConsentimientos(clienteId),
  });

export const useRegistrarConsentimiento = (clienteId: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof RegistrarConsentimiento>) => registrarConsentimiento(clienteId, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: claveConsentimientos(clienteId) }),
  });
};

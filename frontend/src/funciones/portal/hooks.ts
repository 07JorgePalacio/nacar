import type { ReservarEnLinea } from '@nacar/contratos';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  cancelarReservaGestion,
  canjearEnlaceGestion,
  moverReservaGestion,
  pedirEnlaceGestion,
  pedirHuecosPublicos,
  reservarEnLinea,
  traerHuecosGestion,
  traerNegocioPublico,
  traerReservaGestion,
  type EntradaCancelarReserva,
  type EntradaHuecosPublicos,
  type EntradaMoverReserva,
} from './servicio.ts';

export const CLAVES_PORTAL = {
  negocio: (slug: string) => ['portal', 'negocio', slug] as const,
  huecos: (slug: string, desde: string, hasta: string, servicios: EntradaHuecosPublicos['servicios']) =>
    ['portal', 'huecos', slug, desde, hasta, servicios] as const,
  gestion: ['portal', 'gestion'] as const,
  huecosGestion: (desde: string, hasta: string) => ['portal', 'gestion', 'huecos', desde, hasta] as const,
};

export const useNegocioPublico = (slug: string) =>
  useQuery({
    queryKey: CLAVES_PORTAL.negocio(slug),
    queryFn: () => traerNegocioPublico(slug),
    enabled: slug.length > 0,
    staleTime: 60_000,
  });

export const useHuecosPublicos = (
  slug: string,
  desde: string,
  hasta: string,
  servicios: EntradaHuecosPublicos['servicios'],
  activo: boolean,
) =>
  useQuery({
    queryKey: CLAVES_PORTAL.huecos(slug, desde, hasta, servicios),
    queryFn: () => pedirHuecosPublicos(slug, { desde, hasta, servicios }),
    enabled: activo && slug.length > 0 && servicios.length > 0 && desde <= hasta,
    staleTime: 15_000,
  });

export const useInvalidarHuecosPublicos = (slug: string) => {
  const cache = useQueryClient();
  return () => cache.invalidateQueries({ queryKey: ['portal', 'huecos', slug] });
};

export const useReservarEnLinea = (slug: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ cuerpo, claveIdempotencia }: { cuerpo: ReservarEnLinea; claveIdempotencia: string }) =>
      reservarEnLinea(slug, cuerpo, claveIdempotencia),
    onSuccess: (resultado) => {
      cache.setQueryData(CLAVES_PORTAL.gestion, resultado.reserva);
    },
  });
};

export const usePedirEnlaceGestion = (slug: string) =>
  useMutation({
    mutationFn: (celular: string) => pedirEnlaceGestion(slug, celular),
  });

export const useReservaGestion = (activo: boolean) =>
  useQuery({
    queryKey: CLAVES_PORTAL.gestion,
    queryFn: traerReservaGestion,
    enabled: activo,
    staleTime: 30_000,
  });

export const useCanjearEnlaceGestion = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: canjearEnlaceGestion,
    onSuccess: (reserva) => {
      cache.setQueryData(CLAVES_PORTAL.gestion, reserva);
    },
  });
};

export const useHuecosGestion = (desde: string, hasta: string, activo: boolean) =>
  useQuery({
    queryKey: CLAVES_PORTAL.huecosGestion(desde, hasta),
    queryFn: () => traerHuecosGestion(desde, hasta),
    enabled: activo && desde <= hasta,
    staleTime: 15_000,
  });

export const useMoverReservaGestion = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: EntradaMoverReserva) => moverReservaGestion(cuerpo),
    onSuccess: (reserva) => {
      cache.setQueryData(CLAVES_PORTAL.gestion, reserva);
      void cache.invalidateQueries({ queryKey: ['portal', 'gestion', 'huecos'] });
    },
  });
};

export const useCancelarReservaGestion = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: EntradaCancelarReserva) => cancelarReservaGestion(cuerpo),
    onSuccess: (reserva) => {
      cache.setQueryData(CLAVES_PORTAL.gestion, reserva);
    },
  });
};

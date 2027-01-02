import type {
  AnularPago,
  CambiarEstado,
  CancelarCita,
  CancelarSerie,
  CrearCita,
  CrearSerie,
  EditarCita,
  PedirHuecos,
  PrevisualizarSerie,
  ReabrirCita,
  RegistrarPago,
  RestaurarCita,
  ValidarHorario,
} from '@nacar/contratos';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { CLAVES } from '../../compartido/catalogo/hooks.ts';
import {
  anularPago,
  cambiarEstadoCita,
  cancelarCita,
  cancelarSerie,
  crearCita,
  crearSerie,
  editarCita,
  pedirHuecos,
  reabrirCita,
  registrarPago,
  restaurarCita,
  traerCita,
  traerHistorial,
  traerPagos,
  vistaPreviaCita,
  vistaPreviaSerie,
} from './servicio.ts';

export const claveCita = (id: string) => [...CLAVES.citas, id] as const;
export const clavePagos = (id: string) => [...CLAVES.citas, id, 'pagos'] as const;
export const claveHistorial = (id: string) => [...CLAVES.citas, id, 'historial'] as const;

export const useHuecos = (datos: z.input<typeof PedirHuecos> | null) =>
  useQuery({
    queryKey: [...CLAVES.citas, 'huecos', datos],
    queryFn: () => pedirHuecos(datos!),
    enabled: datos !== null,
    retry: false,
  });

export const useVistaPreviaCita = (datos: z.input<typeof ValidarHorario> | null) =>
  useQuery({
    queryKey: [...CLAVES.citas, 'vista-previa', datos],
    queryFn: () => vistaPreviaCita(datos!),
    enabled: datos !== null,
    retry: false,
  });

export const useVistaPreviaSerie = (datos: z.input<typeof PrevisualizarSerie> | null) =>
  useQuery({
    queryKey: [...CLAVES.citas, 'vista-previa-serie', datos],
    queryFn: () => vistaPreviaSerie(datos!),
    enabled: datos !== null,
    retry: false,
  });

export const useCrearCita = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof CrearCita>) => crearCita(datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.citas }),
  });
};

export const useCrearSerie = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ datos, claveIdempotencia }: { datos: z.input<typeof CrearSerie>; claveIdempotencia: string }) =>
      crearSerie(datos, claveIdempotencia),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.citas }),
  });
};

export const useCita = (id: string) =>
  useQuery({
    queryKey: claveCita(id),
    queryFn: () => traerCita(id),
  });

export const usePagosCita = (citaId: string) =>
  useQuery({
    queryKey: clavePagos(citaId),
    queryFn: () => traerPagos(citaId),
  });

export const useHistorialCita = (citaId: string, activo: boolean) =>
  useQuery({
    queryKey: claveHistorial(citaId),
    queryFn: () => traerHistorial(citaId),
    enabled: activo,
  });

export const useEditarCita = (id: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof EditarCita>) => editarCita(id, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.citas }),
  });
};

export const useCambiarEstadoCita = (id: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof CambiarEstado>) => cambiarEstadoCita(id, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.citas }),
  });
};

export const useCancelarCita = (id: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof CancelarCita>) => cancelarCita(id, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.citas }),
  });
};

export const useCancelarSerie = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ serieId, datos }: { serieId: string; datos: z.input<typeof CancelarSerie> }) =>
      cancelarSerie(serieId, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.citas }),
  });
};

export const useRestaurarCita = (id: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof RestaurarCita>) => restaurarCita(id, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.citas }),
  });
};

export const useReabrirCita = (id: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof ReabrirCita>) => reabrirCita(id, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.citas }),
  });
};

export const useRegistrarPago = (citaId: string) => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (datos: z.input<typeof RegistrarPago>) => registrarPago(citaId, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.citas }),
  });
};

export const useAnularPago = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ pagoId, datos }: { pagoId: string; datos: z.input<typeof AnularPago> }) => anularPago(pagoId, datos),
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.citas }),
  });
};

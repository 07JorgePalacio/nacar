import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { buscarClientes, traerHorarioSede, traerRecursos, traerSedes, traerServicios } from './servicio.ts';

/** Claves de caché compartidas. Quien cambie un dato invalida su clave. */
export const CLAVES = {
  sesion: ['sesion'],
  sedes: ['sedes'],
  recursos: ['recursos'],
  servicios: ['servicios'],
  clientes: ['clientes'],
  citas: ['citas'],
  bloqueos: ['bloqueos'],
  horarios: ['horarios'],
} as const;

const ESTABLE = { staleTime: 60_000 };
export const useSedes = () => useQuery({ queryKey: CLAVES.sedes, queryFn: traerSedes, ...ESTABLE });
export const useRecursos = () => useQuery({ queryKey: CLAVES.recursos, queryFn: traerRecursos, ...ESTABLE });
export const useServicios = () => useQuery({ queryKey: CLAVES.servicios, queryFn: traerServicios, ...ESTABLE });
/** Turnos semanales de la sede. Un día sin turnos está cerrado. */
export const useHorarioSede = (sedeId: string | undefined) =>
  useQuery({
    queryKey: [...CLAVES.horarios, sedeId],
    queryFn: () => traerHorarioSede(sedeId!),
    enabled: sedeId !== undefined,
    ...ESTABLE,
  });
export const useClientes = (q: string, desplazamiento = 0) =>
  useQuery({
    queryKey: [...CLAVES.clientes, q, desplazamiento],
    queryFn: () => buscarClientes(q, desplazamiento),
    placeholderData: keepPreviousData,
  });

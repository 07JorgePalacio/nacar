import type { Permiso } from '@nacar/contratos';
import { puede } from '@nacar/contratos';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CLAVES } from '../../compartido/catalogo/hooks.ts';
import { cerrar, iniciar, traerSesion } from './servicio.ts';

export const useSesion = () => useQuery({ queryKey: CLAVES.sesion, queryFn: traerSesion, staleTime: 5 * 60_000 });
/** Solo para ocultar lo que no aplica. La API decide de verdad. */
export const usePuede = (permiso: Permiso): boolean => {
  const { data } = useSesion();
  return data ? puede(data.usuario.rol, permiso) : false;
};
export const useIniciarSesion = () => {
  const cache = useQueryClient();
  return useMutation({ mutationFn: iniciar, onSuccess: (sesion) => cache.setQueryData(CLAVES.sesion, sesion) });
};
export const useCerrarSesion = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: cerrar,
    onSuccess: () => {
      // El siguiente usuario de este equipo no debe ver datos del anterior.
      cache.clear();
      cache.setQueryData(CLAVES.sesion, null);
    },
  });
};

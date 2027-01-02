import { Evento } from '@nacar/contratos';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { CORRELACION } from '../../compartido/api.ts';
import { CLAVES } from '../../compartido/catalogo/hooks.ts';
import { crearBloqueo, eliminarBloqueo, traerBloqueos, traerCitas } from './servicio.ts';

const EventoSenal = Evento.omit({ datos: true });
const RAFAGA_MS = 300;

export const useCitasAgenda = (consulta: {
  sedeId: string | undefined;
  desde: string;
  hasta: string;
  profesionalId?: string;
}) =>
  useQuery({
    queryKey: [...CLAVES.citas, consulta.sedeId, consulta.desde, consulta.hasta, consulta.profesionalId ?? 'todas'],
    queryFn: () =>
      traerCitas({
        sedeId: consulta.sedeId!,
        desde: consulta.desde,
        hasta: consulta.hasta,
        profesionalId: consulta.profesionalId,
      }),
    enabled: consulta.sedeId !== undefined,
    placeholderData: keepPreviousData,
  });

export const useBloqueosAgenda = (consulta: { sedeId: string | undefined; desde: string; hasta: string }) =>
  useQuery({
    queryKey: [...CLAVES.bloqueos, consulta.sedeId, consulta.desde, consulta.hasta],
    queryFn: () => traerBloqueos({ sedeId: consulta.sedeId!, desde: consulta.desde, hasta: consulta.hasta }),
    enabled: consulta.sedeId !== undefined,
    placeholderData: keepPreviousData,
  });

export const useCrearBloqueo = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: crearBloqueo,
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.bloqueos }),
  });
};

export const useEliminarBloqueo = () => {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: eliminarBloqueo,
    onSuccess: () => void cache.invalidateQueries({ queryKey: CLAVES.bloqueos }),
  });
};

/** Escucha cambios en tiempo real por SSE, agrupa ráfagas y recarga al reconectar. */
export const useTiempoReal = () => {
  const cache = useQueryClient();
  const [desconectado, setDesconectado] = useState(false);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;

    const fuente = new EventSource('/v1/eventos');
    const pendientes = new Set<'citas' | 'bloqueos'>();
    let temporizador: ReturnType<typeof setTimeout> | null = null;
    let habiaCaido = false;

    const vaciar = () => {
      temporizador = null;
      if (pendientes.has('citas')) void cache.invalidateQueries({ queryKey: CLAVES.citas });
      if (pendientes.has('bloqueos')) void cache.invalidateQueries({ queryKey: CLAVES.bloqueos });
      pendientes.clear();
    };

    const programar = (clave: 'citas' | 'bloqueos') => {
      pendientes.add(clave);
      if (temporizador === null) temporizador = setTimeout(vaciar, RAFAGA_MS);
    };

    const alMensaje = (e: MessageEvent<string>) => {
      let bruto: unknown;
      try {
        bruto = JSON.parse(e.data);
      } catch {
        return;
      }
      const res = EventoSenal.safeParse(bruto);
      if (!res.success) return;
      if (res.data.correlacionId === CORRELACION) return;
      if (res.data.tipo.startsWith('cita.')) programar('citas');
      else if (res.data.tipo.startsWith('bloqueo.')) programar('bloqueos');
    };

    const alError = () => {
      habiaCaido = true;
      setDesconectado(true);
    };

    const alAbrir = () => {
      setDesconectado(false);
      if (habiaCaido) {
        habiaCaido = false;
        void cache.invalidateQueries({ queryKey: CLAVES.citas });
        void cache.invalidateQueries({ queryKey: CLAVES.bloqueos });
      }
    };

    fuente.addEventListener('message', alMensaje);
    fuente.addEventListener('error', alError);
    fuente.addEventListener('open', alAbrir);

    return () => {
      if (temporizador !== null) clearTimeout(temporizador);
      fuente.removeEventListener('message', alMensaje);
      fuente.removeEventListener('error', alError);
      fuente.removeEventListener('open', alAbrir);
      fuente.close();
    };
  }, [cache]);

  return { desconectado };
};

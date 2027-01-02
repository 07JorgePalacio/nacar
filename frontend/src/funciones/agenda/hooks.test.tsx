import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CORRELACION } from '../../compartido/api.ts';
import { CLAVES } from '../../compartido/catalogo/hooks.ts';
import { useTiempoReal } from './hooks.ts';

class EventSourceFalso {
  static instancias: EventSourceFalso[] = [];
  url: string;
  cerrado = false;
  oyentes = new Map<string, Set<(e: Event) => void>>();

  constructor(url: string) {
    this.url = url;
    EventSourceFalso.instancias.push(this);
  }
  addEventListener(tipo: string, fn: (e: Event) => void) {
    const set = this.oyentes.get(tipo) ?? new Set();
    set.add(fn);
    this.oyentes.set(tipo, set);
  }
  removeEventListener(tipo: string, fn: (e: Event) => void) {
    this.oyentes.get(tipo)?.delete(fn);
  }
  emitir(tipo: string, data?: string) {
    const ev = tipo === 'message' ? new MessageEvent('message', { data }) : new Event(tipo);
    for (const fn of this.oyentes.get(tipo) ?? []) fn(ev);
  }
  close() {
    this.cerrado = true;
  }
}

const Prueba = () => {
  const { desconectado } = useTiempoReal();
  return <p>{desconectado ? 'desconectado' : 'conectado'}</p>;
};

const eventoValido = (tipo: string, correlacionId: string | null = 'otra-pestana') =>
  JSON.stringify({
    id: '11111111-1111-4111-8111-111111111111',
    tipo,
    entidadId: '22222222-2222-4222-8222-222222222222',
    ubicacionAnterior: null,
    correlacionId,
    ocurridoEn: '2027-01-04T15:00:00.000Z',
  });

afterEach(() => {
  EventSourceFalso.instancias = [];
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useTiempoReal', () => {
  it('no falla si EventSource no existe', () => {
    vi.stubGlobal('EventSource', undefined);
    const cliente = new QueryClient();
    render(
      <QueryClientProvider client={cliente}>
        <Prueba />
      </QueryClientProvider>,
    );
    expect(screen.getByText('conectado')).toBeVisible();
  });

  it('agrupa ráfagas, ignora eco propio e inválidos, recarga al reconectar y cierra al salir', () => {
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', EventSourceFalso);
    const cliente = new QueryClient();
    const invalidar = vi.spyOn(cliente, 'invalidateQueries').mockResolvedValue();

    const { unmount } = render(
      <QueryClientProvider client={cliente}>
        <Prueba />
      </QueryClientProvider>,
    );

    const fuente = EventSourceFalso.instancias[0]!;
    expect(fuente.url).toBe('/v1/eventos');

    // Eco propio y mensajes inválidos se ignoran
    act(() => {
      fuente.emitir('message', eventoValido('cita.creada', CORRELACION));
      fuente.emitir('message', 'no-es-json');
      fuente.emitir('message', JSON.stringify({ tipo: 'desconocido' }));
      vi.advanceTimersByTime(500);
    });
    expect(invalidar).not.toHaveBeenCalled();

    // Ráfaga de citas y bloqueo se junta en una invalidación por clave a los 300 ms
    act(() => {
      fuente.emitir('message', eventoValido('cita.creada'));
      fuente.emitir('message', eventoValido('cita.actualizada'));
      fuente.emitir('message', eventoValido('bloqueo.creado'));
    });
    expect(invalidar).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(invalidar).toHaveBeenCalledTimes(2);
    expect(invalidar).toHaveBeenCalledWith({ queryKey: CLAVES.citas });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: CLAVES.bloqueos });

    // Caída y reconexión
    invalidar.mockClear();
    act(() => {
      fuente.emitir('error');
    });
    expect(screen.getByText('desconectado')).toBeVisible();

    act(() => {
      fuente.emitir('open');
    });
    expect(screen.getByText('conectado')).toBeVisible();
    expect(invalidar).toHaveBeenCalledWith({ queryKey: CLAVES.citas });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: CLAVES.bloqueos });

    unmount();
    expect(fuente.cerrado).toBe(true);
  });
});

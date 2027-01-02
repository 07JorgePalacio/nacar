import type { EstadoCita } from '@nacar/contratos';
import { describe, expect, it } from 'vitest';
import { permisosDeCliente, type ReglasGestionSede } from '../../src/dominio/gestion.ts';

const REGLAS: ReglasGestionSede = {
  activa: true,
  reservaEnLinea: true,
  cancelableEnLinea: true,
  modificableEnLinea: true,
  horasLimiteCambio: 24,
  maxCambiosCliente: 2,
};
const DESDE = new Date('2027-01-06T15:00:00Z');
const A_TIEMPO = new Date('2027-01-05T15:00:00Z');

describe('permisosDeCliente', () => {
  it.each<EstadoCita>(['pendiente_anticipo', 'reservada', 'confirmada'])(
    'permite cancelar y modificar en estado %s cuando cumple las reglas',
    (estado) => {
      expect(
        permisosDeCliente({ estado, desde: DESDE, cambiosCliente: 0, anticipoVenceEn: null }, REGLAS, A_TIEMPO),
      ).toEqual({
        cancelable: true,
        modificable: true,
        cambiosRestantes: 2,
      });
    },
  );

  it.each<EstadoCita>(['llego', 'en_servicio', 'finalizada', 'cancelada', 'no_asistio', 'anticipo_vencido'])(
    'bloquea cancelar y modificar en estado %s',
    (estado) => {
      expect(
        permisosDeCliente({ estado, desde: DESDE, cambiosCliente: 0, anticipoVenceEn: null }, REGLAS, A_TIEMPO),
      ).toEqual({
        cancelable: false,
        modificable: false,
        cambiosRestantes: 0,
      });
    },
  );

  it('respeta exactamente el límite de horas', () => {
    const cita = { estado: 'reservada' as const, desde: DESDE, cambiosCliente: 0, anticipoVenceEn: null };
    expect(permisosDeCliente(cita, REGLAS, new Date('2027-01-05T15:00:00.000Z'))).toEqual({
      cancelable: true,
      modificable: true,
      cambiosRestantes: 2,
    });
    expect(permisosDeCliente(cita, REGLAS, new Date('2027-01-05T15:00:00.001Z'))).toEqual({
      cancelable: false,
      modificable: false,
      cambiosRestantes: 0,
    });
  });

  it('aplica cancelableEnLinea y modificableEnLinea por separado', () => {
    const cita = { estado: 'reservada' as const, desde: DESDE, cambiosCliente: 0, anticipoVenceEn: null };
    expect(permisosDeCliente(cita, { ...REGLAS, cancelableEnLinea: false }, A_TIEMPO)).toEqual({
      cancelable: false,
      modificable: true,
      cambiosRestantes: 2,
    });
    expect(permisosDeCliente(cita, { ...REGLAS, modificableEnLinea: false }, A_TIEMPO)).toEqual({
      cancelable: true,
      modificable: false,
      cambiosRestantes: 0,
    });
  });

  it('calcula cambiosRestantes sin volverlo negativo y en 0 cuando se agota', () => {
    expect(
      permisosDeCliente(
        { estado: 'reservada', desde: DESDE, cambiosCliente: 1, anticipoVenceEn: null },
        REGLAS,
        A_TIEMPO,
      ),
    ).toEqual({
      cancelable: true,
      modificable: true,
      cambiosRestantes: 1,
    });
    expect(
      permisosDeCliente(
        { estado: 'reservada', desde: DESDE, cambiosCliente: 2, anticipoVenceEn: null },
        REGLAS,
        A_TIEMPO,
      ),
    ).toEqual({
      cancelable: true,
      modificable: false,
      cambiosRestantes: 0,
    });
    expect(
      permisosDeCliente(
        { estado: 'reservada', desde: DESDE, cambiosCliente: 5, anticipoVenceEn: null },
        REGLAS,
        A_TIEMPO,
      ),
    ).toEqual({
      cancelable: true,
      modificable: false,
      cambiosRestantes: 0,
    });
  });

  it('con horasLimiteCambio en 0 permite hasta el instante de inicio', () => {
    const reglas = { ...REGLAS, horasLimiteCambio: 0 };
    expect(
      permisosDeCliente({ estado: 'reservada', desde: DESDE, cambiosCliente: 0, anticipoVenceEn: null }, reglas, DESDE),
    ).toEqual({
      cancelable: true,
      modificable: true,
      cambiosRestantes: 2,
    });
    expect(
      permisosDeCliente(
        { estado: 'reservada', desde: DESDE, cambiosCliente: 0, anticipoVenceEn: null },
        reglas,
        new Date(DESDE.getTime() + 1),
      ),
    ).toEqual({
      cancelable: false,
      modificable: false,
      cambiosRestantes: 0,
    });
  });

  it('un anticipo vencido no se gestiona y uno vigente sí', () => {
    const cita = (anticipoVenceEn: Date) => ({
      estado: 'pendiente_anticipo' as const,
      desde: DESDE,
      cambiosCliente: 0,
      anticipoVenceEn,
    });
    expect(permisosDeCliente(cita(A_TIEMPO), REGLAS, A_TIEMPO)).toEqual({
      cancelable: false,
      modificable: false,
      cambiosRestantes: 0,
    });
    expect(permisosDeCliente(cita(new Date(A_TIEMPO.getTime() + 1)), REGLAS, A_TIEMPO).cancelable).toBe(true);
  });

  it.each([{ activa: false }, { reservaEnLinea: false }])('con %o solo queda cancelar', (cambio) => {
    const cita = { estado: 'reservada' as const, desde: DESDE, cambiosCliente: 0, anticipoVenceEn: null };
    expect(permisosDeCliente(cita, { ...REGLAS, ...cambio }, A_TIEMPO)).toEqual({
      cancelable: true,
      modificable: false,
      cambiosRestantes: 0,
    });
  });
});

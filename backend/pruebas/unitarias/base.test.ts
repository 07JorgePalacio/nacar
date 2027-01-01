import { describe, expect, it } from 'vitest';
import { estadoCobro, tipoCancelacion, validarTransicion } from '../../src/dominio/estados.ts';
import { festivosColombia } from '../../src/dominio/festivos.ts';
import { aInstante, aLocal, diaSemana, rangoFechas, sumarDias } from '../../src/dominio/tiempo.ts';

describe('tiempo', () => {
  it('convierte hora de Bogotá a UTC real y vuelve', () => {
    const t = aInstante('2027-01-04', '10:00', 'America/Bogota');
    expect(t.toISOString()).toBe('2027-01-04T15:00:00.000Z');
    expect(aLocal(t, 'America/Bogota')).toEqual({ fecha: '2027-01-04', hora: '10:00' });
  });
  it('trata 24:00 como la medianoche siguiente', () => {
    expect(aInstante('2027-01-04', '24:00', 'America/Bogota').toISOString()).toBe('2027-01-05T05:00:00.000Z');
  });
  it('resuelve cambios de hora en zonas que los tienen', () => {
    // Nueva York 2027: se adelanta el 14 de marzo y se atrasa el 7 de noviembre.
    expect(aInstante('2027-03-14', '02:30', 'America/New_York').toISOString()).toBe('2027-03-14T07:30:00.000Z');
    expect(aInstante('2027-11-07', '01:30', 'America/New_York').toISOString()).toBe('2027-11-07T05:30:00.000Z');
    expect(aInstante('2027-11-07', '12:00', 'America/New_York').toISOString()).toBe('2027-11-07T17:00:00.000Z');
  });
  it('usa días ISO y suma días al cruzar de año', () => {
    expect([diaSemana('2027-01-03'), diaSemana('2027-01-04')]).toEqual([7, 1]);
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('limita los rangos', () => {
    expect(rangoFechas('2027-01-01', '2027-01-31', 31)).toHaveLength(31);
    expect(() => rangoFechas('2027-01-01', '2027-02-01', 31)).toThrow('máximo 31');
    expect(() => rangoFechas('2027-01-02', '2027-01-01', 31)).toThrow('anterior');
  });
});

describe('festivos', () => {
  it('calcula los de Colombia en 2027', () => {
    const f = festivosColombia(2027).map((x) => x.fecha);
    expect(f).toHaveLength(18);
    expect(f).toEqual(
      expect.arrayContaining([
        '2027-01-11',
        '2027-03-22',
        '2027-03-25',
        '2027-03-26',
        '2027-05-10',
        '2027-05-31',
        '2027-06-07',
      ]),
    );
  });
});

describe('estados', () => {
  it('cierra las transiciones', () => {
    expect(() => validarTransicion('reservada', 'confirmada')).not.toThrow();
    for (const [de, a] of [
      ['cancelada', 'reservada'],
      ['finalizada', 'reservada'],
      ['reservada', 'finalizada'],
    ] as const)
      expect(() => validarTransicion(de, a)).toThrow();
  });
  it('separa cancelación a tiempo y tarde justo en el límite', () => {
    const cita = new Date('2027-01-05T15:00:00Z');
    expect(tipoCancelacion('cliente', cita, new Date('2027-01-04T15:00:00Z'), 24)).toBe('a_tiempo');
    expect(tipoCancelacion('cliente', cita, new Date('2027-01-04T15:00:01Z'), 24)).toBe('tarde');
    expect(tipoCancelacion('negocio', cita, cita, 24)).toBe('por_negocio');
  });
  it('deriva el cobro', () => {
    expect([estadoCobro(100, 0), estadoCobro(100, 40), estadoCobro(100, 100)]).toEqual([
      'sin_pagar',
      'parcial',
      'pagada',
    ]);
  });
});

import { MAX_CITAS_SERIE, MAX_DIAS_SERIE, type ReglaSerie } from '@nacar/contratos';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fechasDeSerie } from '../../src/dominio/series.ts';
import { diaSemana, diasEntre, sumarDias } from '../../src/dominio/tiempo.ts';

describe('fechasDeSerie', () => {
  it('genera frecuencias diarias por veces y por fecha final', () => {
    expect(
      fechasDeSerie('2027-01-04', {
        frecuencia: 'dia',
        intervalo: 2,
        diasSemana: [],
        fin: { tipo: 'veces', veces: 4 },
      }),
    ).toEqual(['2027-01-04', '2027-01-06', '2027-01-08', '2027-01-10']);
    expect(
      fechasDeSerie('2027-01-04', {
        frecuencia: 'dia',
        intervalo: 2,
        diasSemana: [],
        fin: { tipo: 'fecha', fecha: '2027-01-08' },
      }),
    ).toEqual(['2027-01-04', '2027-01-06', '2027-01-08']);
    expect(
      fechasDeSerie('2027-01-04', {
        frecuencia: 'dia',
        intervalo: 2,
        diasSemana: [],
        fin: { tipo: 'fecha', fecha: '2027-01-07' },
      }),
    ).toEqual(['2027-01-04', '2027-01-06']);
    expect(
      fechasDeSerie('2027-01-04', {
        frecuencia: 'dia',
        intervalo: 1,
        diasSemana: [],
        fin: { tipo: 'fecha', fecha: '2027-01-04' },
      }),
    ).toEqual(['2027-01-04']);
  });

  it('genera frecuencias semanales desde el lunes de la primera semana, sin duplicar días', () => {
    // 2027-01-06 es miércoles (3). Lunes de esa semana: 2027-01-04.
    expect(
      fechasDeSerie('2027-01-06', {
        frecuencia: 'semana',
        intervalo: 2,
        diasSemana: [5, 3, 1, 3],
        fin: { tipo: 'veces', veces: 5 },
      }),
    ).toEqual(['2027-01-06', '2027-01-08', '2027-01-18', '2027-01-20', '2027-01-22']);

    // Sin días elegidos, repite el día de la fecha inicial.
    expect(
      fechasDeSerie('2027-01-06', {
        frecuencia: 'semana',
        intervalo: 1,
        diasSemana: [],
        fin: { tipo: 'veces', veces: 3 },
      }),
    ).toEqual(['2027-01-06', '2027-01-13', '2027-01-20']);

    // Empezando en domingo (7).
    expect(
      fechasDeSerie('2027-01-10', {
        frecuencia: 'semana',
        intervalo: 1,
        diasSemana: [1, 7],
        fin: { tipo: 'veces', veces: 3 },
      }),
    ).toEqual(['2027-01-10', '2027-01-11', '2027-01-17']);
  });

  it('rechaza si la fecha inicial no cae en los días de semana elegidos', () => {
    expect(() =>
      fechasDeSerie('2027-01-05', {
        frecuencia: 'semana',
        intervalo: 1,
        diasSemana: [1, 3],
        fin: { tipo: 'veces', veces: 2 },
      }),
    ).toThrowError(expect.objectContaining({ codigo: 'REGLA_NEGOCIO' }));
  });

  it('genera frecuencias mensuales siempre desde el día original y respeta años bisiestos', () => {
    expect(
      fechasDeSerie('2027-01-31', {
        frecuencia: 'mes',
        intervalo: 1,
        diasSemana: [],
        fin: { tipo: 'veces', veces: 4 },
      }),
    ).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);

    expect(
      fechasDeSerie('2028-01-31', {
        frecuencia: 'mes',
        intervalo: 1,
        diasSemana: [],
        fin: { tipo: 'veces', veces: 3 },
      }),
    ).toEqual(['2028-01-31', '2028-02-29', '2028-03-31']);

    expect(
      fechasDeSerie('2027-11-30', {
        frecuencia: 'mes',
        intervalo: 1,
        diasSemana: [],
        fin: { tipo: 'veces', veces: 4 },
      }),
    ).toEqual(['2027-11-30', '2027-12-30', '2028-01-30', '2028-02-29']);
  });

  it('rechaza fecha final anterior a la inicial con RANGO_INVALIDO', () => {
    expect(() =>
      fechasDeSerie('2027-01-10', {
        frecuencia: 'dia',
        intervalo: 1,
        diasSemana: [],
        fin: { tipo: 'fecha', fecha: '2027-01-09' },
      }),
    ).toThrowError(expect.objectContaining({ codigo: 'RANGO_INVALIDO' }));
  });

  it('aplica exactamente los límites de citas y días y corta al instante', () => {
    const exactoCitas = fechasDeSerie('2027-01-04', {
      frecuencia: 'dia',
      intervalo: 1,
      diasSemana: [],
      fin: { tipo: 'veces', veces: MAX_CITAS_SERIE },
    });
    expect(exactoCitas).toHaveLength(MAX_CITAS_SERIE);

    expect(() =>
      fechasDeSerie('2027-01-04', {
        frecuencia: 'dia',
        intervalo: 1,
        diasSemana: [],
        fin: { tipo: 'veces', veces: MAX_CITAS_SERIE + 1 },
      }),
    ).toThrowError(
      expect.objectContaining({
        codigo: 'LIMITE_SUPERADO',
        extra: { detalle: { maximoCitas: MAX_CITAS_SERIE, maximoDias: MAX_DIAS_SERIE } },
      }),
    );

    const exactoDias = fechasDeSerie('2027-01-04', {
      frecuencia: 'dia',
      intervalo: 61,
      diasSemana: [],
      fin: { tipo: 'fecha', fecha: sumarDias('2027-01-04', MAX_DIAS_SERIE) },
    });
    expect(diasEntre('2027-01-04', exactoDias.at(-1)!)).toBe(MAX_DIAS_SERIE);

    expect(() =>
      fechasDeSerie('2027-01-04', {
        frecuencia: 'mes',
        intervalo: 12,
        diasSemana: [],
        fin: { tipo: 'veces', veces: 3 },
      }),
    ).toThrowError(
      expect.objectContaining({
        codigo: 'LIMITE_SUPERADO',
        extra: { detalle: { maximoCitas: MAX_CITAS_SERIE, maximoDias: MAX_DIAS_SERIE } },
      }),
    );

    // veces gigantesco responde al instante.
    const inicio = performance.now();
    expect(() =>
      fechasDeSerie('2027-01-04', {
        frecuencia: 'dia',
        intervalo: 1,
        diasSemana: [],
        fin: { tipo: 'veces', veces: 1_000_000_000 },
      }),
    ).toThrowError(expect.objectContaining({ codigo: 'LIMITE_SUPERADO' }));
    expect(performance.now() - inicio).toBeLessThan(50);

    // fecha final muy lejana también responde al instante.
    expect(() =>
      fechasDeSerie('2027-01-04', {
        frecuencia: 'dia',
        intervalo: 1,
        diasSemana: [],
        fin: { tipo: 'fecha', fecha: '2099-12-31' },
      }),
    ).toThrowError(expect.objectContaining({ codigo: 'LIMITE_SUPERADO' }));
  });
});

describe('propiedades de fechasDeSerie', () => {
  const fechaArb = fc.integer({ min: 0, max: 1500 }).map((d) => sumarDias('2026-01-01', d));

  const reglaValidaArb = fechaArb.chain((fecha) => {
    const dia = diaSemana(fecha);
    const reglaDia: fc.Arbitrary<ReglaSerie> = fc.record({
      frecuencia: fc.constant('dia' as const),
      intervalo: fc.integer({ min: 1, max: 6 }),
      diasSemana: fc.constant([] as number[]),
      fin: fc.oneof(
        fc.integer({ min: 1, max: MAX_CITAS_SERIE }).map((veces) => ({ tipo: 'veces' as const, veces })),
        fc
          .integer({ min: 0, max: MAX_CITAS_SERIE - 1 })
          .map((d) => ({ tipo: 'fecha' as const, fecha: sumarDias(fecha, d) })),
      ),
    });
    const reglaSemana: fc.Arbitrary<ReglaSerie> = fc.record({
      frecuencia: fc.constant('semana' as const),
      intervalo: fc.integer({ min: 1, max: 4 }),
      diasSemana: fc.oneof(
        fc.constant([] as number[]),
        fc.array(fc.integer({ min: 1, max: 7 }), { minLength: 0, maxLength: 6 }).map((xs) => [...xs, dia]),
      ),
      fin: fc.oneof(
        fc.integer({ min: 1, max: 12 }).map((veces) => ({ tipo: 'veces' as const, veces })),
        fc
          .integer({ min: 0, max: MAX_CITAS_SERIE - 1 })
          .map((d) => ({ tipo: 'fecha' as const, fecha: sumarDias(fecha, d) })),
      ),
    });
    const reglaMes: fc.Arbitrary<ReglaSerie> = fc.record({
      frecuencia: fc.constant('mes' as const),
      intervalo: fc.integer({ min: 1, max: 3 }),
      diasSemana: fc.constant([] as number[]),
      fin: fc.oneof(
        fc.integer({ min: 1, max: 4 }).map((veces) => ({ tipo: 'veces' as const, veces })),
        fc.integer({ min: 0, max: 300 }).map((d) => ({ tipo: 'fecha' as const, fecha: sumarDias(fecha, d) })),
      ),
    });
    return fc.tuple(fc.constant(fecha), fc.oneof(reglaDia, reglaSemana, reglaMes));
  });

  it('produce fechas únicas, en orden estrictamente creciente, empezando en fecha y con el conteo exacto', async () => {
    await fc.assert(
      fc.property(reglaValidaArb, ([fecha, regla]) => {
        const fechas = fechasDeSerie(fecha, regla);
        expect(fechas[0]).toBe(fecha);
        expect(new Set(fechas).size).toBe(fechas.length);
        for (let i = 1; i < fechas.length; i++) expect(fechas[i]! > fechas[i - 1]!).toBe(true);
        expect(fechas.length).toBeLessThanOrEqual(MAX_CITAS_SERIE);
        expect(diasEntre(fecha, fechas.at(-1)!)).toBeLessThanOrEqual(MAX_DIAS_SERIE);
        if (regla.fin.tipo === 'veces') expect(fechas).toHaveLength(regla.fin.veces);
        else {
          const fin = regla.fin.fecha;
          expect(fechas.every((f) => f <= fin)).toBe(true);
        }
      }),
      { numRuns: 200 },
    );
  });
});

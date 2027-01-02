import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from '../entorno.ts';

let e: Entorno;
beforeAll(async () => {
  e = await crearEntorno();
  for (const rol of ['duena', 'recepcion', 'profesional'] as const) await e.como(rol)('GET', '/v1/sesion');
});
afterAll(() => e.cerrar());
beforeEach(async () => {
  e.ponerHora('2027-01-04T13:00:00Z');
  for (const t of [
    'avisos',
    'enlaces_gestion',
    'historial_citas',
    'ocupaciones',
    'pagos',
    'cita_servicios',
    'citas',
    'series',
    'bloqueos',
    'idempotencia',
  ] as const)
    await e.db.deleteFrom(t).execute();
  await e.db.updateTable('sedes').set({ cancelable_en_linea: true, modificable_en_linea: true }).execute();
});
const contar = async (t: 'citas' | 'ocupaciones' | 'series' | 'bloqueos') =>
  (await e.db.selectFrom(t).selectAll().execute()).length;
let n = 0;
const clave = () => ({ 'idempotency-key': `oculta-clave-${++n}-abcdef` });
const serie = (regla: unknown, x: Record<string, unknown> = {}) => ({
  sedeId: e.semilla.sedeId,
  clienteId: e.semilla.clientes.sofia,
  fecha: '2027-01-05',
  hora: '11:00',
  servicios: [{ servicioId: e.semilla.servicios.cejas, profesionalId: e.semilla.recursos.luz }],
  regla,
  ...x,
});
const DIAS2 = { frecuencia: 'dia', intervalo: 2, fin: { tipo: 'fecha', fecha: '2027-01-17' } };
const local = (iso: string) => new Date(new Date(iso).getTime() - 5 * 3_600_000).toISOString().slice(0, 10);

describe('ocultas: series', () => {
  it('domingo cerrado: sin forzar nada, forzar exacto, omitir cuadra', async () => {
    const d = e.como('duena');
    const previa = await d('POST', '/v1/series/vista-previa', serie(DIAS2));
    const fechas = ['05', '07', '09', '11', '13', '15', '17'].map((x) => `2027-01-${x}`);
    expect(previa.cuerpo.ocurrencias.map((o: { fecha: string }) => o.fecha)).toEqual(fechas);
    const no = await d('POST', '/v1/series', serie(DIAS2), clave());
    expect(no).toMatchObject({ estado: 422, cuerpo: { codigo: 'SERIE_INCOMPLETA' } });
    expect(JSON.stringify(no.cuerpo.detalle)).toContain('2027-01-17');
    expect([await contar('citas'), await contar('series'), await contar('ocupaciones')]).toEqual([0, 0, 0]);
    const om = await d('POST', '/v1/series', serie(DIAS2, { omitirFechas: ['2027-01-17'] }), clave());
    expect(om.estado, JSON.stringify(om.cuerpo)).toBe(201);
    expect(om.cuerpo).toMatchObject({ solicitadas: 7, omitidas: ['2027-01-17'] });
    expect(om.cuerpo.citas).toHaveLength(6);
    await d('POST', `/v1/series/${om.cuerpo.id}/cancelar`, {
      citaId: om.cuerpo.citas[0].id,
      alcance: 'todas',
      motivo: 'x',
      por: 'negocio',
    });
    const si = await d('POST', '/v1/series', serie(DIAS2, { forzar: true }), clave());
    expect(si.cuerpo.citas.map((c: { desde: string }) => local(c.desde))).toEqual(fechas);
  });
  it('recepción no puede forzar un domingo cerrado', async () => {
    const r = await e.como('recepcion')('POST', '/v1/series', serie(DIAS2, { forzar: true }), clave());
    expect(r.estado).toBe(403);
    expect(await contar('citas')).toBe(0);
  });
  it('choque duro no se fuerza y no deja nada', async () => {
    const d = e.como('duena');
    await d('POST', '/v1/citas', {
      ...serie(undefined),
      regla: undefined,
      clienteId: e.semilla.clientes.camila,
      fecha: '2027-01-11',
    });
    expect(await contar('citas')).toBe(1);
    const r = await d('POST', '/v1/series', serie(DIAS2, { forzar: true }), clave());
    expect(r).toMatchObject({ estado: 422, cuerpo: { codigo: 'SERIE_INCOMPLETA', forzable: false } });
    expect(await contar('citas')).toBe(1);
    expect(await contar('series')).toBe(0);
  });
  it.each([
    [{ frecuencia: 'dia', intervalo: 1, fin: { tipo: 'veces', veces: 61 } }, 'LIMITE_SUPERADO', 422],
    [{ frecuencia: 'mes', intervalo: 12, fin: { tipo: 'veces', veces: 3 } }, 'LIMITE_SUPERADO', 422],
    [{ frecuencia: 'dia', intervalo: 12, fin: { tipo: 'veces', veces: 999_999_999 } }, 'LIMITE_SUPERADO', 422],
    [{ frecuencia: 'dia', intervalo: 1, fin: { tipo: 'fecha', fecha: '2027-01-01' } }, 'RANGO_INVALIDO', 400],
    [{ frecuencia: 'dia', intervalo: 1, fin: { tipo: 'fecha', fecha: '9999-12-31' } }, 'LIMITE_SUPERADO', 422],
    [{ frecuencia: 'semana', intervalo: 1, diasSemana: [1], fin: { tipo: 'veces', veces: 2 } }, 'REGLA_NEGOCIO', 422],
  ])('límites %#', async (regla, codigo, estado) => {
    for (const ruta of ['/v1/series/vista-previa', '/v1/series']) {
      const r = await e.como('duena')('POST', ruta, serie(regla), clave());
      expect(r, ruta).toMatchObject({ estado, cuerpo: { codigo } });
    }
    expect(await contar('citas')).toBe(0);
  });
  it('fin de mes sin deriva', async () => {
    const r = await e.como('duena')(
      'POST',
      '/v1/series/vista-previa',
      serie({ frecuencia: 'mes', intervalo: 1, fin: { tipo: 'veces', veces: 4 } }, { fecha: '2027-01-31' }),
    );
    expect(r.cuerpo.ocurrencias.map((o: { fecha: string }) => o.fecha)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
  });
  it('semanas desde el lunes de la primera', async () => {
    const r = await e.como('duena')(
      'POST',
      '/v1/series/vista-previa',
      serie(
        { frecuencia: 'semana', intervalo: 2, diasSemana: [5, 2], fin: { tipo: 'veces', veces: 5 } },
        { fecha: '2027-01-08' },
      ),
    );
    expect(r.cuerpo.ocurrencias.map((o: { fecha: string }) => o.fecha)).toEqual([
      '2027-01-08',
      '2027-01-19',
      '2027-01-22',
      '2027-02-02',
      '2027-02-05',
    ]);
  });
  it('clave: obligatoria, simultánea una sola, reutilizada con otro cuerpo 409', async () => {
    const d = e.como('duena');
    const c = { frecuencia: 'dia', intervalo: 1, fin: { tipo: 'veces', veces: 3 } };
    expect((await d('POST', '/v1/series', serie(c))).cuerpo.codigo).toBe('FALTA_CLAVE_IDEMPOTENCIA');
    const k = clave();
    const r = await Promise.all([1, 2, 3].map(() => d('POST', '/v1/series', serie(c), k)));
    for (const x of r) expect([201, 409]).toContain(x.estado);
    const buenas = r.filter((x) => x.estado === 201);
    expect(buenas.length).toBeGreaterThan(0);
    for (const b of buenas) expect(b.cuerpo).toEqual(buenas[0]!.cuerpo);
    expect(await contar('citas')).toBe(3);
    expect((await d('POST', '/v1/series', serie(c, { notas: 'otra' }), k)).cuerpo.codigo).toBe('CLAVE_REUTILIZADA');
  });
  it('un fallo libera la clave', async () => {
    const k = clave();
    expect((await e.como('duena')('POST', '/v1/series', serie(DIAS2), k)).estado).toBe(422);
    expect((await e.como('duena')('POST', '/v1/series', serie(DIAS2), k)).cuerpo.codigo).toBe('SERIE_INCOMPLETA');
  });
  it('cancelar por alcance', async () => {
    const d = e.como('duena');
    const r = await d(
      'POST',
      '/v1/series',
      serie({ frecuencia: 'dia', intervalo: 1, fin: { tipo: 'veces', veces: 4 } }),
      clave(),
    );
    const ids = r.cuerpo.citas.map((c: { id: string }) => c.id);
    const cancelar = (citaId: string, alcance?: string) =>
      d('POST', `/v1/series/${r.cuerpo.id}/cancelar`, { citaId, alcance, motivo: 'm', por: 'cliente' });
    expect((await cancelar(ids[2])).estado).toBe(400);
    expect((await cancelar(ids[2], 'esta_y_siguientes')).cuerpo.canceladas).toEqual(ids.slice(2));
    expect(await contar('ocupaciones')).toBe(2);
    expect((await cancelar(ids[2], 'una')).estado).toBe(422);
    expect((await cancelar(ids[0], 'una')).cuerpo.canceladas).toEqual([ids[0]]);
    expect((await cancelar(ids[0], 'todas')).cuerpo.canceladas).toEqual([ids[1]]);
    expect((await cancelar(ids[0], 'todas')).cuerpo.canceladas).toEqual([]);
    expect(await contar('ocupaciones')).toBe(0);
    const otra = await d('POST', '/v1/citas', { ...serie(undefined), regla: undefined });
    expect((await cancelar(otra.cuerpo.id, 'todas')).estado).toBe(404);
  });
  it('la profesional no crea en agenda ajena ni ve series ajenas', async () => {
    const c = { frecuencia: 'dia', intervalo: 1, fin: { tipo: 'veces', veces: 2 } };
    expect((await e.como('profesional')('POST', '/v1/series', serie(c), clave())).estado).toBe(403);
    const r = await e.como('duena')('POST', '/v1/series', serie(c), clave());
    expect(
      (
        await e.como('profesional')('POST', `/v1/series/${r.cuerpo.id}/cancelar`, {
          citaId: r.cuerpo.citas[0].id,
          alcance: 'todas',
          motivo: 'x',
          por: 'negocio',
        })
      ).estado,
    ).toBe(404);
    expect(await contar('ocupaciones')).toBe(2);
  });
});

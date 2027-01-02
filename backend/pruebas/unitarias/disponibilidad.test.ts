import type { Fase } from '@nacar/contratos';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { crearMotor, ocupacionesDe } from '../../src/dominio/disponibilidad.ts';
import { aInstante, aLocal, minutosEntre, sumarMinutos } from '../../src/dominio/tiempo.ts';
import type { Agenda, OcupacionActiva, RecursoAgenda, ServicioAgenda } from '../../src/dominio/tipos.ts';

const ZONA = 'America/Bogota';
const LUNES = '2027-01-04';
const ahora = new Date('2027-01-04T05:00:00Z'); // 00:00 en Bogotá
const interno = { ahora, enLinea: false };
const fase = (minutos: number, ocupaProfesional = true, tipoRecurso: Fase['tipoRecurso'] = null): Fase => ({
  nombre: 'Fase',
  minutos,
  ocupaProfesional,
  tipoRecurso,
});
const servicio = (id: string, fases: Fase[], extra: Partial<ServicioAgenda> = {}): ServicioAgenda => ({
  id,
  nombre: id,
  precioCop: 50_000,
  anticipo: { tipo: 'ninguno' },
  margenAntesMin: 0,
  margenDespuesMin: 0,
  fases,
  ...extra,
});
const todos = (tramos: [string, string][]) =>
  [1, 2, 3, 4, 5, 6].flatMap((diaSemana) => tramos.map(([desde, hasta]) => ({ diaSemana, desde, hasta })));
const profesional = (id: string, servicios: [string, number][], tramos: [string, string][]): RecursoAgenda => ({
  id,
  nombre: id,
  tipo: 'profesional',
  horario: { turnos: todos(tramos), excepciones: [] },
  servicios: new Map(servicios),
});
const ocupada = (recursoId: string, desde: string, hasta: string): OcupacionActiva => ({
  recursoId,
  citaId: 'otra',
  bloqueoId: null,
  desde: aInstante(LUNES, desde, ZONA),
  hasta: aInstante(LUNES, hasta, ZONA),
});
const agenda = (cambios: Partial<Agenda> = {}): Agenda => ({
  reglas: {
    zonaHoraria: ZONA,
    pasoGrillaMin: 15,
    anticipacionMinimaMin: 120,
    anticipacionMaximaDias: 60,
    minutosVenceAnticipo: 30,
  },
  horarioSede: { turnos: todos([['09:00', '18:00']]), excepciones: [] },
  recursos: [
    profesional(
      'ana',
      [
        ['corto', 0],
        ['largo', 0],
        ['pose', 0],
      ],
      [['09:00', '18:00']],
    ),
  ],
  servicios: [
    servicio('corto', [fase(30)]),
    servicio('largo', [fase(60)]),
    servicio('pose', [fase(20), fase(30, false), fase(10)]),
  ],
  ocupaciones: [],
  ...cambios,
});
const pide = (servicioId: string, profesionalId: string | null = 'ana') => ({
  servicioId,
  profesionalId,
  recursoIds: [],
});
const horas = (a: Agenda, pedidos = [pide('corto')], opciones = interno) =>
  crearMotor(a)
    .huecos(pedidos, LUNES, opciones)
    .map((p) => aLocal(p.desde, ZONA).hora);
const tipos = (a: Agenda, hora: string, pedidos = [pide('corto')], opciones = interno, fecha = LUNES) =>
  crearMotor(a)
    .planear(pedidos, fecha, hora, opciones)
    .conflictos.map((c) => c.tipo);

describe('huecos', () => {
  it('después de una cita que termina 12:09 ofrece la siguiente hora de la grilla', () => {
    const lista = horas(agenda({ ocupaciones: [ocupada('ana', '11:00', '12:09')] }));
    expect(lista).not.toContain('12:00');
    expect(lista).toContain('12:15');
  });
  it('mete un servicio corto en la pose de otro, pero no uno largo', () => {
    const a = agenda({ ocupaciones: [ocupada('ana', '10:00', '10:20'), ocupada('ana', '10:50', '11:00')] });
    a.reglas.pasoGrillaMin = 10;
    expect(horas(a)).toContain('10:20');
    expect(horas(a, [pide('largo')])).not.toContain('10:20');
  });
  it('acepta terminar justo al cierre y rechaza un minuto después', () => {
    expect(horas(agenda()).at(-1)).toBe('17:30');
    expect(tipos(agenda(), '17:30')).toEqual([]);
    expect(tipos(agenda(), '17:31')).toEqual(['fuera_horario_sede', 'fuera_horario_profesional']);
  });
  it('con turno partido ninguna fase activa cruza el almuerzo', () => {
    const a = agenda();
    a.recursos = [
      profesional(
        'ana',
        [
          ['largo', 0],
          ['pose', 0],
        ],
        [
          ['09:00', '13:00'],
          ['14:00', '18:00'],
        ],
      ),
    ];
    const lista = horas(a, [pide('largo')]);
    expect(lista).toContain('12:00');
    expect(lista).not.toContain('12:15');
    expect(lista).not.toContain('13:45');
    expect(lista).toContain('14:00');
  });
  it('encadena servicios de dos personas sin huecos entre ellos', () => {
    const a = agenda();
    a.recursos.push(profesional('luz', [['largo', 0]], [['09:00', '18:00']]));
    const [plan] = crearMotor(a).huecos([pide('corto'), pide('largo', 'luz')], LUNES, interno);
    expect(plan!.servicios.map((s) => s.profesionalId)).toEqual(['ana', 'luz']);
    expect(plan!.servicios[1]!.desde).toEqual(plan!.servicios[0]!.hasta);
    expect(plan!.duracionMin).toBe(90);
  });
  it('sin elección asigna a quien tiene menos carga ese día', () => {
    const a = agenda({ ocupaciones: [ocupada('ana', '15:00', '16:00')] });
    a.recursos.push(profesional('luz', [['corto', 0]], [['09:00', '18:00']]));
    expect(crearMotor(a).planear([pide('corto', null)], LUNES, '10:00', interno).servicios[0]!.profesionalId).toBe(
      'luz',
    );
    expect(
      crearMotor({ ...a, ocupaciones: [ocupada('luz', '09:00', '12:00')] }).planear(
        [pide('corto', null)],
        LUNES,
        '10:00',
        interno,
      ).servicios[0]!.profesionalId,
    ).toBe('ana');
  });
  it('quita las horas pasadas y, en línea, las que no cumplen la anticipación', () => {
    const t = new Date('2027-01-04T15:05:00Z'); // 10:05
    expect(horas(agenda(), undefined, { ahora: t, enLinea: false })[0]).toBe('10:15');
    expect(horas(agenda(), undefined, { ahora: t, enLinea: true })[0]).toBe('12:15');
  });
  it('un día cerrado no tiene horas', () => {
    const a = agenda();
    a.horarioSede.excepciones = [{ fecha: LUNES, tramos: [] }];
    expect(horas(a)).toEqual([]);
    expect(tipos(a, '10:00')).toEqual(['sede_cerrada']);
  });
});

describe('planear', () => {
  it('distingue ausencia, fuera de turno y recurso ocupado', () => {
    const a = agenda({ ocupaciones: [ocupada('ana', '10:00', '11:00')] });
    expect(tipos(a, '10:30')).toEqual(['recurso_ocupado']);
    a.recursos[0]!.horario!.excepciones = [{ fecha: LUNES, tramos: [] }];
    expect(tipos(a, '12:00')).toEqual(['profesional_ausente']);
  });
  it('avisa cuando nadie presta el servicio o falta la cabina', () => {
    const a = agenda();
    a.servicios.push(servicio('labios', [fase(60, true, 'cabina')]));
    expect(tipos(a, '10:00', [pide('labios', null)])).toEqual(['servicio_no_ofrecido', 'recurso_requerido']);
  });
  it('rechaza el pasado y cruzar la medianoche', () => {
    const a = agenda();
    a.horarioSede.turnos = todos([['09:00', '24:00']]);
    a.recursos = [profesional('ana', [['largo', 0]], [['09:00', '24:00']])];
    expect(tipos(a, '23:00', [pide('largo')])).toEqual([]);
    expect(tipos(a, '23:30', [pide('largo')])).toContain('cruza_medianoche');
    expect(tipos(a, '10:00', [pide('largo')], { ahora: new Date('2027-01-04T16:00:00Z'), enLinea: false })).toEqual([
      'en_el_pasado',
    ]);
  });
  it('un tramo que sigue a otro cuenta como jornada continua', () => {
    const a = agenda();
    a.recursos = [
      profesional(
        'ana',
        [['largo', 0]],
        [
          ['09:00', '12:00'],
          ['12:00', '18:00'],
        ],
      ),
    ];
    expect(tipos(a, '11:30', [pide('largo')])).toEqual([]);
  });
  it('los márgenes ocupan agenda pero no alargan la cita, y dos servicios seguidos no se cruzan entre sí', () => {
    const a = agenda();
    a.servicios = [servicio('corto', [fase(30)], { margenAntesMin: 10, margenDespuesMin: 10 })];
    const plan = crearMotor(a).planear([pide('corto'), pide('corto')], LUNES, '10:00', interno);
    expect(plan.conflictos).toEqual([]);
    expect(plan.duracionMin).toBe(60);
    const filas = ocupacionesDe(plan.servicios);
    expect(filas).toHaveLength(1);
    expect(minutosEntre(filas[0]!.desde, filas[0]!.hasta)).toBe(80);
  });
  it('ajusta la primera fase activa con los minutos extra de la profesional', () => {
    const a = agenda();
    a.recursos[0]!.servicios.set('pose', 15);
    expect(crearMotor(a).planear([pide('pose')], LUNES, '10:00', interno).duracionMin).toBe(75);
  });
});

describe('propiedades', () => {
  const inicioDia = aInstante(LUNES, '00:00', ZONA);
  const ocupaciones = fc.array(
    fc.record({ inicio: fc.integer({ min: 480, max: 1100 }), minutos: fc.integer({ min: 5, max: 180 }) }),
    { maxLength: 8 },
  );
  it('ningún hueco se cruza con lo ocupado ni sale del horario, y planear coincide con huecos', async () => {
    await fc.assert(
      fc.property(ocupaciones, fc.constantFrom('corto', 'largo', 'pose'), (lista, id) => {
        const a = agenda({
          ocupaciones: lista.map((o) => ({
            recursoId: 'ana',
            citaId: 'otra',
            bloqueoId: null,
            desde: sumarMinutos(inicioDia, o.inicio),
            hasta: sumarMinutos(inicioDia, o.inicio + o.minutos),
          })),
        });
        const motor = crearMotor(a);
        const ofrecidas = new Set<string>();
        for (const plan of motor.huecos([pide(id)], LUNES, interno)) {
          ofrecidas.add(aLocal(plan.desde, ZONA).hora);
          for (const mia of ocupacionesDe(plan.servicios))
            expect(a.ocupaciones.some((o) => o.desde < mia.hasta && mia.desde < o.hasta)).toBe(false);
          expect(plan.desde >= aInstante(LUNES, '09:00', ZONA) && plan.hasta <= aInstante(LUNES, '18:00', ZONA)).toBe(
            true,
          );
        }
        for (let m = 540; m < 1080; m += 15) {
          const hora = aLocal(sumarMinutos(inicioDia, m), ZONA).hora;
          const libre = motor.planear([pide(id)], LUNES, hora, interno).conflictos.length === 0;
          expect(libre).toBe(ofrecidas.has(hora));
        }
      }),
      { numRuns: 60 },
    );
  });
});

import type { Hueco, NegocioPublico } from '@nacar/contratos';
import { describe, expect, it } from 'vitest';
import {
  construirCuerpoReserva,
  estadoInicialReserva,
  MAX_SERVICIOS,
  nichosDisponibles,
  normalizarCelular,
  obtenerClaveIdempotencia,
  pasoPermitido,
  profesionalesParaServicios,
  rangoSemana,
  reducirReserva,
  requierePasoProfesional,
  servicioAsesoria,
} from './estadoReserva.ts';

const ID_S1 = '11111111-1111-4111-8111-111111111111';
const ID_S2 = '22222222-2222-4222-8222-222222222222';
const ID_S3 = '33333333-3333-4333-8333-333333333333';
const ID_S4 = '44444444-4444-4444-8444-444444444444';
const ID_S5 = '55555555-5555-4555-8555-555555555555';
const ID_P1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ID_P2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const negocioBase: NegocioPublico = {
  nombre: 'Estudio Nácar',
  sede: {
    nombre: 'Sede Norte',
    slug: 'estudio-nacar',
    direccion: 'Calle 100 # 15-20',
    telefono: '+573001112233',
    zonaHoraria: 'America/Bogota',
    anticipacionMaximaDias: 14,
    textoPolitica: 'Cancela con 12 horas de anticipación.',
    versionPolitica: 'v1',
    cancelableEnLinea: true,
    modificableEnLinea: true,
    horasLimiteCambio: 12,
  },
  servicios: [
    {
      id: ID_S1,
      nicho: 'cejas',
      nombre: 'Diseño de cejas',
      descripcion: 'Perfilado con hilo',
      precioCop: 45000,
      anticipoCop: 15000,
      duracionMin: 30,
      profesionalIds: [ID_P1, ID_P2],
    },
    {
      id: ID_S2,
      nicho: 'pestanas',
      nombre: 'Lifting de pestañas',
      descripcion: '',
      precioCop: 95000,
      anticipoCop: 30000,
      duracionMin: 60,
      profesionalIds: [ID_P1],
    },
    {
      id: ID_S3,
      nicho: 'otro',
      nombre: 'Valoración inicial',
      descripcion: 'Te ayudamos a elegir',
      precioCop: 0,
      anticipoCop: 0,
      duracionMin: 15,
      profesionalIds: [ID_P1, ID_P2],
    },
  ],
  profesionales: [
    { id: ID_P1, nombre: 'Laura' },
    { id: ID_P2, nombre: 'Camila' },
  ],
  modoPrueba: false,
};

const huecoEjemplo: Hueco = {
  fecha: '2027-01-05',
  hora: '10:00',
  desde: '2027-01-05T15:00:00.000Z',
  hasta: '2027-01-05T15:30:00.000Z',
  servicios: [],
};

describe('normalizarCelular', () => {
  it('acepta formato colombiano y lo pasa a E.164', () => {
    expect(normalizarCelular('300 123 4567')).toBe('+573001234567');
    expect(normalizarCelular('300-123-4567')).toBe('+573001234567');
    expect(normalizarCelular('573001234567')).toBe('+573001234567');
  });

  it('acepta formato internacional con + y rechaza números inválidos', () => {
    expect(normalizarCelular('+1 (305) 555-0199')).toBe('+13055550199');
    expect(normalizarCelular('12345')).toBeNull();
    expect(normalizarCelular('')).toBeNull();
  });
});

describe('nichos, asesoría y profesionales', () => {
  it('lista solo nichos con servicios y detecta servicio de asesoría en nicho otro', () => {
    expect(nichosDisponibles(negocioBase.servicios)).toEqual(['cejas', 'pestanas', 'otro']);
    expect(servicioAsesoria(negocioBase.servicios)?.id).toBe(ID_S3);
    expect(servicioAsesoria(negocioBase.servicios.filter((s) => s.nicho !== 'otro'))).toBeNull();
  });

  it('salta el paso de profesional si solo hay una profesional elegible', () => {
    expect(profesionalesParaServicios(negocioBase, [ID_S1])).toHaveLength(2);
    expect(requierePasoProfesional(negocioBase, [ID_S1])).toBe(true);
    expect(profesionalesParaServicios(negocioBase, [ID_S2])).toHaveLength(1);
    expect(requierePasoProfesional(negocioBase, [ID_S2])).toBe(false);
  });
});

describe('rangoSemana', () => {
  it('recorta la semana a anticipacionMaximaDias y controla navegación', () => {
    const s0 = rangoSemana('2027-01-01', 0, 10);
    expect(s0).toEqual({ desde: '2027-01-01', hasta: '2027-01-07', puedeAnterior: false, puedeSiguiente: true });

    const s1 = rangoSemana('2027-01-01', 1, 10);
    expect(s1).toEqual({ desde: '2027-01-08', hasta: '2027-01-11', puedeAnterior: true, puedeSiguiente: false });
  });
});

describe('reducirReserva e idempotencia', () => {
  it('permite hasta 4 servicios y limpia correo-consentimiento al borrar el correo', () => {
    let estado = estadoInicialReserva();
    for (const id of [ID_S1, ID_S2, ID_S3, ID_S4, ID_S5]) {
      estado = reducirReserva(estado, { tipo: 'alternar_servicio', servicioId: id });
    }
    expect(estado.servicioIds).toHaveLength(MAX_SERVICIOS);

    estado = reducirReserva(estado, {
      tipo: 'actualizar_datos',
      parcial: { correo: 'ana@example.com', aceptaCorreo: true },
    });
    expect(estado.datos.aceptaCorreo).toBe(true);

    estado = reducirReserva(estado, { tipo: 'actualizar_datos', parcial: { correo: '' } });
    expect(estado.datos.aceptaCorreo).toBe(false);
  });

  it('reutiliza la misma clave al reintentar y genera otra si cambia el contenido', () => {
    let estado = estadoInicialReserva();
    estado = reducirReserva(estado, { tipo: 'alternar_servicio', servicioId: ID_S1 });
    estado = reducirReserva(estado, { tipo: 'elegir_hueco', hueco: huecoEjemplo });
    estado = reducirReserva(estado, {
      tipo: 'actualizar_datos',
      parcial: {
        nombre: 'Ana',
        apellido: 'Pérez',
        celular: '3001234567',
        aceptaPolitica: true,
        aceptaDatos: true,
      },
    });

    const cuerpo1 = construirCuerpoReserva(estado, 'v1')!;
    let contador = 0;
    const generar = () => `clave-idempotencia-${++contador}`;

    const primero = obtenerClaveIdempotencia(null, cuerpo1, generar);
    const reintento = obtenerClaveIdempotencia(primero, cuerpo1, generar);
    expect(reintento.clave).toBe(primero.clave);

    const estadoEditado = reducirReserva(estado, {
      tipo: 'actualizar_datos',
      parcial: { nombre: 'Ana María' },
    });
    const cuerpo2 = construirCuerpoReserva(estadoEditado, 'v1')!;
    const distinto = obtenerClaveIdempotencia(primero, cuerpo2, generar);
    expect(distinto.clave).not.toBe(primero.clave);
  });

  it('maneja conflicto de hora y cambio de política conservando los datos escritos', () => {
    let estado = estadoInicialReserva();
    estado = reducirReserva(estado, { tipo: 'elegir_hueco', hueco: huecoEjemplo });
    estado = reducirReserva(estado, {
      tipo: 'actualizar_datos',
      parcial: { nombre: 'Ana', celular: '3001234567', aceptaPolitica: true, aceptaDatos: true },
    });

    const trasConflicto = reducirReserva(estado, { tipo: 'conflicto_hora', mensaje: 'Hora ocupada' });
    expect(trasConflicto.hueco).toBeNull();
    expect(trasConflicto.avisoHora).toBe('Hora ocupada');
    expect(trasConflicto.datos.nombre).toBe('Ana');

    const trasPolitica = reducirReserva(estado, { tipo: 'politica_cambiada', mensaje: 'Política nueva' });
    expect(trasPolitica.datos.aceptaPolitica).toBe(false);
    expect(trasPolitica.datos.aceptaDatos).toBe(true);
    expect(trasPolitica.datos.nombre).toBe('Ana');
  });
});

it('no deja abrir un paso del historial sin lo elegido antes', () => {
  const vacio = estadoInicialReserva();
  expect(pasoPermitido(4, vacio)).toBe(1);
  expect(pasoPermitido('confirmacion', vacio)).toBe(1);
  const conServicio = { ...vacio, servicioIds: ['s1'] };
  expect(pasoPermitido(4, conServicio)).toBe(3);
  expect(pasoPermitido(2, conServicio)).toBe(2);
});

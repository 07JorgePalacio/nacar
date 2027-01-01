import { describe, expect, it } from 'vitest';
import { CrearCita, CrearServicio, EditarSede, HorarioSemanal, ReglaSerie, Tramo, puede } from '../src/index.ts';

const id = '0b8f7c1e-5a0e-4c1e-9d53-6a8f2c1b7e10';
const cita = { sedeId: id, clienteId: id, fecha: '2027-01-04', hora: '10:00', servicios: [{ servicioId: id }] };

describe('contratos estrictos', () => {
  it('acepta una cita mínima y completa los valores por defecto', () => {
    expect(CrearCita.parse(cita)).toMatchObject({ forzar: false, notas: '', servicios: [{ profesionalId: null }] });
  });
  it.each([
    ['campo desconocido', { ...cita, precio: 1 }],
    ['snake_case', { ...cita, sede_id: id }],
    ['campo desconocido anidado', { ...cita, servicios: [{ servicioId: id, otro: 1 }] }],
    ['hora con segundos', { ...cita, hora: '10:00:00' }],
    ['hora imposible', { ...cita, hora: '25:00' }],
    ['fecha imposible', { ...cita, fecha: '2027-02-30' }],
    ['sin servicios', { ...cita, servicios: [] }],
  ])('rechaza %s', (_caso, valor) => {
    expect(CrearCita.safeParse(valor).success).toBe(false);
  });
  it('rechaza tramos vacíos o invertidos y acepta hasta las 24:00', () => {
    expect(Tramo.safeParse({ desde: '10:00', hasta: '10:00' }).success).toBe(false);
    expect(Tramo.safeParse({ desde: '10:00', hasta: '09:00' }).success).toBe(false);
    expect(Tramo.safeParse({ desde: '20:00', hasta: '24:00' }).success).toBe(true);
  });
  it('rechaza turnos cruzados el mismo día y permite turno partido', () => {
    const turno = (diaSemana: number, desde: string, hasta: string) => ({ diaSemana, desde, hasta });
    expect(HorarioSemanal.safeParse({ turnos: [turno(1, '08:00', '12:00'), turno(1, '11:00', '15:00')] }).success).toBe(
      false,
    );
    expect(HorarioSemanal.safeParse({ turnos: [turno(1, '08:00', '12:00'), turno(1, '12:00', '15:00')] }).success).toBe(
      true,
    );
    expect(HorarioSemanal.safeParse({ turnos: [turno(0, '08:00', '12:00')] }).success).toBe(false);
  });
  it('exige una fase que ocupe a la profesional', () => {
    const fase = { nombre: 'Pose', minutos: 15, ocupaProfesional: false, tipoRecurso: null };
    expect(CrearServicio.safeParse({ nicho: 'cejas', nombre: 'X', precioCop: 1, fases: [fase] }).success).toBe(false);
  });
  it('no inventa campos al editar', () => {
    expect(EditarSede.parse({ version: 1, direccion: '' })).toEqual({ version: 1, direccion: '' });
  });
  it('no acepta días con una frecuencia que no es semana', () => {
    const fin = { tipo: 'veces', veces: 3 };
    expect(ReglaSerie.safeParse({ frecuencia: 'dia', intervalo: 2, diasSemana: [1], fin }).success).toBe(false);
  });
  it('reserva la reapertura a la dueña', () => {
    expect([puede('duena', 'reabrir_cita'), puede('recepcion', 'reabrir_cita')]).toEqual([true, false]);
  });
});

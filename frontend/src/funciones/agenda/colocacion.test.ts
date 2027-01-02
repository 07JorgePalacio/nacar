import { describe, expect, it } from 'vitest';
import {
  altoBloque,
  esFechaValida,
  horasDelRango,
  leerEstadoUrl,
  minutosAPosicion,
  posicionAHora,
  rangoVisible,
  repartirCruces,
  tramoEnDia,
  tramosCerrados,
} from './colocacion.ts';

describe('colocacion', () => {
  it('reparte el ancho entre citas que se cruzan', () => {
    const res = repartirCruces([
      { id: 'a', inicio: 540, fin: 660 }, // 09:00 - 11:00
      { id: 'b', inicio: 570, fin: 630 }, // 09:30 - 10:30
      { id: 'c', inicio: 630, fin: 690 }, // 10:30 - 11:30 (reutiliza columna de b)
    ]);
    expect(res).toEqual([
      { id: 'a', inicio: 540, fin: 660, columna: 0, totalColumnas: 2 },
      { id: 'b', inicio: 570, fin: 630, columna: 1, totalColumnas: 2 },
      { id: 'c', inicio: 630, fin: 690, columna: 1, totalColumnas: 2 },
    ]);
  });

  it('no divide citas que solo se tocan en el borde', () => {
    const res = repartirCruces([
      { id: 'a', inicio: 540, fin: 600 }, // 09:00 - 10:00
      { id: 'b', inicio: 600, fin: 660 }, // 10:00 - 11:00
    ]);
    expect(res).toEqual([
      { id: 'a', inicio: 540, fin: 600, columna: 0, totalColumnas: 1 },
      { id: 'b', inicio: 600, fin: 660, columna: 0, totalColumnas: 1 },
    ]);
  });

  it('calcula rango visible y tramos cerrados en un día cerrado', () => {
    const rango = rangoVisible([], []);
    expect(rango).toEqual({ inicio: 480, fin: 1200 });
    expect(tramosCerrados([], rango)).toEqual([{ inicio: 480, fin: 1200 }]);
  });

  it('amplía el rango visible cuando hay una cita fuera de horario', () => {
    const turnos = [{ desde: '09:00', hasta: '18:00' }];
    const rango = rangoVisible(turnos, [
      { inicio: 7 * 60 + 30, fin: 8 * 60 + 30 },
      { inicio: 19 * 60, fin: 20 * 60 + 15 },
    ]);
    expect(rango).toEqual({ inicio: 7 * 60, fin: 21 * 60 });
    expect(tramosCerrados(turnos, rango)).toEqual([
      { inicio: 7 * 60, fin: 9 * 60 },
      { inicio: 18 * 60, fin: 21 * 60 },
    ]);
  });

  it('coloca correctamente una cita que termina a medianoche en la zona de la sede', () => {
    // 2027-01-04 22:30 a 2027-01-05 00:00 en America/Bogota (UTC-5)
    const tramo = tramoEnDia('2027-01-05T03:30:00.000Z', '2027-01-05T05:00:00.000Z', '2027-01-04', 'America/Bogota');
    expect(tramo).toEqual({ inicio: 22 * 60 + 30, fin: 24 * 60 });

    const rango = rangoVisible([{ desde: '09:00', hasta: '20:00' }], [tramo!]);
    expect(rango).toEqual({ inicio: 9 * 60, fin: 24 * 60 });
  });

  it('convierte minutos a posición, alto mínimo y posición a hora redondeada al paso', () => {
    expect(minutosAPosicion(600, 480, 60)).toBe(120);
    expect(altoBloque(600, 610, 60, 28)).toBe(28);
    expect(altoBloque(600, 690, 60, 28)).toBe(90);
    expect(posicionAHora(98, 480, 15, 60)).toBe('09:45');
    expect(horasDelRango({ inicio: 480, fin: 660 })).toEqual([480, 540, 600]);
  });

  it('valida fechas reales y limpia parámetros inválidos de la URL', () => {
    expect(esFechaValida('2027-01-15')).toBe(true);
    expect(esFechaValida('2027-02-30')).toBe(false);
    expect(esFechaValida('cualquier-cosa')).toBe(false);

    const estado = leerEstadoUrl(new URLSearchParams('sede=invalida&fecha=2027-02-30&vista=mes&profesional=nadie'), {
      sedesActivasIds: ['s1', 's2'],
      profesionalesIds: ['p1'],
      zonaPorSede: () => 'America/Bogota',
      hoyEnZona: () => '2027-01-04',
    });
    expect(estado).toEqual({ sedeId: 's1', fecha: '2027-01-04', vista: 'dia', profesionalId: 'todas' });
  });

  it('fuerza la columna de la profesional cuando el rol es profesional', () => {
    const estado = leerEstadoUrl(new URLSearchParams('sede=s1&fecha=2027-01-05&vista=semana&profesional=p2'), {
      sedesActivasIds: ['s1'],
      profesionalesIds: ['p1', 'p2'],
      zonaPorSede: () => 'America/Bogota',
      hoyEnZona: () => '2027-01-04',
      profesionalForzadoId: 'p1',
    });
    expect(estado).toEqual({ sedeId: 's1', fecha: '2027-01-05', vista: 'semana', profesionalId: 'p1' });
  });
});

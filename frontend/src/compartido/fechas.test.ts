import { describe, expect, it } from 'vitest';
import { aLocal, diaSemana, lunesDe, sumarDias, textoDuracion } from './fechas.ts';

describe('fechas', () => {
  it('usa la zona de la sede, no la del navegador', () => {
    expect(aLocal('2027-01-05T02:30:00.000Z', 'America/Bogota')).toEqual({ fecha: '2027-01-04', hora: '21:30' });
    expect(aLocal('2027-01-05T05:00:00.000Z', 'America/Bogota')).toEqual({ fecha: '2027-01-05', hora: '00:00' });
  });
  it('cuenta la semana desde el lunes y cruza meses', () => {
    expect(diaSemana('2027-01-10')).toBe(7);
    expect(lunesDe('2027-01-10')).toBe('2027-01-04');
    expect(sumarDias('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('escribe duraciones legibles', () => {
    expect([30, 60, 90].map(textoDuracion)).toEqual(['30 min', '1 h', '1 h 30 min']);
  });
});
